"""Planned rides from a rider's intervals.icu calendar, each with its .zwo for the client's workout import.

Only Ride and VirtualRide workouts with structured steps. The server's date can be a day off the rider's,
so it asks for yesterday onwards and the device picks its own today.
"""

import time
from datetime import date, timedelta

from . import config
from .intervals import Intervals, send

cache: dict[tuple[str, str], tuple[float, list[dict]]] = {}


def planned(icu: Intervals, rider: str, today: date | None = None, now: float | None = None) -> list[dict]:
    """The rider's planned rides, soonest first; [] when not connected.

    Raises:
        PermissionError: intervals.icu turned the key down.
        httpx.HTTPError, Busy: intervals.icu is away or rate limited.
    """
    conn = icu._conn(rider)
    if not conn:
        return []
    athlete, key = conn
    now = time.time() if now is None else now
    hit = cache.get((rider, athlete))
    if hit and now - hit[0] < config.INTERVALS_PLAN_CACHE_S:
        return hit[1]
    d = today or date.today()
    r = send(
        "GET",
        f"/athlete/{athlete}/events",
        key,
        params={
            "oldest": (d - timedelta(days=1)).isoformat(),
            "newest": (d + timedelta(days=config.INTERVALS_PLAN_DAYS)).isoformat(),
            "category": "WORKOUT",
        },
    )
    if r.status_code in (401, 403):
        raise PermissionError("intervals.icu didn't accept your key. Connect again.")
    r.raise_for_status()
    rides = [
        e
        for e in r.json()
        if e.get("type") in ("Ride", "VirtualRide") and (e.get("workout_doc") or {}).get("steps")
    ]
    out = []
    for e in sorted(rides, key=lambda e: e.get("start_date_local") or "")[: config.INTERVALS_PLAN_MAX]:
        f = send("GET", f"/athlete/{athlete}/events/{e['id']}/download.zwo", key)
        if f.status_code == 200 and "<workout" in f.text:
            out.append(
                {
                    "id": e["id"],
                    "date": (e.get("start_date_local") or "")[:10],
                    "name": e.get("name") or "Workout",
                    "zwo": f.text,
                }
            )
    cache[(rider, athlete)] = (now, out)
    return out
