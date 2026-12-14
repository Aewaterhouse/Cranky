"""The title and description a ride gets on Strava, from its saved summary and what the server knows besides.

Written the way a rider would: a title that says what the ride was, a line or two of result and numbers, at
most one notable thing (a crew best, a PR or an award), one fun line and the link. No segment lists or emojis.
"""

from typing import Any

from . import config
from .strava_games import GONE, clock, game, km, power

SIGN_OFF = "Ridden on Cranky · cranky.life"
DUR = {1: "1 s", 5: "5 s", 15: "15 s", 30: "30 s", 60: "1 min", 120: "2 min", 300: "5 min", 600: "10 min"}
DUR |= {1200: "20 min", 3600: "60 min"}


def seg_time(secs: float) -> str:
    return f"{secs:.1f} s" if secs < 59.95 else clock(secs)


def power_best(s: dict[str, Any], prev: dict[int, float]) -> str:
    """'New 15 s best: 640 W (was 600).' for the familiar duration beaten by the most, or ''."""
    best = (s.get("record") or {}).get("best") or {}
    gains = []
    for d, label in DUR.items():
        new, old = best.get(str(d), best.get(d)), prev.get(d)
        if new and old and new > old:
            gains.append(((new - old) / old, f"New {label} best: {round(new)} W (was {round(old)})."))
    return max(gains)[1] if gains else ""


def notable(s: dict[str, Any], prev: dict[int, float], places: dict[str, tuple[int, int]]) -> str:
    """The one line worth it: the crew's best on a climb or sprint, else a segment PR, else a power best."""
    efforts = [x for x in s.get("segments") or [] if isinstance(x, dict) and x.get("secs")]
    peaks = [x for x in efforts if x.get("kind") in ("climb", "sprint")]
    kings = [
        (x, n) for x in peaks for at, n in [places.get(x.get("segment", ""), (0, 0))] if at == 1 and n > 1
    ]
    if kings:
        k, n = min(kings, key=lambda x: x[0]["secs"])
        return f"Quickest of {n} in the crew on {k.get('name', 'a segment')}: {seg_time(k['secs'])}."
    prs = [x for x in peaks + efforts if x.get("pr") and x.get("prevS")]
    if prs:
        p = prs[0]
        return f"PR on {p.get('name', 'a segment')}: {seg_time(p['secs'])} (was {seg_time(p['prevS'])})."
    return power_best(s, prev)


def fun(s: dict[str, Any]) -> str:
    """One silly line: the horde on a bus ride, else the meat pies burned."""
    g = s.get("group") or {}
    if g and g.get("mode") not in GONE and not s.get("race"):
        if (g.get("armour") or 0) > 0:
            return f"Kept the horde {round(g.get('gap') or 0)} m back. They'll be fine."
        return "Caught by the horde. Eaten, mostly."
    pies = ((s.get("record") or {}).get("kj") or 0) / config.STRAVA_PIE_KJ
    return f"Burned off {pies:.1f} meat pies. Replace as needed." if pies >= 0.5 else ""


def describe(
    s: dict[str, Any], rider: str, link: str = "", ctx: dict[str, Any] | None = None, cat: bool = False
) -> tuple[str, str]:
    """(title, description) for one of `rider`'s saved rides.

    `link` is the postcard page, when it has one. `ctx` is what the server knows besides the ride: `prev`, the
    rider's best power at each duration before this ride, and `places`, (place, riders) in the crew for each
    segment ridden. `cat` puts a race's category in (intervals.icu; Strava posts leave it out).
    """
    ctx = ctx or {}
    secs = (s.get("record") or {}).get("secs") or 0
    award = ""
    if played := game(s, rider, cat):
        title, lead, award = played
    elif s.get("route"):
        title = f"{s['route'].get('name', 'Free ride')} · Cranky {'group' if s.get('crew') else 'free'} ride"
        climbed = f"{round(s.get('ascent') or 0)} m climbed"
        lead = [f"{km(s.get('distance'))} · {climbed} · {clock(secs)}", power(s)]
    else:
        title = f"{s.get('planName') or 'Ride'} · Cranky workout"
        comp = s.get("compliance") or 0
        load = f"TSS {s.get('tss', 0)} · IF {s.get('if', 0)}" + (f" · {comp:.0%} on plan" if comp else "")
        lead = [f"{clock(secs)} · {power(s)}", load]
    extra = [x for x in (award or notable(s, ctx.get("prev") or {}, ctx.get("places") or {}), fun(s)) if x]
    end = [*([f"Postcard: {link}"] if link else []), SIGN_OFF]
    return title, "\n".join([*lead, *([""] + extra if extra else []), "", *end])
