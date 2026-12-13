"""Power curves mended from stored rides: the true best average power at each duration, never rising.

Rides saved before the curve had 23 durations only carry bests at the ten labelled ones, and merging them
with newer rides made riders' curves zig-zag. Every stored ride keeps its 1 Hz power, so the missing bests
are worked out again.
"""

import json
import time
from itertools import accumulate

from . import config


def best_efforts(power: list[float]) -> dict[int, int]:
    """Best average power at each curve duration from a 1 Hz series, never rising with duration."""
    pre = list(accumulate(power, initial=0))
    ds = [d for d in config.CURVE_DURATIONS if d <= len(power)]
    out = {d: int(max(pre[i] - pre[i - d] for i in range(d, len(pre))) / d + 0.5) for d in ds}
    for longer, d in zip(ds[::-1], ds[-2::-1], strict=False):
        out[d] = max(out[d], out[longer])
    return out


def non_rising(c: dict[int, dict]) -> dict[int, dict]:
    """Each best is at least every longer one, taking that effort's date (as the client's `nonRising`)."""
    out = dict(sorted(c.items()))
    ds = sorted(out, reverse=True)
    for longer, d in zip(ds, ds[1:], strict=False):
        if out[longer]["w"] > out[d]["w"]:
            out[d] = out[longer]
    return out


def mend(profile: dict, rides: list[dict]) -> bool:
    """Raises a profile's ride and all-time bests to those worked out from its stored rides; never lowers one.

    Args:
        profile: The rider's profile, changed in place.
        rides: The rider's stored ride summaries. Test rides and rides under 30 s count for nothing, as on
            the client.

    Returns:
        True if anything changed.
    """
    before = json.dumps(profile, sort_keys=True)
    kept = {r.get("date"): r for r in profile.get("rides") or [] if isinstance(r, dict)}
    all_time = {int(d): v for d, v in (profile.get("allTime") or {}).items()}
    for s in rides:
        date, power = (s.get("record") or {}).get("date"), s.get("power") or []
        if s.get("test") or len(power) < 30 or not date:
            continue
        best = best_efforts([p or 0 for p in power])
        if date in kept:
            old = {int(d): w for d, w in (kept[date].get("best") or {}).items()}
            kept[date]["best"] = {str(d): max(w, old.get(d, 0)) for d, w in (old | best).items()}
        for d, w in best.items():
            if d not in all_time or w > all_time[d]["w"]:
                all_time[d] = {"w": w, "date": date}
    for r in kept.values():
        b = non_rising({int(d): {"w": w} for d, w in (r.get("best") or {}).items()})
        r["best"] = {str(d): v["w"] for d, v in b.items()}
    profile["allTime"] = {str(d): v for d, v in non_rising(all_time).items()}
    return json.dumps(profile, sort_keys=True) != before


def mend_all(store) -> int:
    """Mends every profile's power curve at server start, stamping a mended one newer so devices take it.

    Returns:
        How many profiles changed.
    """
    with store.lock, store.db:
        profiles = store.db.execute("SELECT id, json FROM profiles").fetchall()
        done = 0
        for rid, raw in profiles:
            p = json.loads(raw)
            rows = store.db.execute("SELECT json FROM rides WHERE rider = ? ORDER BY n", (rid,))
            if not mend(p, [json.loads(j) for (j,) in rows]):
                continue
            p["updated"] = max(int(time.time() * 1000), p.get("updated", 0) + 1)
            store.db.execute(
                "UPDATE profiles SET updated = ?, json = ? WHERE id = ?", (p["updated"], json.dumps(p), rid)
            )
            done += 1
    return done
