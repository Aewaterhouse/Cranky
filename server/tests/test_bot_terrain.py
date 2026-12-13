"""Road bots on hills: climbs, pushing them, coasting down, attack moments and chasing a person."""

import pytest

from zombie_bus_server import config as C
from zombie_bus_server.bot_brain import Brain, cap, sense, spend
from zombie_bus_server.bot_moves import willing
from zombie_bus_server.bot_terrain import climb_at, climbs, moment, pace
from zombie_bus_server.modes.road import RoadSim
from zombie_bus_server.road_physics import resistance, step_speed, total_mass

DT = 1 / C.ROAD_TICK_HZ


def club(**kw) -> Brain:
    return Brain("b", "allrounder", 210.0, 180 * 70, 13.7 * 70, **kw)  # C grade, 70 kg


def at(route: str, d: float, v: float, laps: int = 1) -> tuple[RoadSim, object]:
    sim = RoadSim(route, laps, game="race")
    m = sim.add("b", 70, 210)
    m.d, m.v, sim.el = d, v, 60.0
    return sim, m


def test_climbs_are_the_real_hills_and_a_flat_crit_has_none():
    starts, crests, _ = climbs("howick-street-crit")
    assert len(starts) >= 1 and 100 <= starts[0] <= 200 and 650 <= crests[0] <= 800  # Lord Street
    assert climbs("nundah-crit")[0] == []
    sim, _ = at("howick-street-crit", 0, 5, laps=3)
    lap = sim.road.lap.distance
    assert climb_at(sim.road, lap + 400)[:2] == (lap + starts[0], lap + crests[0])
    assert climb_at(sim.road, lap + 1000) is None


def test_a_steep_ramp_is_pushed_hard_but_a_long_climb_stays_near_cp():
    sim, m = at("howick-street-crit", 650, 3.0)  # a 20%+ ramp near the top of Lord Street
    p = pace(club(), sim, m, 0.8 * 210)
    low = C.ROAD_BOT_GEAR_MS
    assert p >= resistance(low, sim.road.grade_at(650), total_mass(70)) * low / C.ROAD_DRIVETRAIN > 400
    assert pace(club(wbal=0.0), sim, m, 0.8 * 210) > 210  # bottom gear: it tries, the cap decides
    sim, m = at("mount-coot-tha-back", 0, 3.0)  # alone up a 2.3 km climb: paced to the top, not blown
    b, ps = club(), []
    while m.d < 2300:
        ps.append(min(pace(b, sim, m, 0.8 * 210), cap(b)))
        spend(b, ps[-1], DT)
        m.v = step_speed(m.v, ps[-1], sim.road.grade_at(m.d), total_mass(70), DT)
        m.d += m.v * DT
    assert 1.0 * 210 <= sum(ps) / len(ps) <= 1.15 * 210 and b.wbal < 0.5 * b.wp


def test_descents_are_coasted_unless_chasing():
    sim, m = at("howick-street-crit", 950, 12.0)
    assert sim.road.grade_at(950) < C.ROAD_BOT_COAST[0]
    assert pace(club(), sim, m, 168) == 0.0 and pace(club(), sim, m, 168, down=False) == 168


def test_attack_moments_are_crests_and_the_ends_of_descents():
    sim, m = at("howick-street-crit", 700, 3.0)
    assert moment(club(), sim, m) == "crest"
    sim, m = at("howick-street-crit", 300, 6.0)
    assert moment(club(), sim, m) == "climb"
    b = club(caught=55.0)
    sim, m = at("nundah-crit", 600, 12.0)
    assert moment(b, sim, m) in ("ease", "exit")


@pytest.mark.parametrize("human", [True, False])
def test_the_bunch_runs_out_of_patience_sooner_for_a_person_up_the_road(human):
    sim = RoadSim("nundah-crit", 3, game="race")
    sim.add("away", 70, 250).d = 300
    brains = {}
    for k in range(4):
        sim.add(f"b{k}", 70, 210).d = 200 - 2 * k
        brains[f"b{k}"] = club(traits={"patience": 40})
    if not human:
        brains["away"] = club()
    sim.el = 100.0
    f = sense(sim, brains)
    b = brains["b0"]
    b.since = sim.el - 40 * C.ROAD_BOT_HUMAN_CHASE[0] - 1
    assert willing(b, sim, sim.movers["b0"], f, 1, brains) is human
