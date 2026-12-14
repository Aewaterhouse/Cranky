"""Road bot brains: W'bal, the power cap, bunch sensing, sprints, dropping, the field and the grid."""

import asyncio
import time
from collections import Counter

import pytest
from bot_field import DT, field

from zombie_bus_server import config as C
from zombie_bus_server import road_bots
from zombie_bus_server.bot_brain import Brain, cap, drive, sense, spend, think
from zombie_bus_server.bot_terrain import kick_m
from zombie_bus_server.modes.race import ride_secs
from zombie_bus_server.modes.road import RoadSim
from zombie_bus_server.road_room import RoadRoom
from zombie_bus_server.session import Rider


def brain(**kw) -> Brain:
    return Brain("b", kw.pop("kind", "allrounder"), 200.0, 10000.0, 1000.0, traits=kw.pop("traits", {}), **kw)


def test_wbal_spends_above_cp_and_recovers_faster_when_emptier():
    b = brain()
    spend(b, 300, 10)
    assert b.wbal == pytest.approx(9000)
    for _ in range(10_000):
        spend(b, 0, 1)
    assert b.wbal <= b.wp
    low, high = brain(wbal=2000.0), brain(wbal=8000.0)
    spend(low, 100, 1)
    spend(high, 100, 1)
    assert low.wbal - 2000 > high.wbal - 8000 > 0


def test_an_empty_tank_caps_power_at_cp():
    assert cap(brain(wbal=0.0)) == 200
    assert cap(brain()) == min(1000, 200 + 10000 / C.ROAD_BOT_WBAL_CAP_S)


def test_groups_cut_where_riders_are_more_than_a_group_gap_apart():
    sim = RoadSim("nundah-crit", 3, game="race")
    for rid, d in [("a", 100), ("b", 98), ("c", 95), ("d", 70), ("e", 68), ("f", 20)]:
        sim.add(rid, 70, 200).d = d
    sim.el = 1
    f = sense(sim, {})
    assert [m.id for m in f.order] == list("abcdef") and f.grp == [0, 0, 0, 1, 1, 2]
    assert f.ahead_s[0] is None and f.ahead_s[1] == pytest.approx(25 / 3) and f.behind_s[2] is None


def test_a_sprinter_goes_all_out_from_the_last_corner_or_its_own_distance():
    sim, brains = field("nundah-crit", 1, "race", "C", 3, 1)
    b = next(b for b in brains.values() if b.kind == "sprinter")
    m = sim.movers[b.id]
    sim.el, m.v = 60.0, 12.0
    go = max(b.traits["sprint_m"], b.traits["kick"] * kick_m("nundah-crit", False, sim.road.at))
    for left in (2000, 800, go + 1, go - 1):
        m.d = sim.road.distance - left
        p = think(b, sim, m, sense(sim, brains), brains, DT)
        assert (b.state == "sprint") == (left < go)
    assert p > max(0.95 * b.p5, cap(b))  # its real 5 s power, W'bal spent by the line, not the general cap


def test_a_bot_that_cannot_hold_the_wheel_is_dropped_and_stops_chasing():
    sim = RoadSim("nundah-crit", 3, game="race")
    lead, b = sim.add("lead", 70, 300), sim.add("b", 70, 200)
    lead.d, lead.v, lead.p, b.d, b.v = 120, 12, 300, 100, 10
    sim.el = 60
    brains = {"b": brain(wbal=100.0, wheel="lead", wgap=19.0)}
    for _ in range(C.ROAD_BOT_DROP[2] * C.ROAD_TICK_HZ + 2):
        lead.d += 0.25
        p = think(brains["b"], sim, b, sense(sim, brains), brains, DT)
    assert brains["b"].state == "dropped" and p == pytest.approx(C.ROAD_BOT_DROPPED_X * 200)


def test_a_dropped_bot_alone_eases_for_a_rider_close_behind():
    sim = RoadSim("nundah-crit", 3, game="race")
    b, o = sim.add("b", 70, 200), sim.add("o", 70, 200)
    b.d, b.v, o.d, o.v, sim.el = 100, 10, 50, 10, 60
    brains = {"b": brain(state="dropped", wbal=1000.0)}
    p = think(brains["b"], sim, b, sense(sim, brains), brains, DT)
    assert p == pytest.approx(C.ROAD_BOT_SWING[0] * 200)  # 5 s back: wait for company
    o.d = -100
    p = think(brains["b"], sim, b, sense(sim, brains), brains, DT)
    assert p == pytest.approx(C.ROAD_BOT_DROPPED_X * 200)  # 20 s back: ride on


def test_a_surge_is_a_move_to_answer_only_up_a_climb():
    sim = RoadSim("howick-street-crit", 3, game="race")
    s = sim.add("s", 65, 200)
    s.d, sim.el = 400, 60  # Lord Street
    brains = {"s": brain(kind="puncher", state="attack", move="surge")}
    assert "s" in sense(sim, brains).keys
    s.d = 1000  # the descent
    assert "s" not in sense(sim, brains).keys


def test_the_same_seed_gives_the_same_race():
    def run() -> list:
        sim, brains = field("nundah-crit", 1, "race", "C", 7, 5)
        for _ in range(int(120 / DT)):
            drive(sim, brains, DT)
            sim.step(DT)
        return [(m.id, round(m.d, 3)) for m in sim.movers.values()]

    assert run() == run()


def test_every_field_has_a_sprinter_and_a_big_one_has_several_of_each():
    def kinds(n: int) -> Counter:
        room = RoadRoom("MIX")
        road_bots.set_bots(room, n)
        return Counter(x["kind"] for x in room.roster.values())

    assert all(kinds(n)["sprinter"] for n in range(1, 30))
    assert kinds(2)["rouleur"] and min(kinds(20).values()) >= 2 and len(kinds(20)) == 6


def test_the_grade_follows_the_room_until_the_host_picks_one():
    room = RoadRoom("GRAD")
    room.riders["a"] = Rider("a", "A", 300, "hard", connected=True)
    room.weight_of = lambda rid: 70.0  # 4.3 W/kg
    road_bots.set_bots(room, 5)
    assert road_bots.grade(room) == "A" and room.lobby_msg()["suggest"] == "A"
    room.grade = "E"
    road_bots.draw(room)
    sprinter = next(rid for rid, x in room.roster.items() if x["kind"] == "sprinter")
    assert room.riders[sprinter].ftp == pytest.approx(1.7 * 0.92 * room.kg_of(sprinter), rel=0.03)


def test_aggressiveness_changes_how_often_they_attack_not_how_strong_they_are():
    def field_of(agg: str) -> dict:
        room = RoadRoom("AGG")
        room.agg = agg
        road_bots.set_bots(room, 29)
        return road_bots.brains(room)

    calm, chaos = field_of("calm"), field_of("chaos")

    def moves(bs):
        return sum(bool(b.traits.get(k)) for b in bs.values() for k in ("attack", "late", "flyer"))

    assert moves(calm) < moves(chaos)
    assert [b.cp for b in calm.values()] == [b.cp for b in chaos.values()]


def test_the_field_lines_up_on_a_grid_with_the_people_in_front():
    sim, _ = field("nundah-crit", 1, "race", "C", 9, 1)
    rows = Counter(m.d for m in sim.movers.values())
    assert sim.movers["h"].d == 0 and max(rows.values()) == len(C.ROAD_GRID_LANES)
    assert sorted(rows) == [-C.ROAD_GRID_ROW_M * k for k in range(len(rows))][::-1]
    assert len({m.lane for m in sim.movers.values()}) == len(C.ROAD_GRID_LANES)


def test_thirty_riders_step_well_inside_a_tick():
    sim, brains = field("nundah-crit", 5, "crit", "B", 29, 2)
    for _ in range(int(90 / DT)):
        drive(sim, brains, DT)
        sim.step(DT)
    t = time.perf_counter()
    for _ in range(200):
        drive(sim, brains, DT)
        sim.step(DT)
    ms = (time.perf_counter() - t) / 200 * 1000
    print(f"30 riders: {ms:.2f} ms per tick")
    assert ms < 5


def test_a_handicap_of_thirty_starts_quickly():
    ride_secs.cache_clear()
    room = RoadRoom("HC30")
    room.riders["h"] = Rider("h", "H", 250, "hard", connected=True)
    road_bots.set_bots(room, 29)
    room.route, room.laps, room.game = "akuna-bay", 1, "handicap"

    async def go() -> float:
        t = time.perf_counter()
        room.start()
        room.task.cancel()
        return time.perf_counter() - t

    assert asyncio.run(go()) < 1.0
    starts = room.sim.rules.state(room.sim)["starts"]
    assert len(starts) == 30 and min(starts.values()) == 0
