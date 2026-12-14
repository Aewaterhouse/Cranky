"""A race's or crew game's part of a ride's Strava post: its title, the lines it leads with and my award."""

from typing import Any

# Crew games that have gone: old rides in them still get a plain post with the game's name and the numbers.
GONE = {
    "madness": "VO2 Madness",
    "ambo": "Kidney Stone Express",
    "date": "Speed Dating",
    "climate": "Climate Lawsuit",
    "watch": "Watch Party",
    "last": "Last Rider Standing",
    "ttt": "Team Time Trial",
    "quiz": "Pub Quiz",
    "galley": "Galley Ship",
    "hunt": "The Hunt",
}
RACE = {"race": "road race", "points": "points race", "crit": "crit", "handicap": "handicap race"}


def nth(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def clock(secs: float) -> str:
    s = round(secs or 0)
    return f"{s // 3600}:{s // 60 % 60:02d}:{s % 60:02d}" if s >= 3600 else f"{s // 60}:{s % 60:02d}"


def km(m: float | None) -> str:
    return f"{(m or 0) / 1000:.1f} km"


def power(s: dict[str, Any]) -> str:
    return f"NP {s.get('np', 0)} W · avg {s.get('avgPower', 0)} W"


def race(s: dict[str, Any], cat: bool = False) -> tuple[str, list[str], str] | None:
    """'Nundah Crit · 3rd' and '3rd of 14 · 6 laps · 32.1 km · 41:20' from a road race's saved result.

    `cat` adds the bots' grade ('3rd of 14 · C cat · ...'): for intervals.icu, not Strava.
    """
    r = s.get("race")
    if not isinstance(r, dict):
        return None
    name, word = r.get("name") or "Cranky", RACE.get(r.get("game", ""), "road race")
    title = name if word.split()[-1] in name.lower().split() else f"{name} {word}"
    place, laps = r.get("place"), r.get("laps") or 0
    title += f" · {nth(place)}" if place else ""
    result = f"{nth(place)} of {r.get('of', '?')}" if place else "Did not finish"
    secs = (s.get("record") or {}).get("secs") or 0
    grade = [f"{r['grade']} cat"] if cat and r.get("grade") else []
    lead = " · ".join(
        [result, *grade, *([f"{laps} laps"] if laps > 1 else []), km(s.get("distance")), clock(secs)]
    )
    return title, [lead, power(s)], ""


def game(s: dict[str, Any], rider: str, cat: bool = False) -> tuple[str, list[str], str] | None:
    """(title, lead lines, my award or '') for a race or a crew game ride, or None for any other ride."""
    if got := race(s, cat):
        return got
    g = s.get("group") or {}
    if not g:
        return None
    crew = [r for r in g.get("riders", []) if isinstance(r, dict)]
    plan = s.get("planName") or "Ride"
    mine = next(
        (a for a in g.get("awards", []) if isinstance(a, dict) and a.get("id") == rider and a.get("award")),
        None,
    )
    award = f"Won {mine['award']}" + (f" ({mine['why']})." if mine.get("why") else ".") if mine else ""
    crew_line = f"Crew: {', '.join(r.get('name', '?') for r in crew)}"
    if g.get("mode") in GONE:
        score = g.get("score")
        top = " · ".join([*([f"Crew score {score}"] if score is not None else []), power(s)])
        return f"{GONE[g['mode']]} · {plan}", [top, crew_line], award
    gap = g.get("gap")
    fate = "survived" if (g.get("armour") or 0) > 0 else "caught"
    title = f"Zombie Bus · {plan} · {fate}" + (f" with a {gap} m gap" if gap is not None else "")
    top = f"Score {g.get('score', 0)} · {km(g.get('distance'))} · NP {s.get('np', 0)} W"
    return title, [top, crew_line], award
