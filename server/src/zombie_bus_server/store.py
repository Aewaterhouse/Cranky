"""SQLite storage for profiles and ride history."""

import hashlib
import json
import secrets
import sqlite3
import threading
import time
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

from . import config
from .store_crew import CrewStore

AU_EAST = (timezone(timedelta(hours=10)), timezone(timedelta(hours=11)))


def restore_pending(path: Path = config.DB_PATH) -> bool:
    """At startup, swaps in `restore.db` from beside the database; the old file becomes `*.before-restore`."""
    pending = path.parent / "restore.db"
    if not pending.exists():
        return False
    if path.exists():
        path.replace(path.with_name(path.name + ".before-restore"))
    pending.replace(path)
    return True


class Store(CrewStore):
    """Tiny JSON-in-SQLite store. One connection shared across threads behind a lock."""

    def __init__(self, path: Path = config.DB_PATH):
        self.db = sqlite3.connect(path, check_same_thread=False)
        self.lock = threading.RLock()
        self.db.executescript("""
            CREATE TABLE IF NOT EXISTS profiles (id TEXT PRIMARY KEY, updated INTEGER, json TEXT);
            CREATE TABLE IF NOT EXISTS rides (n INTEGER PRIMARY KEY, rider TEXT, date TEXT, json TEXT);
            CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT, salt TEXT, hash TEXT);
            CREATE TABLE IF NOT EXISTS tokens (token TEXT PRIMARY KEY, id TEXT);
            CREATE TABLE IF NOT EXISTS rooms (code TEXT PRIMARY KEY, json TEXT, saved_at REAL);
            CREATE TABLE IF NOT EXISTS results (n INTEGER PRIMARY KEY, date TEXT, plan TEXT, json TEXT);
            CREATE TABLE IF NOT EXISTS sashes (id TEXT PRIMARY KEY, until REAL);
            CREATE TABLE IF NOT EXISTS bests (game TEXT PRIMARY KEY, score REAL, date TEXT);
            CREATE TABLE IF NOT EXISTS titles (title TEXT PRIMARY KEY, holder TEXT, name TEXT);
            CREATE TABLE IF NOT EXISTS plans (
                n INTEGER PRIMARY KEY, at TEXT, game TEXT, note TEXT, host TEXT, json TEXT);
            CREATE TABLE IF NOT EXISTS kudos (ride INTEGER, giver TEXT, PRIMARY KEY (ride, giver));
            CREATE TABLE IF NOT EXISTS campaign (id INTEGER PRIMARY KEY CHECK (id = 1), json TEXT);
            CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, share REAL);
            """)
        self._account_columns()

    def _account_columns(self) -> None:
        """Adds to an older users table `username` (what a rider logs in with, starting as their name;
        unique in any case) and `must_change` (1 while the password is still their name)."""
        cols = [c[1] for c in self.db.execute("PRAGMA table_info(users)").fetchall()]
        with self.lock, self.db:
            if "username" not in cols:
                self.db.execute("ALTER TABLE users ADD COLUMN username TEXT")
            self.db.execute("UPDATE users SET username = name WHERE username IS NULL")
            self.db.execute(
                "CREATE UNIQUE INDEX IF NOT EXISTS users_username ON users (username COLLATE NOCASE)"
            )
            if "must_change" not in cols:
                self.db.execute("ALTER TABLE users ADD COLUMN must_change INTEGER")
            rows = self.db.execute("SELECT id, salt, hash FROM users WHERE must_change IS NULL").fetchall()
            for rid, salt, h in rows:
                still = secrets.compare_digest(self._hash(rid, salt), h)
                self.db.execute("UPDATE users SET must_change = ? WHERE id = ?", (int(still), rid))

    def get_profile(self, rid: str) -> dict | None:
        with self.lock:
            row = self.db.execute("SELECT json FROM profiles WHERE id = ?", (rid,)).fetchone()
        return json.loads(row[0]) if row else None

    def put_profile(self, rid: str, profile: dict) -> bool:
        """Saves the profile if it is newer than the stored one. Returns True if saved."""
        with self.lock:
            cur = self.get_profile(rid)
            if cur and cur.get("updated", 0) > profile.get("updated", 0):
                return False
            with self.db:
                self.db.execute(
                    "INSERT OR REPLACE INTO profiles VALUES (?, ?, ?)",
                    (rid, profile.get("updated", 0), json.dumps(profile)),
                )
        return True

    def crew_curves(self) -> list[dict]:
        """Every rider's name, weight and all-time best power by duration, for crew comparisons."""
        with self.lock:
            rows = self.db.execute(
                "SELECT u.id, u.name, p.json FROM users u JOIN profiles p ON p.id = u.id ORDER BY u.name"
            ).fetchall()
        out = []
        for rid, name, raw in rows:
            p = json.loads(raw)
            kg = p.get("weightKg")
            out.append(
                {
                    "id": rid,
                    "name": name,
                    "weightKg": kg if isinstance(kg, (int, float)) and kg > 0 else None,
                    "best": p.get("allTime") or {},
                }
            )
        return out

    def add_ride(self, rid: str, summary: dict) -> bool:
        """Stores a ride. A ride the rider already has (same start time) is left alone, so a retry is safe.

        Returns:
            True if it was stored, False if it was already there.
        """
        date = summary.get("record", {}).get("date", "")
        with self.lock, self.db:
            have = (
                date
                and self.db.execute(
                    "SELECT 1 FROM rides WHERE rider = ? AND date = ?", (rid, date)
                ).fetchone()
            )
            if have:
                return False
            self.db.execute(
                "INSERT INTO rides (rider, date, json) VALUES (?, ?, ?)", (rid, date, json.dumps(summary))
            )
            if (
                summary.get("test")
                and self.db.execute("SELECT 1 FROM sqlite_master WHERE name = 'efforts'").fetchone()
            ):  # a test ride's segment times never count
                self.db.execute("DELETE FROM efforts WHERE rider = ? AND ride_date = ?", (rid, date))
        return True

    def rides(self, rid: str) -> list[dict]:
        with self.lock:
            rows = self.db.execute("SELECT json FROM rides WHERE rider = ? ORDER BY n", (rid,)).fetchall()
        return [json.loads(r[0]) for r in rows]

    def ride_rows(self, rid: str) -> list[dict]:
        """Lightweight list rows for a rider's rides, newest first (skips the per-second arrays)."""
        with self.lock:
            rows = self.db.execute(
                """SELECT n, date, json_extract(json, '$.planName'), json_extract(json, '$.record.secs'),
                          json_extract(json, '$.avgPower'), json_extract(json, '$.np'),
                          json_extract(json, '$.tss'),
                          json_extract(json, '$.record.kj'), json_extract(json, '$.compliance'),
                          json_extract(json, '$.crew'), json_extract(json, '$.route.id'),
                          json_extract(json, '$.distance'), json_extract(json, '$.group.mode'),
                          json_extract(json, '$.group.score'), json_extract(json, '$.group') IS NOT NULL,
                          json_extract(json, '$.test'), json_extract(json, '$.noStrava')
                   FROM rides WHERE rider = ? ORDER BY date DESC, n DESC""",
                (rid,),
            ).fetchall()
        keys = ("id", "date", "plan", "secs", "avgPower", "np", "tss", "kj", "compliance")
        return [
            {
                **dict(zip(keys, r, strict=False)),
                "crew": bool(r[9]),
                "route": r[10],
                "distance": r[11],
                # a crew game's name and score, for the list (bus results from before modes had none)
                "game": r[12] or ("bus" if r[14] else None),
                "score": r[13],
                **({"test": True} if r[15] else {}),
                **({"noStrava": True} if r[16] else {}),
            }
            for r in rows
        ]

    def test_ride(self, rid: str, date: str | None) -> bool:
        """True if the rider's ride that started at `date` is a test ride (simulated trainer)."""
        with self.lock:
            row = (
                date
                and self.db.execute(
                    "SELECT 1 FROM rides WHERE rider = ? AND date = ? AND json_extract(json, '$.test')",
                    (rid, date),
                ).fetchone()
            )
        return bool(row)

    def ride_id(self, rid: str, date: str) -> int | None:
        """The number of the rider's ride that started at `date`, or None."""
        with self.lock:
            row = self.db.execute("SELECT n FROM rides WHERE rider = ? AND date = ?", (rid, date)).fetchone()
        return row[0] if row else None

    def ride(self, rid: str, n: int) -> dict | None:
        """The full summary of one of the rider's rides, or None."""
        with self.lock:
            row = self.db.execute("SELECT json FROM rides WHERE n = ? AND rider = ?", (n, rid)).fetchone()
        return json.loads(row[0]) if row else None

    def delete_ride(self, rid: str, n: int) -> bool:
        """Deletes one of the rider's rides. Returns False if it is not theirs or does not exist."""
        with self.lock, self.db:
            cur = self.db.execute("DELETE FROM rides WHERE n = ? AND rider = ?", (n, rid))
        return cur.rowcount > 0

    @staticmethod
    def _hash(password: str, salt: str) -> str:
        return hashlib.pbkdf2_hmac("sha256", password.lower().encode(), salt.encode(), 100_000).hex()

    def add_user(self, name: str, password: str) -> bool:
        """Creates the account if it doesn't exist. Ids are lower-case names. Returns True if created.

        The username starts as the name. A rider whose password is their name (the default) must set their own
        when they first log in.
        """
        salt = secrets.token_hex(8)
        with self.lock, self.db:
            cur = self.db.execute(
                "INSERT OR IGNORE INTO users (id, name, salt, hash, must_change, username)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (
                    name.lower(),
                    name,
                    salt,
                    self._hash(password, salt),
                    int(password.lower() == name.lower()),
                    name,
                ),
            )
        return cur.rowcount > 0

    def set_username(self, rid: str, username: str) -> bool:
        """Changes what the rider logs in with; id and shown name stay. False if another rider has it."""
        try:
            with self.lock, self.db:
                self.db.execute("UPDATE users SET username = ? WHERE id = ?", (username, rid))
        except sqlite3.IntegrityError:
            return False
        return True

    def username(self, rid: str) -> str | None:
        with self.lock:
            row = self.db.execute("SELECT username FROM users WHERE id = ?", (rid,)).fetchone()
        return row[0] if row else None

    def set_password(self, rid: str, password: str, must_change: bool = False) -> bool:
        """Sets a new password (existing tokens stay valid). Returns False if there is no such rider."""
        salt = secrets.token_hex(8)
        with self.lock, self.db:
            cur = self.db.execute(
                "UPDATE users SET salt = ?, hash = ?, must_change = ? WHERE id = ?",
                (salt, self._hash(password, salt), int(must_change), rid),
            )
        return cur.rowcount > 0

    def check_password(self, rid: str, password: str) -> bool:
        with self.lock:
            row = self.db.execute("SELECT salt, hash FROM users WHERE id = ?", (rid,)).fetchone()
        return bool(row) and secrets.compare_digest(self._hash(password, row[0]), row[1])

    def delete_user(self, rid: str) -> bool:
        """Removes the account and its tokens; the profile and rides stay. Returns False if unknown."""
        with self.lock, self.db:
            self.db.execute("DELETE FROM tokens WHERE id = ?", (rid,))
            cur = self.db.execute("DELETE FROM users WHERE id = ?", (rid,))
        return cur.rowcount > 0

    def users(self) -> list[dict]:
        with self.lock:
            rows = self.db.execute("SELECT id, name, username FROM users ORDER BY name").fetchall()
        return [{"id": i, "name": n, "username": u} for i, n, u in rows]

    def login(self, username: str, password: str) -> dict | None:
        """Checks the password for a username (any case): {token, id, name, mustChange}, or None."""
        with self.lock:
            row = self.db.execute(
                "SELECT id, name, salt, hash, must_change FROM users WHERE username = ? COLLATE NOCASE",
                (username.strip(),),
            ).fetchone()
        if not row or not secrets.compare_digest(self._hash(password, row[2]), row[3]):
            return None
        token = secrets.token_urlsafe(24)
        with self.lock, self.db:
            self.db.execute("INSERT INTO tokens VALUES (?, ?)", (token, row[0]))
        return {"token": token, "id": row[0], "name": row[1], "mustChange": bool(row[4])}

    def whoami(self, token: str | None) -> dict | None:
        if not token:
            return None
        with self.lock:
            row = self.db.execute(
                "SELECT u.id, u.name, u.must_change, u.username FROM tokens t JOIN users u ON u.id = t.id"
                " WHERE t.token = ?",
                (token,),
            ).fetchone()
        return {"id": row[0], "name": row[1], "mustChange": bool(row[2]), "username": row[3]} if row else None

    def share(self, rid: str) -> float | None:
        """The handicap effort share a host last set for this rider, if any."""
        with self.lock:
            row = self.db.execute("SELECT share FROM shares WHERE id = ?", (rid,)).fetchone()
        return row[0] if row else None

    def set_share(self, rid: str, share: float | None) -> None:
        with self.lock, self.db:
            self.db.execute("DELETE FROM shares WHERE id = ?", (rid,))
            if share is not None:
                self.db.execute("INSERT INTO shares VALUES (?, ?)", (rid, share))

    def save_room(self, code: str, snapshot: dict) -> None:
        with self.lock, self.db:
            self.db.execute(
                "INSERT OR REPLACE INTO rooms VALUES (?, ?, ?)", (code, json.dumps(snapshot), time.time())
            )

    def delete_room(self, code: str) -> None:
        with self.lock, self.db:
            self.db.execute("DELETE FROM rooms WHERE code = ?", (code,))

    def load_rooms(self, max_age_s: float) -> list[dict]:
        """Snapshots younger than `max_age_s`; older ones are deleted."""
        with self.lock, self.db:
            self.db.execute("DELETE FROM rooms WHERE saved_at < ?", (time.time() - max_age_s,))
            rows = self.db.execute("SELECT json FROM rooms").fetchall()
        return [json.loads(r[0]) for r in rows]

    def backup(self, folder: Path, keep: int) -> Path:
        """Writes a dated copy of the database into `folder` and prunes all but the newest `keep`."""
        folder.mkdir(parents=True, exist_ok=True)
        dest = folder / f"cranky-{time.strftime('%Y%m%d-%H%M%S')}.db"
        with self.lock:
            copy = sqlite3.connect(dest)
            self.db.backup(copy)
            copy.close()
        for old in sorted(folder.glob("cranky-*.db"))[:-keep]:
            old.unlink()
        return dest

    def add_result(self, plan: str, summary: dict) -> None:
        """Records a finished bus ride for the season ladder."""
        with self.lock, self.db:
            self.db.execute(
                "INSERT INTO results (date, plan, json) VALUES (?, ?, ?)",
                (time.strftime("%Y-%m-%d"), plan, json.dumps(summary)),
            )

    def results(self, start: str, end: str) -> list[dict]:
        """Bus rides with start <= date < end (ISO dates), each as its summary plus date and plan."""
        with self.lock:
            rows = self.db.execute(
                "SELECT date, plan, json FROM results WHERE date >= ? AND date < ? ORDER BY n", (start, end)
            ).fetchall()
        return [{**json.loads(j), "date": d, "plan": p} for d, p, j in rows]

    def backfill_bus_results(self) -> int:
        """Gives bus rides saved before rides carried their crew result one from the season ladder's results.

        A results row knows its plan, the day the bus finished (server time) and every rider on it, so a
        crew ride by one of those riders, on that plan, finishing that day, is the same ride. Same-day repeats
        pair up in order. Results from before every game reached the ladder are all bus rides.

        Returns:
            How many rides were given a result.
        """
        with self.lock, self.db:
            rides = self.db.execute(
                "SELECT n, rider, json FROM rides WHERE json_extract(json, '$.crew') AND "
                "json_extract(json, '$.group') IS NULL AND json_extract(json, '$.route') IS NULL AND "
                "json_extract(json, '$.test') IS NOT 1 ORDER BY n"
            ).fetchall()
            results = self.db.execute("SELECT date, plan, json FROM results ORDER BY n").fetchall()
            pool: dict[tuple[str, str, str], list[dict]] = {}
            for day, plan, j in results:
                summary = json.loads(j)
                for r in summary.get("riders", []):
                    pool.setdefault((r.get("id", ""), plan, day), []).append(summary)
            done = 0
            for n, rider, j in rides:
                ride = json.loads(j)
                rec = ride.get("record", {})
                try:
                    start = datetime.fromisoformat(rec.get("date", "").replace("Z", "+00:00"))
                except ValueError:
                    continue
                end = start + timedelta(seconds=rec.get("secs", 0))
                # the server may have moved (PC, then Railway): its own zone, eastern Australia, UTC
                days = [end.astimezone(z).strftime("%Y-%m-%d") for z in (None, *AU_EAST, UTC)]
                match = next((m for d in days if (m := pool.get((rider, ride.get("planName", ""), d)))), None)
                if match:
                    ride["group"] = match.pop(0)
                    self.db.execute("UPDATE rides SET json = ? WHERE n = ?", (json.dumps(ride), n))
                    done += 1
        return done
