"""Road bot tactics: when a bot attacks, goes with a move, chases, or sprints for a line."""

from __future__ import annotations

import math
from typing import TYPE_CHECKING

from . import config as C

if TYPE_CHECKING:
    from .bot_brain import Brain, Field
    from .modes.road import Mover, RoadSim

MOVES = ("attack", "late", "flyer", "climb")  # moves the others decide whether to go with (a surge is not)


def climb_ahead(sim: RoadSim, d: float, metres: float) -> float:
    return sum(sim.road.grade_at(d + s) for s in range(0, int(metres) + 1, 25)) / (int(metres) // 25 + 1)


def follows(b: Brain, sim: RoadSim, m: Mover, o: Mover, key: str, brains: dict[str, Brain]) -> bool:
    """Whether a bot goes with a move by `o`: its character, how fresh it is and how keen the room is."""
    if b.wbal < C.ROAD_BOT_FRESH * b.wp or b.kind == "domestique":
        return False
    if b.kind == "sprinter":
        p = (
            C.ROAD_BOT_SPRINTER_FOLLOW
            if sim.road.distance - m.d < sim.road.lap.distance and o.d - m.d < 25
            else 0.0
        )
    elif b.kind == "allrounder" and b.traits.get("marker"):
        p = C.ROAD_BOT_FOLLOW_MARKER
    elif b.kind == "climber" and (ob := brains.get(o.id)) and ob.move == "climb":
        p = 0.6
    else:
        p = C.ROAD_BOT_TYPES[b.kind]["follow"]
    return sim.rng.random() < min(1.0, p * math.sqrt(b.agg))


def willing(b: Brain, sim: RoadSim, m: Mover, f: Field, g: int, brains: dict[str, Brain]) -> bool:
    """Whether a bot works to close the gap to the group ahead, or waits for someone else to."""
    if b.kind == "domestique":
        s = brains.get(b.traits.get("loyal", ""))
        k = f.rank.get(s.id, -1) if s else -1
        if k >= 0 and f.grp[k] == g:
            return (f.ahead_s[g] or 0) > C.ROAD_BOT_DOM_CHASE_S
    if b.kind == "sprinter":
        left = (sim.road.distance - m.d) / max(3.0, m.v)
        return b.sulk and not f.work[g] and bool(b.seen[2]) and left < C.ROAD_BOT_SPRINTER_CHASE[1]
    return not f.dom[g] and b.since >= 0 and sim.el - b.since > b.traits.get("patience", 15)


def start_move(b: Brain, move: str, el: float, secs: float) -> None:
    b.state, b.move, b.go, b.until, b.moves = "attack", move, el, el + secs, b.moves + 1


def moves(b: Brain, sim: RoadSim, m: Mover, f: Field, g: int) -> None:
    """Starts an attack, surge or late move when its trait and the moment line up."""
    t, el, a = b.traits, sim.el, C.ROAD_BOT_ATTACK
    back = f.order[f.head[g]].d - m.d  # metres off the front of its group
    if b.state not in ("sit", "pull") or back > 2 * C.ROAD_BOT_ATTACK_POS_M:
        return
    left_m = sim.road.distance - m.d
    left_s = left_m / max(3.0, m.v)
    lead = f.ahead_s[g] is None
    if t.get("late") and a["late"][0] < left_s <= t["late_s"] and lead and b.wbal >= a["late"][1] * b.wp:
        t["late"] = False
        return start_move(b, "late", el, 1e9)
    if back > C.ROAD_BOT_ATTACK_POS_M or b.wbal < C.ROAD_BOT_FRESH * b.wp:
        return
    if t.get("flyer") and left_m <= a["flyer"][1] and lead:
        t["flyer"] = False
        return start_move(b, "flyer", el, 1e9)
    if not lead or not all(b.dec.values()):  # someone up the road: a move now would only chase it
        return
    hill = sim.road.grade_at(m.d) >= C.ROAD_BOT_HILL_PCT
    if t.get("attack") and m.d / sim.road.distance >= t["attack_at"] and not b.brk:
        t["attack"] = t.pop("retry", False)
        t["attack_at"] += 0.15
        start_move(b, "attack", el, a["attack"][1])
    elif (
        b.kind == "puncher"
        and not (t.get("late") and left_s < a["late"][3])
        and (el >= b.next_surge or t.get("hill") and hill and not b.hill)
    ):
        b.hill = b.hill or hill
        b.next_surge = el + t["surge_every"]
        start_move(b, "surge", el, sim.rng.uniform(*a["surge"][1:]))
    elif (
        b.kind == "climber"
        and not b.hill
        and climb_ahead(sim, m.d, C.ROAD_BOT_CLIMB[1]) >= C.ROAD_BOT_CLIMB[0]
    ):
        b.hill = True
        if sim.rng.random() < min(1.0, t.get("climb", 0) * b.agg):
            start_move(b, "climb", el, 1e9)


def move_watts(b: Brain, sim: RoadSim, m: Mover) -> float | None:
    """A move's watts, or None once it is over."""
    a, el = C.ROAD_BOT_ATTACK, sim.el
    jump = a["jump"][0] * b.cp if b.move in MOVES and el - b.go < a["jump"][1] else 0.0
    if b.move in ("late", "flyer"):
        return max(
            jump, a["late"][2] * b.cp, b.cp + b.wbal / max(10.0, (sim.road.distance - m.d) / max(3.0, m.v))
        )
    if b.move == "climb":
        return max(jump, a["climb"] * b.cp) if climb_ahead(sim, m.d, 100) >= 2 else None
    if el >= b.until:
        b.brk = b.brk or b.move == "attack"
        return None
    return max(jump, (a["attack"][0] if b.move == "attack" else a["surge"][0]) * b.cp)


def sprinting(b: Brain, sim: RoadSim, m: Mover) -> bool:
    line = sim.rules.line(sim, m)
    final = line >= sim.road.distance - 1
    t = b.traits
    hunt = t.get("greedy") and sim.game == "points" or t.get("prime") and sim.game == "crit"
    want = final or b.wbal > 0.6 * b.wp and hunt
    return bool(want) and line - m.d <= t.get("sprint_m", 0)
