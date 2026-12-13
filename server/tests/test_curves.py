import random

from zombie_bus_server.curves import best_efforts, mend, mend_all
from zombie_bus_server.store import Store

LEGACY = {
    "1": 950,
    "5": 880,
    "15": 560,
    "30": 470,
    "60": 420,
    "120": 345,
    "300": 330,
    "600": 290,
    "1200": 275,
}


def rising(c: dict) -> bool:
    ws = [c[k]["w"] if isinstance(c[k], dict) else c[k] for k in sorted(c, key=int)]
    return any(b > a for a, b in zip(ws, ws[1:], strict=False))


def intervals(seed: int = 7, secs: int = 3600) -> list[int]:
    r = random.Random(seed)
    return [180 + r.randint(0, 120) + (250 if i % 600 < 60 else 0) for i in range(secs)]


def test_best_efforts_are_true_bests_that_never_rise():
    b = best_efforts([100] * 10 + [500] * 5 + [100] * 30)
    assert b[1] == b[5] == 500 and 60 not in b
    assert b[15] == round((5 * 500 + 10 * 100) / 15)
    assert not rising(best_efforts([10, 0, 10] * 20))  # a 3 s window beats every 2 s one here


def test_mend_fills_old_rides_and_never_lowers_a_best():
    old = {"record": {"date": "2026-11-13T09:00:00Z", "secs": 1300}, "power": [330] * 1300}
    new = {"record": {"date": "2026-11-20T09:00:00Z", "secs": 3600}, "power": intervals()}
    sim = {"record": {"date": "2026-11-21T09:00:00Z", "secs": 3600}, "power": [900] * 3600, "test": True}
    new_best = {str(d): w for d, w in best_efforts(new["power"]).items()}
    when = old["record"]["date"]
    p = {
        "allTime": {**{d: {"w": w, "date": when} for d, w in LEGACY.items()}, "240": {"w": 1, "date": "x"}},
        "rides": [{"date": when, "best": dict(LEGACY)}, {"date": new["record"]["date"], "best": new_best}],
    }
    assert rising(p["allTime"])
    assert mend(p, [old, new, sim])
    assert not rising(p["allTime"])
    assert p["allTime"]["240"] == {"w": 330, "date": when}  # the old ride's true 4 min, not 1 W
    assert p["allTime"]["1"]["w"] == 950  # kept: higher than anything the stored power shows
    assert p["allTime"]["3600"]["date"] == new["record"]["date"]  # the simulator ride counts for nothing
    assert all(not rising(r["best"]) for r in p["rides"])
    assert not mend(p, [old, new, sim])  # a second pass changes nothing


def test_mend_all_stamps_mended_profiles_newer(tmp_path):
    s = Store(tmp_path / "t.db")
    s.put_profile(
        "steve", {"updated": 5, "allTime": {"300": {"w": 330, "date": "a"}, "240": {"w": 290, "date": "b"}}}
    )
    s.put_profile("kat", {"updated": 5, "allTime": {}})
    assert mend_all(s) == 1
    p = s.get_profile("steve")
    assert p["updated"] > 5 and p["allTime"]["240"] == {"w": 330, "date": "a"}
    assert mend_all(s) == 0
    assert s.get_profile("kat")["updated"] == 5
