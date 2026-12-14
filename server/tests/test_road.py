"""Road rides without sockets: the sim, its rules, the bots and the snapshot."""

import asyncio

import pytest

from zombie_bus_server import config as C
from zombie_bus_server import road_bots
from zombie_bus_server.modes.road import RoadSim
from zombie_bus_server.road_room import RoadRoom
from zombie_bus_server.session import Rider

DT = 1 / C.ROAD_TICK_HZ
FOUR = [(300, 80), (280, 60), (250, 75), (200, 90)]  # watts, kg


def ride(sim: RoadSim, secs: float) -> None:
    for _ in range(round((secs - min(sim.el, 0)) / DT)):
        sim.step(DT)


def four(route: str, laps: int = 1, together: bool = False) -> RoadSim:
    sim = RoadSim(route, laps, together)
    for k, (w, kg) in enumerate(FOUR):
        sim.add(f"r{k}", kg, 250).p = w
    return sim


def test_countdown_holds_everyone_on_the_line():
    sim = four("nundah-crit")
    for _ in range(C.ROAD_COUNTDOWN_S * C.ROAD_TICK_HZ - 1):
        sim.step(DT)
    assert sim.el < 0 and all(m.d == 0 and m.v == 0 for m in sim.movers.values())
    ride(sim, 5)
    assert all(m.d > 0 for m in sim.movers.values())


def test_howick_rides_as_a_baked_loop_for_several_laps():
    sim = four("howick-street-crit", 3)
    assert sim.road.distance == pytest.approx(3 * 1648.84, abs=1)
    while not sim.rules.over(sim):
        sim.step(DT)
    assert all(r["time"] for r in sim.rules.results(sim))


@pytest.mark.parametrize("route, lap", [("muzz-outer", 1161.73), ("muzz-inner", 1466.2)])
def test_muzz_layouts_ride_as_baked_loops(route, lap):
    sim = four(route, 2)
    assert sim.road.distance == pytest.approx(2 * lap, abs=1)
    while not sim.rules.over(sim):
        sim.step(DT)
    assert all(r["time"] for r in sim.rules.results(sim))


def test_darren_smith_rides_its_pack_to_the_school_oval():
    sim = four("darren-smith")
    assert sim.road.finish == "Race finish" and sim.road.distance == pytest.approx(25795.2, abs=1)
    while not sim.rules.over(sim):
        sim.step(DT)
    assert sim.rules.results(sim)[0]["time"]  # the slowest may run out of grace on 26 km of hills


def test_metros_rides_its_pack_to_the_line_at_kalbar():
    sim = four("metros-road-race")
    assert sim.road.finish == "Race finish" and sim.road.distance == pytest.approx(31088.5, abs=1)
    while not sim.rules.over(sim):
        sim.step(DT)
    assert sim.rules.results(sim)[0]["time"]


def test_mondo_rides_its_pack_point_to_point_to_the_summit():
    sim = four("mondo", 3)  # laps mean nothing off a loop
    assert not sim.road.lap.loop and sim.road.laps == 1 and sim.road.finish is None
    assert sim.road.distance == pytest.approx(28927.05, abs=1)
    while not sim.rules.over(sim):
        sim.step(DT)
    assert sim.rules.results(sim)[0]["time"]


def test_lakeside_rides_as_a_baked_loop():
    sim = four("lakeside", 2)
    assert sim.road.distance == pytest.approx(2 * 2328.49, abs=1)
    while not sim.rules.over(sim):
        sim.step(DT)
    assert all(r["time"] for r in sim.rules.results(sim))


def test_more_watts_per_kilo_wins_uphill():
    sim = four("willunga-hill")
    while not sim.rules.over(sim):
        sim.step(DT)
    rows = sim.rules.results(sim)
    assert [r["id"] for r in rows] == ["r1", "r0", "r2", "r3"]
    assert [r["place"] for r in rows] == [1, 2, 3, 4]
    assert all(r["time"] and r["dist"] == sim.road.distance and not r["late"] for r in rows)
    assert rows[0]["avgPower"] == pytest.approx(280, abs=3) and rows[0]["wkg"] == pytest.approx(
        4.67, abs=0.05
    )
    assert rows[0]["time"] < rows[1]["time"] < rows[2]["time"] < rows[3]["time"]


def pair(drafting: str) -> RoadSim:
    """A 250 W leader and a 215 W follower of the same weight, started on the wheel at speed."""
    sim = RoadSim("beach-road", drafting=drafting)
    lead, follow = sim.add("lead", 75, 250), sim.add("follow", 75, 250)
    lead.p, follow.p = 250, 215
    ride(sim, 0)
    lead.d, lead.v, follow.d, follow.v = 501.0, 10.0, 500.0, 10.0
    ride(sim, 120)
    return sim


def test_drafting_saves_power_for_a_follower():
    sim = pair("realistic")
    lead, follow = sim.movers["lead"], sim.movers["follow"]
    assert 0 < lead.d - follow.d < C.DRAFT_REACH_M  # still on the wheel with 35 W less
    assert follow.draft < 1 and lead.draft == 1
    saved = next(r for r in sim.rules.results(sim) if r["id"] == "follow")["saved"]
    assert saved > 15
    alone = pair("off")
    assert alone.movers["follow"].draft == 1
    assert alone.movers["lead"].d - alone.movers["follow"].d > C.DRAFT_REACH_M  # dropped without it


def test_a_bunch_drafts_better_than_one_wheel():
    sim = four("beach-road")
    ride(sim, 0)
    for k, m in enumerate(sim.movers.values()):
        m.d, m.v = 400 - 2.0 * k, 10.0
    sim.step(DT)
    drafts = [m.draft for m in sim.movers.values()]
    assert drafts[0] == 1 and drafts[1] > drafts[2] > drafts[3] >= 1 - C.DRAFT_LEVELS["strong"][-1]
    assert {m.lane for m in sim.movers.values()} == set(C.ROAD_LANES)


def test_keep_together_narrows_the_gaps():
    def spread(together: bool) -> float:
        sim = four("nundah-crit", 5, together)
        ride(sim, 300)
        ds = [m.d for m in sim.movers.values()]
        assert all(1 - C.BAND_MAX <= m.band <= 1 + C.BAND_MAX for m in sim.movers.values())
        return max(ds) - min(ds)

    apart, banded = spread(False), spread(True)
    assert banded < apart * 0.6
    assert banded < C.BAND_FULL_M * 2


def test_the_band_never_changes_the_physics_speed():
    free, band = four("nundah-crit", 5, False), four("nundah-crit", 5, True)
    for sim in (free, band):
        sim.movers["r3"].p = 0  # a rider who stops just stops
        ride(sim, 60)
    assert band.movers["r3"].v == free.movers["r3"].v == 0 and band.movers["r3"].st == "stopped"
    assert band.movers["r3"].band == 1  # a stopped rider does not drag the group back
    assert band.movers["r0"].d > 300


def test_late_joiner_starts_on_the_back_of_the_group():
    sim = four("nundah-crit", 5)
    ride(sim, 90)
    back = min(m.d for m in sim.movers.values())
    late = sim.add("late", 70, 220)
    assert late.d == pytest.approx(back - C.ROAD_LATE_GAP_M) and late.v > 3 and late.start_el == sim.el
    ride(sim, 100)
    row = next(r for r in sim.rules.results(sim) if r["id"] == "late")
    assert row["late"] and row["dist"] < sim.movers["late"].d


def test_ride_ends_when_the_humans_present_are_home():
    sim = four("nundah-crit")
    sim.movers["r3"].here = False  # walked off; nobody waits for them
    sim.add("bot-dave", 84, 200, bot=True).p = 50
    fx = []
    while not sim.rules.over(sim):
        fx += sim.step(DT)
    assert [f["k"] for f in fx].count("finish") >= 3 and fx[0]["text"] == "1"
    rows = {r["id"]: r for r in sim.rules.results(sim)}
    assert rows["bot-dave"]["time"] is None and rows["bot-dave"]["dist"] < sim.road.distance
    assert rows["r0"]["place"] < rows["bot-dave"]["place"]


def test_snapshot_round_trip():
    sim = four("nundah-crit", 3, True)
    ride(sim, 40)
    back = RoadSim.from_dict(sim.to_dict())
    assert back.riders() == sim.riders() and back.el == sim.el and back.road.laps == 3
    sim.step(DT)
    back.step(DT)
    assert back.riders() == sim.riders()


def test_bots_fill_the_room_and_copy_the_humans_fitness():
    room = RoadRoom("TEST")
    room.riders["a"] = Rider("a", "A", 300, "hard", connected=True)
    road_bots.set_bots(room, 40)
    bots = [r for r in room.riders.values() if r.bot]
    assert len(bots) == C.ROAD_MAX_RIDERS - 1 and len({r.name for r in bots}) == len(bots)
    _, wkg, _, _ = C.ROAD_BOT_GRADES[C.ROAD_BOT_DEFAULT_GRADE]  # nobody has set a weight: club grade
    assert all(r.ftp == pytest.approx(wkg * room.kg_of(r.id), rel=0.1) for r in bots)
    lobby = room.lobby_msg()
    assert all(x["line"] and x["nick"] and x["kind"] for x in lobby["riders"] if x["bot"])
    assert lobby["kind"] == "road" and lobby["grade"] == lobby["suggest"] == "C"
    road_bots.set_bots(room, 2)
    assert sum(r.bot for r in room.riders.values()) == 2

    async def go() -> dict:
        room.start()
        room.task.cancel()
        return [room.step(DT) for _ in range(200)][-1]

    tick = asyncio.run(go())
    assert all(v["d"] > 100 for k, v in tick["riders"].items() if k != "a")
    assert "tgt" not in str(tick)
    back = RoadRoom.from_dict(room.to_dict())
    assert back.paused and back.sim and back.sim.riders().keys() == tick["riders"].keys()


def test_the_host_sets_the_drafting_level_for_the_ride():
    from test_resume import FakeWS, join

    async def main():
        room, ws = RoadRoom("DRFT"), FakeWS()
        await room.handle("h0", ws, join("H0"))
        await room.handle(
            "h0", ws, {"t": "road", "route": "beach-road", "laps": 1, "style": "social", "draft": "off"}
        )
        lobby = [m for m in ws.sent if m["t"] == "lobby"][-1]
        room.start()
        room.task.cancel()
        return room, lobby

    room, lobby = asyncio.run(main())
    assert lobby["draft"] == "off" and room.sim.drafting == "off"
    assert RoadSim.from_dict(room.sim.to_dict()).drafting == "off"
    assert RoadRoom.from_dict(room.to_dict()).drafting == "off"


def test_the_host_back_from_a_dropout_takes_the_host_seat_again(monkeypatch):
    from test_resume import FakeWS, join

    monkeypatch.setattr(C, "COUNTDOWN_S", 0)

    async def main():
        room, ws = RoadRoom("DROP"), FakeWS()
        for n in range(2):
            await room.handle(f"h{n}", ws, join(f"H{n}"))
        room.start()
        room.task.cancel()
        await room.disconnect("h0", ws)
        assert room.host == "h1"  # the ride keeps a host while h0 is away
        await room.handle("h0", ws, join("H0"))
        assert room.host == "h0"
        await room.handle("h1", ws, join("H1"))  # a guest's reconnect leaves it be
        assert room.host == "h0" and RoadRoom.from_dict(room.to_dict()).owner == "h0"

    asyncio.run(main())
