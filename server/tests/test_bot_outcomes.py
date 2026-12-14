"""Headless races across the grades: do the bots race like people? Slow: `uv run pytest -m slow -s`."""

from concurrent.futures import ProcessPoolExecutor

import pytest
from bot_field import chase, chase_stats, race, stats, terrain_stats

GRADES = "EDCBA"
CRIT, ROAD = ("nundah-crit", 8, "crit", 11, 18), ("darren-smith", 1, "race", 11, 6)


def one(job: tuple) -> dict:
    (route, laps, game, bots, _), grade, seed = job
    return race(route, laps, game, grade, bots, seed)


def table(ex: ProcessPoolExecutor, setup: tuple) -> dict[str, dict]:
    out = {}
    for g in GRADES:
        rows = list(ex.map(one, [(setup, g, s) for s in range(setup[-1])]))
        out[g] = stats(rows) | {"rows": rows}
        print(setup[0], g, {k: v for k, v in out[g].items() if k != "rows"})
    return out


@pytest.mark.slow
def test_bots_race_like_people():
    with ProcessPoolExecutor(3) as ex:
        crit, road = table(ex, CRIT), table(ex, ROAD)
    rows = [r for t in (crit, road) for s in t.values() for r in s["rows"]]
    crits = [r for s in crit.values() for r in s["rows"]]
    big = [r for r in crits if r["bunch"] >= 5]
    assert sum(r["win"] == "sprinter" for r in big) >= 0.6 * len(big)  # sprinters win bunch finishes
    assert sum(r["break"] for r in crits) >= 0.25 * len(crits)  # breaks go...
    assert 0 < sum(r["stick"] for r in crits) <= 0.4 * len(crits)  # ... and sometimes stay away
    late = [r for r in rows if r["late"]]
    assert len(late) >= 0.1 * len(rows) and 0 < sum(r["late_won"] for r in late) < len(late)
    chase = sum((r["chase_s"] for r in rows), start=type(rows[0]["chase_s"])())
    assert chase["sprinter"] <= 0.1 * sum(chase.values())  # sprinters sit on
    for g in "ED":
        assert crit[g]["human_in"] >= 75  # a 2.4 W/kg rider hangs on in the easy grades...
    assert crit["A"]["human_in"] <= 20 and road["A"]["human_in"] <= 20  # ... and is dropped by racers
    for t in (crit, road):
        speeds = [t[g]["kmh"] for g in GRADES]
        assert speeds == sorted(speeds)


def hills(seed: int) -> dict:
    return race("darren-smith", 1, "race", "C", 11, seed)


def breakaway(job: tuple) -> dict:
    route, laps, wkg, go, seed = job
    return chase(route, laps, "C", 11, seed, wkg, go)


@pytest.mark.slow
def test_bots_push_hills_coast_down_attack_at_crests_and_chase_a_person():
    with ProcessPoolExecutor(3) as ex:
        t = terrain_stats(list(ex.map(hills, range(6))))
        club = chase_stats(list(ex.map(breakaway, [("nundah-crit", 8, 3.5, 3000, s) for s in range(12)])))
        jobs = [
            (r, n, 4.2, go, s)
            for r, n, go in (("nundah-crit", 8, 3000), ("darren-smith", 1, 4000))
            for s in range(12)
        ]
        strong = chase_stats(list(ex.map(breakaway, jobs)))
    print("Darren Smith C", t, "\nchase 3.5 W/kg", club, "\nchase 4.2 W/kg", strong)
    # 1.35 (was 1.5): the baked profile has 15% of the race over 4% (was 12%), more of it early tempo climbing
    assert t["w_climb"] >= 1.35 * t["w_flat"] and t["coast_desc"] >= 50  # push up, recover down
    at = t["at"]
    assert at.get("crest", 0) + at.get("off-descent", 0) >= 0.35 * sum(at.values())  # moves at key moments
    assert club["caught"] >= 70  # a club rider who gets clear is brought back...
    assert strong["solo_win"] > 0  # ... and a very strong ride can stay away (always, at realistic draft)
