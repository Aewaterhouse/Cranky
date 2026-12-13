"""Road bot brains: how tired each bot is (Skiba W'bal), what the bunch around it is doing, and its watts.

`drive` reads a bare `RoadSim` and the brains and sets each bot's power, so tests need no room.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import TYPE_CHECKING

from . import config as C
from .road_physics import resistance, total_mass

if TYPE_CHECKING:
    from .modes.road import Mover, RoadSim

MOVES = ("attack", "late", "flyer", "climb")  # moves the others decide whether to go with (a surge is not)


@dataclass
class Brain:
    """One bot for one race: its engine, once-per-race traits and what it is doing now."""

    id: str
    kind: str
    cp: float
    wp: float  # W', J
    p5: float  # 5 s peak, W
    agg: float = 1.0
    traits: dict = field(default_factory=dict)
    state: str = "sit"  # sit, pull, swing, attack, bridge, sprint, dropped
    wbal: float = -1.0
    until: float = 0.0  # when the turn, swing or move ends
    go: float = 0.0  # when the move started
    move: str = ""  # the move under way (attack) or the move's key (bridge)
    moves: int = 0  # moves made, part of each move's key
    brk: bool = False  # committed to a break
    chasing: bool = False  # this turn is to close a gap
    wheel: str = ""
    wgap: float = 0.0  # metres to the wheel last tick
    lost_s: float = 0.0  # seconds empty and losing the wheel
    dec: dict = field(default_factory=dict)  # move key -> went with it
    since: float = -1.0  # when its group first had someone up the road (-1: nobody)
    sulk: bool = False  # a sprinter's once-per-chase answer to "will you close it?"
    seen: list = field(default_factory=lambda: [0.0, 0.0, 0.0])  # gap ahead (s), when sampled, growing
    sprint_t: float = 0.0
    next_surge: float = 0.0
    hill: bool = False  # on a climb it has already reacted to

    def __post_init__(self) -> None:
        self.wbal = self.wp if self.wbal < 0 else self.wbal


@dataclass
class Field:
    """The road this tick, shared by every bot: riders front first, cut into groups."""

    order: list[Mover]
    rank: dict[str, int]
    grp: list[int]  # group number per rank
    head: list[int]  # rank of each group's first rider
    ahead_s: list[float | None]  # seconds to the group ahead (None: the lead group)
    behind_s: list[float | None]
    work: list[int]  # bots pulling to close a gap, per group
    dom: list[bool]  # a domestique among them
    keys: dict[str, str]  # rider id -> the move they are part of


def spend(b: Brain, p: float, dt: float) -> None:
    """Skiba's differential W'bal: spend above CP, recover below it, slower as the tank fills."""
    if p > b.cp:
        b.wbal = max(0.0, b.wbal - (p - b.cp) * dt)
    else:
        b.wbal = min(b.wp, b.wbal + (b.cp - p) * dt * (b.wp - b.wbal) / b.wp)


def cap(b: Brain) -> float:
    """The most it can push now: CP with an empty tank."""
    return min(b.p5, b.cp + b.wbal / C.ROAD_BOT_WBAL_CAP_S)


def sense(sim: RoadSim, brains: dict[str, Brain]) -> Field:
    """Groups, gaps and who is working: one sort and one pass."""
    live = sorted(
        (m for m in sim.movers.values() if m.fin is None and sim.el > m.start_el), key=lambda m: -m.d
    )
    grp, head = [], []
    for k, m in enumerate(live):
        if not k or live[k - 1].d - m.d > C.ROAD_BOT_GROUP_GAP_M:
            head.append(k)
        grp.append(len(head) - 1)
    ends = head[1:] + [len(live)]
    gap = [(live[e - 1].d - live[e].d) / max(3.0, live[e].v) if e < len(live) else None for e in ends]
    work, dom, keys = [0] * len(head), [False] * len(head), {}
    for k, m in enumerate(live):
        b = brains.get(m.id)
        if b and b.state == "pull" and b.chasing:
            work[grp[k]] += 1
            dom[grp[k]] |= b.kind == "domestique"
        if b and b.state == "attack" and b.move in MOVES:
            keys[m.id] = f"{m.id}:{b.moves}"
        elif b and b.state == "bridge":
            keys[m.id] = b.move
        elif not b and m.p > C.ROAD_BOT_HUMAN_ATTACK_X * m.ftp:
            keys[m.id] = f"{m.id}:h"
    return Field(
        live, {m.id: k for k, m in enumerate(live)}, grp, head, [None] + gap[:-1], gap, work, dom, keys
    )


def match(sim: RoadSim, m: Mover, w: Mover, extra: float = 0.0) -> float:
    """Watts to sit `ROAD_BOT_WHEEL_M` behind `w`: its speed, plus closing the gap over a few seconds."""
    gap = w.d - m.d
    vt = max(0.0, w.v * w.band + max(-0.7, min(C.ROAD_BOT_CLOSE_MS, (gap - C.ROAD_BOT_WHEEL_M) / 3)) + extra)
    mass = total_mass(m.kg)
    f = resistance(vt, sim.road.grade_at(m.d), mass, 0, m.draft)
    return (f * vt + mass * (vt - m.v) / C.ROAD_BOT_TAU_S * max(m.v, 1.0)) / C.ROAD_DRIVETRAIN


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


def skip(b: Brain, o: Mover, f: Field, brains: dict[str, Brain]) -> bool:
    """Riders a bot does not follow: stopped, swinging off a turn, or on a move it let go."""
    ob = brains.get(o.id)
    stopped = o.p <= 0 and o.v < C.ROAD_STOPPED_MS
    return (
        stopped or (ob is not None and ob.state == "swing") or b.dec.get(f.keys.get(o.id, ""), True) is False
    )


def wheel(b: Brain, m: Mover, f: Field, i: int, brains: dict[str, Brain]) -> Mover | None:
    """The rider to follow: the nearest ahead it has not let go within a group gap, else the one it had.

    A wheel letting a gap open to the rider ahead of it is passed: the bot follows that rider instead.
    """
    for j in range(i - 1, -1, -1):
        o = f.order[j]
        if o.d - m.d > C.ROAD_BOT_HOLD_M:
            break
        if skip(b, o, f, brains) or (o.d - m.d > C.ROAD_BOT_GROUP_GAP_M and o.id != b.wheel):
            continue
        for k in range(j - 1, -1, -1):
            n = f.order[k]
            if n.d - m.d > C.ROAD_BOT_GROUP_GAP_M or n.d - o.d <= C.ROAD_BOT_PASS_M or skip(b, n, f, brains):
                break
            o = n
        return o
    return None


def sprinting(b: Brain, sim: RoadSim, m: Mover) -> bool:
    line = sim.rules.line(sim, m)
    final = line >= sim.road.distance - 1
    t = b.traits
    hunt = t.get("greedy") and sim.game == "points" or t.get("prime") and sim.game == "crit"
    want = final or b.wbal > 0.6 * b.wp and hunt
    return bool(want) and line - m.d <= t.get("sprint_m", 0)


def think(b: Brain, sim: RoadSim, m: Mover, f: Field, brains: dict[str, Brain], dt: float) -> float:
    """This tick's watts for one bot."""
    el, i = sim.el, f.rank[m.id]
    g, t = f.grp[i], C.ROAD_BOT_TYPES[b.kind]
    if sprinting(b, sim, m):
        b.state, b.sprint_t = "sprint", b.sprint_t + dt
        return min(b.p5 * (0.7 + 0.3 * math.exp(-b.sprint_t / C.ROAD_BOT_SPRINT_FADE_S)), cap(b))
    if b.state == "sprint":
        b.state, b.sprint_t = "sit", 0.0
    b.dec = {k: v for k, v in b.dec.items() if k in f.keys.values()}
    if b.state == "bridge" and b.move not in f.keys.values():
        b.state = "sit"
    if b.brk and (f.behind_s[g] or 99) < C.ROAD_BOT_SIT_UP_S:
        b.brk = False
    b.hill = b.hill and sim.road.grade_at(m.d) >= 2
    if b.state == "attack":
        p = move_watts(b, sim, m)
        if p is not None:
            return min(p, cap(b))
        b.state = "sit"
    if b.state in ("sit", "pull", "swing"):
        for j in range(i - 1, -1, -1):
            o = f.order[j]
            if o.d - m.d > C.ROAD_BOT_REACT_M:
                break
            key = f.keys.get(o.id)
            if key and key not in b.dec:
                b.dec[key] = follows(b, sim, m, o, key, brains)
                if b.dec[key]:
                    b.state, b.move = "bridge", key
                    break
    moves(b, sim, m, f, g)
    if b.state == "attack":
        return min(move_watts(b, sim, m) or b.cp, cap(b))
    w = sim.movers.get(b.move.split(":")[0]) if b.state == "bridge" else None
    w = w if w and w.fin is None and w.d > m.d else wheel(b, m, f, i, brains)
    b.wheel = w.id if w else ""
    behind = i + 1 < len(f.order) and m.d - f.order[i + 1].d <= C.ROAD_BOT_GROUP_GAP_M
    # Someone up the road (a group ahead, or a move it let go): since when, and is the gap growing?
    ahead = f.ahead_s[g]
    if ahead is None and w is None:
        up = next(
            (f.order[j] for j in range(i - 1, -1, -1) if brains.get(f.order[j].id, b).state != "swing"), None
        )
        ahead = (up.d - m.d) / max(3.0, m.v) if up else None
    if ahead is None:
        b.since = -1.0
    elif b.since < 0:
        b.since, b.sulk = el, sim.rng.random() < C.ROAD_BOT_SPRINTER_CHASE[0]
    if ahead is not None and el - b.seen[1] >= 5:
        b.seen = [ahead, el, float(ahead > b.seen[0] + 0.5)]
    if b.state == "dropped":
        if b.wbal >= C.ROAD_BOT_REJOIN * b.wp:
            b.state = "sit"
        elif not w or w.d - m.d > C.ROAD_BOT_GROUP_GAP_M:
            return C.ROAD_BOT_DROPPED_X * b.cp
    if b.state == "swing":
        if el < b.until or (w is None and behind):
            return C.ROAD_BOT_SWING[0] * b.cp
        b.state = "sit"
    if w is not None:
        gap = w.d - m.d
        drop, far, secs = C.ROAD_BOT_DROP
        b.lost_s = b.lost_s + dt if b.wbal < drop * b.wp and gap > far and gap > b.wgap else 0.0
        b.wgap = gap
        if b.lost_s >= secs:
            b.state, b.wheel, b.lost_s = "dropped", "", 0.0
            return C.ROAD_BOT_DROPPED_X * b.cp
        if b.state == "pull":
            b.state = "sit"
        wb = brains.get(w.id)
        busy = (
            wb is not None and wb.state == "pull" and wb.chasing
        )  # already behind a rider doing the chasing
        up = ahead is not None and b.state == "sit" and not busy and willing(b, sim, m, f, g, brains)
        return max(0.0, min(match(sim, m, w, C.ROAD_BOT_MOVE_UP_MS if up else 0.0), cap(b)))
    # The front of its group: a turn, then swing off. With someone up the road, chase or soft-pedal.
    share = getattr(sim.rules, "share", None) if sim.game == "handicap" else None
    if b.state != "pull":
        b.chasing = ahead is not None and (share is not None or willing(b, sim, m, f, g, brains))
        soft = ahead is not None and not b.chasing
        b.state, b.until = "pull", el + (C.ROAD_BOT_SOFT[1] if soft else b.traits.get("turn", 15))
    elif el >= b.until and behind:
        b.state, b.until = "swing", el + C.ROAD_BOT_SWING[1]
        return C.ROAD_BOT_SWING[0] * b.cp
    if share is not None:
        x = share
    elif ahead is None:
        x = C.ROAD_BOT_BREAK_X if b.brk else t["pull"]
    else:
        x = C.ROAD_BOT_CHASE_X if b.chasing else C.ROAD_BOT_SOFT[0] if behind else t["pull"]
    return min(x * b.cp, cap(b))


def drive(sim: RoadSim, brains: dict[str, Brain], dt: float) -> None:
    """Sets every bot's power, cadence and a faked heart rate for this tick, and spends its W'bal."""
    if sim.el <= 0:
        return
    f = sense(sim, brains)
    a, b_, c = C.ROAD_BOT_HR
    for m in f.order:
        b = brains.get(m.id)
        if not b:
            continue
        p = think(b, sim, m, f, brains, dt)
        spend(b, p, dt)
        m.p = p
        m.cad = 0.0 if p < 5 else C.ROAD_BOT_CAD + b.traits.get("cad", 0) + (12 if b.state == "sprint" else 0)
        m.hr = round(C.BOT_HR_MAX * min(1.0, a + b_ * p / b.cp + c * (1 - b.wbal / b.wp)))
