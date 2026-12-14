"""Which way round and where it finishes: reversed laps, named finishes (pack 2.5) and the lines races use."""

import asyncio

import pytest
from test_race import DT, race_out, racers
from test_resume import FakeWS, join

from zombie_bus_server.modes.road import RoadSim
from zombie_bus_server.road_room import RoadRoom
from zombie_bus_server.road_route import Road, finish_in, load_lap, reverse_pts

L = 2328.49  # Lakeside's lap
HILL = 654.2  # its hill-top finish, forward


def test_reverse_points_run_back_from_the_length():
    pts = [[0, 0, 1, 0.0], [0, 1, 2, 10.0], [0, 2, 4, 30.0]]
    assert reverse_pts(pts) == [[0, 2, 4, 0.0], [0, 1, 2, 20.0], [0, 0, 1, 30.0]]
    assert reverse_pts([[1, 2, 3], [4, 5, 6]]) == [[4, 5, 6], [1, 2, 3]]


def test_a_finish_is_metres_into_the_lap_the_way_ridden():
    assert finish_in(HILL, L, False) == HILL
    assert finish_in(HILL, L, True) == pytest.approx(L - HILL)
    assert finish_in(0, L, False) == finish_in(0, L, True) == L  # the start line ends the lap
    assert finish_in(L, L, True) == L


def test_a_reversed_lap_climbs_what_the_forward_lap_descends():
    fwd, rev = load_lap("lakeside"), load_lap("lakeside", True)
    assert rev.rev and rev.two_way and rev.distance == pytest.approx(fwd.distance)
    assert (fwd.name, rev.name) == ("Lakeside", "Lakeside clockwise")
    n = len(fwd.grade)
    assert max(fwd.grade) == pytest.approx(-min(rev.grade), abs=1.5)
    for i in range(20, n - 20, 97):
        assert rev.grade[n - 1 - i] == pytest.approx(-fwd.grade[i - 1], abs=0.6), i
        assert rev.curv[n - 1 - i] == pytest.approx(-fwd.curv[i], abs=2e-3), i
    assert dict(fwd.finishes) == pytest.approx({"Flat sprint": fwd.distance, "Hill top": HILL}, abs=0.1)
    assert dict(rev.finishes)["Hill top"] == pytest.approx(fwd.distance - HILL, abs=0.1)
    # A rough route has no pack to ride backwards, so it stays forward.
    assert not load_lap("willunga-hill", True).rev and not load_lap("willunga-hill").finishes


@pytest.mark.parametrize("rev", [False, True])
def test_a_hill_top_race_ends_at_the_crest_on_its_last_lap(rev):
    road = Road("lakeside", 3, rev, "Hill top")
    at = L - HILL if rev else HILL
    assert road.at == pytest.approx(at, abs=0.1)
    assert road.distance == pytest.approx(2 * L + at, abs=0.1)
    assert [road.line(k) for k in (1, 2, 3)] == pytest.approx([at, L + at, 2 * L + at], abs=0.1)
    assert [road.lines_done(d) for d in (0, at - 1, at, L + at + 1, road.distance)] == [0, 0, 1, 2, 3]
    # The crest is near the top of the course whichever way round.
    assert (
        max(load_lap("lakeside", rev).grade[round((at - 60) / road.lap.space) : round(at / road.lap.space)])
        > 4
    )
    assert Road("lakeside", 3, rev, "Nowhere").distance == pytest.approx(3 * L, abs=0.1)
    assert Road("lakeside", 3, rev).lines_done(L) == 1


def test_points_are_won_on_the_hill_top_line_every_lap():
    sim = racers("points", 2, "lakeside")
    sim.road = Road("lakeside", 2, True, "Hill top")
    fx = race_out(sim)
    pts = [f for f in fx if f["k"] == "points"]
    assert len(pts) == 8 and sum(sim.rules.pts.values()) == 11 + 22
    assert all(m.d == pytest.approx(L + L - HILL, abs=0.1) for m in sim.movers.values())
    assert {f["text"] for f in fx if f["k"] == "bell"} >= {
        "SPRINT 1 · POINTS",
        "FINAL SPRINT · DOUBLE POINTS",
    }


def test_the_crit_prime_is_on_the_finish_line():
    sim = racers("crit", 6, "lakeside")
    sim.road = Road("lakeside", 6, False, "Hill top")
    while sim.rules.prime_by is None:
        sim.step(DT)
    line = sim.road.line(sim.rules.prime)
    assert line == pytest.approx((sim.rules.prime - 1) * L + HILL, abs=0.1)
    assert max(m.d for m in sim.movers.values()) >= line


def test_way_round_and_finish_survive_a_snapshot():
    sim = RoadSim("lakeside", 2, False, "race", rev=True, finish="Hill top")
    back = RoadSim.from_dict(sim.to_dict())
    assert back.road.key == sim.road.key == ("lakeside", 2, True, "Hill top")


def test_the_host_sets_the_way_round_and_the_finish():
    async def go():
        room, ws = RoadRoom("WAYS"), FakeWS()
        await room.handle("alex", ws, join("Alex"))
        setup = {
            "t": "road",
            "route": "lakeside",
            "laps": 2,
            "game": "race",
            "rev": True,
            "finish": "Hill top",
        }
        await room.handle("alex", ws, setup)
        lobby = ws.sent[-1]
        assert lobby["rev"] is True and lobby["finish"] == "Hill top"
        assert lobby["distance"] == pytest.approx(2 * L - HILL, abs=0.1)
        await room.handle("alex", ws, setup | {"finish": "Nowhere"})
        assert ws.sent[-1]["finish"] == "Flat sprint"  # the main finish, here on the lap line
        assert ws.sent[-1]["distance"] == pytest.approx(2 * L, abs=0.1)
        await room.handle(
            "alex", ws, setup | {"route": "willunga-hill", "game": "ride"}
        )  # no pack: forward, no finishes
        assert ws.sent[-1]["rev"] is False and ws.sent[-1]["finish"] is None
        await room.handle(
            "alex", ws, {**setup, "route": "darren-smith", "laps": 1, "rev": False, "finish": None}
        )
        assert ws.sent[-1]["finish"] == "Race finish"  # the main finish: the school oval before the lap line
        assert ws.sent[-1]["distance"] == pytest.approx(25795.2, abs=0.1)
        await room.handle("alex", ws, setup)
        back = RoadRoom.from_dict(room.to_dict())
        assert (back.rev, back.line) == (True, "Hill top")
        room.start()
        room.task.cancel()
        assert room.sim.road.key == ("lakeside", 2, True, "Hill top")
        await room.finish()
        assert room.summary["rev"] is True and room.summary["finish"] == "Hill top"

    asyncio.run(go())
