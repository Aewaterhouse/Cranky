"""intervals.icu: each rider pastes their personal API key once, and the server uploads their rides with it.

The key never leaves the server and is never logged. Every call goes through `send`, so tests can swap in a
mock `transport`. Uploads are jobs in SQLite (queued → done, or failed with Retry in History), so a ride
waiting on a retry survives a restart. intervals.icu reads the file while we wait: nothing to poll.

OAuth (once an app is registered with intervals.icu) would only change how `send` signs in: a bearer token
instead of the key, the athlete id and name from the token reply.
"""

import time

import httpx

from . import config
from .store import Store

transport: httpx.BaseTransport | None = None  # tests put an httpx.MockTransport here
paused_until = 0.0  # no calls before this (time.time()), after a 429


def log(msg: str) -> None:
    print(f"[intervals] {msg}", flush=True)


class Busy(Exception):
    """intervals.icu's rate limit is spent; try again after `paused_until`."""


def send(method: str, path: str, key: str, **kw) -> httpx.Response:
    """One call to intervals.icu as the key's owner. A 429 pauses every call for its Retry-After."""
    global paused_until
    now = time.time()
    if now < paused_until:
        raise Busy
    # A plain library user agent can be stopped by intervals.icu's Cloudflare.
    head = {"user-agent": f"Cranky ({config.PUBLIC_URL})"}
    with httpx.Client(
        transport=transport, timeout=config.INTERVALS_TIMEOUT_S, auth=("API_KEY", key), headers=head
    ) as c:
        r = c.request(method, f"{config.INTERVALS_API}{path}", **kw)
    if r.status_code == 429:
        try:
            paused_until = now + float(r.headers.get("retry-after", ""))
        except ValueError:
            paused_until = now + 900
        raise Busy
    return r


def ride_ftp(athlete: dict) -> int | None:
    """The athlete's cycling FTP from their intervals.icu sport settings, the indoor one if set."""
    for s in athlete.get("sportSettings") or []:
        if {"Ride", "VirtualRide"} & set(s.get("types") or []):
            f = s.get("indoor_ftp") or s.get("ftp")
            return round(f) if f else None
    return None


class Intervals:
    """Connections (a key per rider) and their upload jobs."""

    def __init__(self, store: Store):
        self.store = store
        self.db = store.db
        self.lock = store.lock
        with self.lock, self.db:
            self.db.executescript("""
                CREATE TABLE IF NOT EXISTS intervals (rider TEXT PRIMARY KEY, athlete TEXT, name TEXT,
                    key TEXT, auto INTEGER DEFAULT 1);
                CREATE TABLE IF NOT EXISTS intervals_uploads (rider TEXT, ride INTEGER, status TEXT,
                    activity TEXT, error TEXT, tries INTEGER DEFAULT 0, next REAL DEFAULT 0, name TEXT,
                    about TEXT, fit BLOB,
                    PRIMARY KEY (rider, ride));
                """)

    def _conn(self, rider: str) -> tuple[str, str] | None:
        with self.lock:
            return self.db.execute("SELECT athlete, key FROM intervals WHERE rider = ?", (rider,)).fetchone()

    def connect(self, rider: str, key: str) -> dict:
        """Checks the key with intervals.icu (athlete 0 is the key's owner) and keeps it.

        Raises:
            ValueError: a message for the rider, when intervals.icu turns the key down.
        """
        key = key.strip()
        if not key:
            raise ValueError("Paste your intervals.icu API key")
        r = send("GET", "/athlete/0", key)
        if r.status_code in (401, 403, 404):
            raise ValueError("intervals.icu didn't accept that key")
        r.raise_for_status()
        a = r.json()
        name = a.get("name") or " ".join(x for x in (a.get("firstname"), a.get("lastname")) if x)
        with self.lock, self.db:
            self.db.execute(
                """INSERT INTO intervals (rider, athlete, name, key) VALUES (?, ?, ?, ?)
                   ON CONFLICT(rider) DO UPDATE SET athlete = excluded.athlete, name = excluded.name,
                   key = excluded.key""",
                (rider, str(a["id"]), name or "your intervals.icu account", key),
            )
        log(f"connected {rider}")
        return self.status(rider)

    def status(self, rider: str) -> dict:
        """What the rider's own Settings shows: never the key."""
        with self.lock:
            row = self.db.execute(
                "SELECT athlete, name, auto FROM intervals WHERE rider = ?", (rider,)
            ).fetchone()
        if not row:
            return {"connected": False, "athlete": None, "name": None, "auto": True}
        return {"connected": True, "athlete": row[0], "name": row[1], "auto": bool(row[2])}

    def set_auto(self, rider: str, on: bool) -> bool:
        with self.lock, self.db:
            return (
                self.db.execute("UPDATE intervals SET auto = ? WHERE rider = ?", (int(on), rider)).rowcount
                > 0
            )

    def disconnect(self, rider: str) -> None:
        with self.lock, self.db:
            self.db.execute("DELETE FROM intervals WHERE rider = ?", (rider,))
        log(f"disconnected {rider}")

    def athlete(self, rider: str) -> dict:
        """The rider's FTP and weight on intervals.icu (either may be None).

        Raises:
            PermissionError: not connected, or the key no longer works.
        """
        conn = self._conn(rider)
        if not conn:
            raise PermissionError("Connect intervals.icu first")
        r = send("GET", f"/athlete/{conn[0]}", conn[1])
        if r.status_code in (401, 403):
            raise PermissionError("intervals.icu didn't accept your key. Connect again.")
        r.raise_for_status()
        a = r.json()
        kg = a.get("icu_weight") or a.get("weight")
        return {"ftp": ride_ftp(a), "weight": round(kg, 1) if kg else None}

    def queue(
        self, rider: str, ride: int, name: str, about: str, fit: bytes, now: float | None = None
    ) -> dict:
        """Starts an upload. A ride already up or on its way is left alone: a re-send never duplicates."""
        now = time.time() if now is None else now
        job = self.rides(rider).get(ride)
        if job and job["status"] != "failed":
            return job
        with self.lock, self.db:
            self.db.execute(
                """INSERT OR REPLACE INTO intervals_uploads
                   (rider, ride, status, tries, next, name, about, fit)
                   VALUES (?, ?, 'queued', 0, ?, ?, ?, ?)""",
                (rider, ride, now, name, about, fit),
            )
        log(f"{rider} ride {ride} queued")
        return self.rides(rider)[ride]

    def rides(self, rider: str) -> dict[int, dict]:
        """Every one of the rider's jobs by ride number: never the file."""
        with self.lock:
            rows = self.db.execute(
                "SELECT ride, status, activity, error FROM intervals_uploads WHERE rider = ?", (rider,)
            ).fetchall()
        return {r[0]: {"status": r[1], "activity": r[2], "error": r[3]} for r in rows}

    def _set(self, rider: str, ride: int, **kw) -> None:
        sets = ", ".join(f"{k} = ?" for k in kw)
        with self.lock, self.db:
            self.db.execute(
                f"UPDATE intervals_uploads SET {sets} WHERE rider = ? AND ride = ?",
                (*kw.values(), rider, ride),
            )

    def step(self, now: float | None = None) -> int:
        """Uploads every job that is due. Returns how many it tried."""
        now = time.time() if now is None else now
        if now < paused_until:
            return 0
        with self.lock:
            due = self.db.execute(
                """SELECT rider, ride, name, about, fit, tries FROM intervals_uploads
                   WHERE status = 'queued' AND next <= ? ORDER BY next LIMIT 20""",
                (now,),
            ).fetchall()
        for job in due:
            self.advance(*job, now=now)
        return len(due)

    def advance(
        self, rider: str, ride: int, name: str, about: str, fit: bytes, tries: int, now: float
    ) -> None:
        conn = self._conn(rider)
        if not conn:
            return self.fail(rider, ride, "intervals.icu isn't connected")
        ext = f"cranky-{rider}-{ride}"
        try:
            r = send(
                "POST",
                f"/athlete/{conn[0]}/activities",
                conn[1],
                params={"name": name, "description": about, "external_id": ext, "device_name": "Cranky"},
                files={"file": (f"{ext}.fit", fit, "application/octet-stream")},
            )
            if r.status_code >= 500:
                return self.later(rider, ride, tries, now, f"intervals.icu HTTP {r.status_code}")
            if r.status_code in (401, 403):
                return self.fail(rider, ride, "Connect intervals.icu again in Rider → Settings")
            if r.status_code >= 400:
                return self.fail(rider, ride, f"intervals.icu said no (HTTP {r.status_code})")
            acts = r.json().get("activities") or []
            act = str(acts[0]["id"]) if acts and acts[0].get("id") else None
            if (
                act and r.status_code == 201
            ):  # 200 means it was already there (intervals.icu de-dupes the file)
                self.virtual(act, conn[1])
        except Busy:
            return self._set(rider, ride, next=paused_until)
        except (httpx.HTTPError, ValueError) as e:
            return self.later(rider, ride, tries, now, type(e).__name__)
        self._set(rider, ride, status="done", activity=act, error=None, fit=None)
        log(f"{rider} ride {ride} uploaded as {act}")

    @staticmethod
    def virtual(act: str, key: str) -> None:
        """Marks a new activity as a Virtual Ride on a trainer, as on Strava. Best effort: it's up anyway."""
        try:
            send("PUT", f"/activity/{act}", key, json={"type": "VirtualRide", "trainer": True})
        except (httpx.HTTPError, Busy) as e:
            log(f"couldn't set {act} to Virtual Ride ({type(e).__name__})")

    def later(self, rider: str, ride: int, tries: int, now: float, why: str) -> None:
        """Backs off: 1, 2, 4… minutes up to an hour; after the last try it shows Retry."""
        if tries + 1 >= config.INTERVALS_TRIES:
            return self.fail(rider, ride, f"intervals.icu kept failing ({why})")
        wait = min(config.INTERVALS_RETRY_MAX_S, config.INTERVALS_RETRY_S * 2**tries)
        self._set(rider, ride, tries=tries + 1, next=now + wait, error=why)
        log(f"{rider} ride {ride} try {tries + 1} failed ({why}); again in {wait} s")

    def fail(self, rider: str, ride: int, why: str) -> None:
        self._set(rider, ride, status="failed", error=why)
        log(f"{rider} ride {ride} failed: {why}")
