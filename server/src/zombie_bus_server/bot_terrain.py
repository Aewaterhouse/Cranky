"""Road bots and the terrain: where the climbs are, pushing them on W'bal, easing downhill, and the moments
real racers attack (a crest, the end of a descent or corner, the bunch easing after a catch)."""

from __future__ import annotations

import math
from bisect import bisect_right
from functools import cache
from typing import TYPE_CHECKING

from . import config as C
from .road_physics import resistance, total_mass
from .road_route import Road, load_lap

if TYPE_CHECKING:
    from .bot_brain import Brain
    from .modes.road import Mover, RoadSim


@cache
def climbs(lap_id: str, rev: bool = False) -> tuple[list[float], list[float], list[float]]:
    """The lap's climbs as (starts, crests) in lap metres (long, steep stretches with short dips bridged), and
    the height at each point."""
    lap = load_lap(lap_id, rev)
    lo, dip, gain, need = C.ROAD_BOT_HILL_MIN
    starts, crests, a, up, flat, h = [], [], None, 0.0, 0, [0.0]
    for i, g in enumerate(lap.grade + (0.0,) * (dip + 1)):
        h.append(h[-1] + g * lap.space / 100)
        if g >= lo:
            a, flat = i if a is None else a, 0
            up += g * lap.space / 100
        elif a is not None:
            flat += 1
            if flat > dip:
                if up >= gain and (i - flat - a) * lap.space >= need:
                    starts.append(a * lap.space)
                    crests.append((i - flat + 1) * lap.space)
                a, up, flat = None, 0.0, 0
    return starts, crests, h


def climb_at(road: Road, d: float) -> tuple[float, float, float] | None:
    """The climb under `d` as (start, crest) in ride metres and its mean gradient (%) from `d` on, or None."""
    lap, space = road.lap.distance, road.lap.space
    base = min(d // lap, road.laps - 1) * lap
    starts, crests, h = climbs(road.lap.id, road.lap.rev)
    x = d - base
    k = bisect_right(starts, x) - 1
    if k < 0 or x >= crests[k]:
        return None
    rise = h[round(crests[k] / space)] - h[max(0, round(x / space))]
    return base + starts[k], base + crests[k], 100 * rise / max(space, crests[k] - x)


@cache
def kick_m(lap_id: str, rev: bool, at: float) -> float:
    """Metres from the line where the sprint opens: the exit of the last sharp bend before a finish `at` lap
    metres (as Nundah's last corner opens the straight to the bridge), kept within the kick range."""
    lap = load_lap(lap_id, rev)
    deg, win, far = C.ROAD_BOT_FINALE["bend"]
    n, k0 = round(win / lap.space), round(at / lap.space)
    turn = lambda k: abs(sum(lap.curv[max(0, k - n) : k + 1])) * lap.space * 180 / math.pi  # noqa: E731
    k = next((k for k in range(k0, round((at - far) / lap.space), -1) if turn(k) >= deg), None)
    lo, hi = C.ROAD_BOT_FINALE["kick"]
    return min(hi, max(lo, far if k is None else at - k * lap.space))


def wind_up(road: Road, d: float) -> float:
    """The share of CP the front rides to at `d` in the finale (0 before it): building through the last lap,
    hard from before the final bend, then the kick, where the sprints open."""
    lo, hi, short, long = C.ROAD_BOT_FINALE["build"]
    hard_x, hard_m = C.ROAD_BOT_FINALE["hard"]
    left = road.distance - d - kick_m(road.lap.id, road.lap.rev, road.at) - hard_m
    build = min(long, max(short, road.lap.distance))
    return hard_x if left <= 0 else lo + (hi - lo) * (1 - left / build) if left < build else 0.0


def pace(b: Brain, sim: RoadSim, m: Mover, p: float, up: bool = True, down: bool = True) -> float:
    """A self-paced rider's flat watts `p` on this bit of road: a climb is pushed with the W'bal it can spend
    by the crest, a descent is eased or coasted (not in a chase: descents are where gaps close)."""
    g = sim.road.grade_at(m.d)
    coast, fast, ease = C.ROAD_BOT_COAST
    if down and (g <= coast or g < 0 and m.v >= fast):
        return 0.0
    if down and g < -1:
        return p * ease
    c = climb_at(sim.road, m.d) if up else None
    if c is None:
        return p
    # One speed to the crest (as a gear holds it): what CP and a share of W'bal pay for on the mean gradient
    # left. Steep ramps then cost far more than the easier bits, and a long climb stays near CP.
    # Early in a race the bunch climbs at tempo and saves its W'; it spends more as the race goes on.
    *late, by = C.ROAD_BOT_PUSH["circuit" if sim.road.lap.distance < C.ROAD_BOT_CIRCUIT_M else "road"]
    k = min(1.0, m.d / (by * sim.road.distance)) ** 2
    base, spend, ramp = (a + k * (b - a) for a, b in zip(C.ROAD_BOT_PUSH_EARLY, late, strict=True))
    least = C.ROAD_BOT_PUSH_LEAST_S
    mass, left = total_mass(m.kg), c[1] - m.d
    need = lambda v: resistance(v, c[2], mass) * v / C.ROAD_DRIVETRAIN  # noqa: E731
    budget = lambda v: base * b.cp + spend * b.wbal / max(least, left / v)  # noqa: E731
    lo, hi = C.ROAD_BOT_GEAR_MS, 15.0  # the lowest gear sets the slowest it goes while the legs last
    for _ in range(8):
        v = (lo + hi) / 2
        lo, hi = (v, hi) if need(v) < budget(v) else (lo, v)
    # A steep ramp costs more than the climb's mean, up to a point: then it shifts down and slows.
    return max(min(p, base * b.cp), min(resistance(lo, g, mass) * lo / C.ROAD_DRIVETRAIN, ramp * budget(lo)))


def moment(b: Brain, sim: RoadSim, m: Mover) -> str:
    """The kind of moment racers attack at, or '' for none."""
    road, d = sim.road, m.d
    c = climb_at(road, d)
    if c:
        return "crest" if c[1] - d <= C.ROAD_BOT_CREST_M else "climb"
    bend = abs(road.curv_at(d - 25)) >= C.ROAD_BOT_CORNER > abs(road.curv_at(d))
    if road.grade_at(d) > -1 and (road.grade_at(d - 60) <= -2 or bend):
        return "exit"
    return "ease" if 0 <= sim.el - b.caught <= C.ROAD_BOT_EASE_S else ""
