import pytest

from zombie_bus_server.plan import (
    aliases,
    block_target,
    event_for,
    flatten,
    load_plans,
    locate,
    raw_plan,
    rep_range,
    total,
)


def test_all_plans_load_and_validate():
    plans = load_plans()
    assert len(plans) >= 10
    for p in plans.values():
        assert total(flatten(p["blocks"])) > 0


def test_targets_match_client():
    assert block_target({"type": "steady", "dur": 10, "pct": 90}, "hard", 0) == pytest.approx(0.9)
    assert block_target({"type": "steady", "dur": 10, "pct": 90}, "easy", 0) == pytest.approx(0.72)
    pct = {"hard": 90, "medium": 85, "easy": 70}
    assert block_target({"type": "steady", "dur": 10, "pct": pct}, "medium", 0) == pytest.approx(0.85)
    assert block_target({"type": "ramp", "dur": 100, "pct": [50, 70]}, "hard", 50) == pytest.approx(0.6)
    ou = {"type": "over-under", "dur": 240, "pct": [95, 105], "step": 60}
    assert block_target(ou, "hard", 30) == pytest.approx(0.95)
    assert block_target(ou, "hard", 90) == pytest.approx(1.05)
    assert block_target({"type": "sprint", "dur": 10}, "hard", 0) is None


def test_flatten_and_locate():
    blocks = flatten(load_plans()["ss-15"]["blocks"])
    assert total(blocks) == 600 + 3 * 1200 + 300
    assert locate(blocks, 700) == (1, 100)
    assert locate(blocks, 1e6) is None


def test_events_mapping():
    blocks = flatten(load_plans()["bus-crew-45"]["blocks"])
    evs = [event_for(blocks, i) for i in range(len(blocks))]
    assert evs[0] == "warmup" and evs[-1] == "cooldown"
    assert {"roadblock", "surge", "servo", "longhaul"} <= set(evs)


def test_ramp_blocks_become_rampup():
    blocks = flatten(load_plans()["bus-valley-climb"]["blocks"])
    evs = [event_for(blocks, i) for i in range(len(blocks))]
    assert evs.count("rampup") == 3 and evs[0] == "warmup" and evs[-1] == "cooldown"


def test_rep_override_and_aliases():
    ss = load_plans()["ss-15"]
    assert rep_range(ss) == (1, 5)
    four = raw_plan("ss-15@4")
    assert (four["id"], four["name"]) == ("ss-15@4", "Sweet Spot 4x15")
    assert total(flatten(four["blocks"])) == 600 + 4 * 1200 + 300
    assert raw_plan("ss-15@3") is ss and raw_plan("ss-15@99")["id"] == "ss-15@5"
    assert raw_plan("microbursts@4")["name"] == "Microbursts ×4"
    assert raw_plan("bus-crew-45@5") is load_plans()["bus-crew-45"]
    assert raw_plan("ss-15@x") is None and raw_plan("nope@3") is None
    assert raw_plan("ss-2x15")["id"] == "ss-15@2" and raw_plan("ss-3x15") is ss
    for old, to in aliases().items():
        assert raw_plan(old)["id"] == to
