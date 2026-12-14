"""Road bots: a field drawn per race from the host's grade and aggressiveness, each with a brain."""

from __future__ import annotations

import random
import statistics
from typing import TYPE_CHECKING

from . import config as C
from .bot_brain import Brain
from .session import Rider

if TYPE_CHECKING:
    from .road_room import RoadRoom


def set_bots(room: RoadRoom, n: int) -> None:
    """Sets the bot count so humans + bots never exceed the places on the road."""
    want = max(0, min(n, C.ROAD_MAX_RIDERS - len(room.humans()), len(C.ROAD_BOT_NAMES)))
    for k in range(len(C.ROAD_BOT_NAMES)):
        rid = f"bot-{k + 1}"
        if k >= want:
            room.riders.pop(rid, None)
        elif rid not in room.riders:
            room.riders[rid] = Rider(rid, "", 0, "hard", connected=True, bot=True)
    draw(room)


def suggest(room: RoadRoom) -> str:
    """The grade that fits the room: the humans' median FTP W/kg against the grade cut-offs."""
    wkgs = [r.ftp / kg for r in room.humans() if r.ftp and (kg := room.weight_of(r.id))]
    if not wkgs:
        return C.ROAD_BOT_DEFAULT_GRADE
    wkg = statistics.median(wkgs)
    return next((g for cut, g in C.ROAD_BOT_GRADE_CUTS if wkg >= cut), "E")


def grade(room: RoadRoom) -> str:
    return room.grade or suggest(room)


def draw(room: RoadRoom) -> None:
    """Each bot's name, nickname, archetype, weight and FTP for this race (the same for a room and race)."""
    names = random.Random(f"{room.code}:{room.races}:names").sample(C.ROAD_BOT_NAMES, len(C.ROAD_BOT_NAMES))
    _, ftp, _, _ = C.ROAD_BOT_GRADES[grade(room)]
    room.roster = {}
    for r in room.riders.values():
        if not r.bot or not r.id.removeprefix("bot-").isdigit():
            continue
        slot = int(r.id.removeprefix("bot-")) - 1
        kind = C.ROAD_BOT_MIX[slot % len(C.ROAD_BOT_MIX)]
        rng = random.Random(f"{room.code}:{room.races}:{r.id}")
        t = C.ROAD_BOT_TYPES[kind]
        kg = round(rng.uniform(*t["kg"]), 1)
        form = rng.uniform(*C.ROAD_BOT_FORM)
        r.name = names[slot]
        used = {x["nick"] for x in room.roster.values()}
        r.ftp = round(ftp * t["ftp"] * kg * form)
        room.roster[r.id] = {
            "kind": kind,
            "kg": kg,
            "nick": rng.choice([n for n in t["nicks"] if n not in used] or t["nicks"]),
            "line": rng.choice(t["lines"]),
        }


def traits(kind: str, rng: random.Random, agg: float) -> dict:
    """Once-per-race traits: the same on a replay of the same room and race."""
    tr, t = C.ROAD_BOT_TRAITS, C.ROAD_BOT_TYPES[kind]
    yes = lambda key, scale=1.0: rng.random() < min(1.0, tr[key] * scale)  # noqa: E731
    sprint = rng.uniform(*t["sprint"])
    out = {
        "turn": rng.uniform(*t["turn"]),
        "patience": rng.uniform(*tr["patience"]),
        "cad": rng.uniform(-5, 5),
        "sprint_m": sprint + (C.ROAD_BOT_EARLY_M if kind == "sprinter" and yes("early") else 0),
    }
    if kind == "sprinter":
        out["greedy"] = yes("greedy")
    if kind in ("puncher", "rouleur"):
        out["prime"] = yes("prime")
    if kind == "puncher":
        out |= {"surge_every": rng.uniform(*tr["surge_every"]) / agg, "hill": yes("hill", agg)}
        out |= {"late": yes("late", agg), "late_s": rng.uniform(*tr["late_s"])}
    if kind == "allrounder":
        out["marker"] = yes("marker")
    if kind in ("rouleur", "allrounder"):
        p = tr["attack"] if kind == "rouleur" else C.ROAD_BOT_MOVER_P
        out |= {"attack": rng.random() < min(1.0, p * agg), "attack_at": rng.uniform(*tr["attack_at"])}
        out["retry"] = yes("retry", agg)
    if kind == "rouleur":
        out["flyer"] = rng.random() < min(1.0, C.ROAD_BOT_ATTACK["flyer"][0] * agg)
    if kind == "climber":
        out["climb"] = tr["climb"]
    return out


def brains(room: RoadRoom) -> dict[str, Brain]:
    """A fresh brain per bot for the race about to start."""
    _, _, p5, wp = C.ROAD_BOT_GRADES[grade(room)]
    agg = C.ROAD_BOT_AGG[room.agg]
    out = {}
    for rid, x in room.roster.items():
        t, kg = C.ROAD_BOT_TYPES[x["kind"]], x["kg"]
        rng = random.Random(f"{room.code}:{rid}:{room.races}")
        cp = room.riders[rid].ftp
        tr = traits(x["kind"], rng, agg)
        order = C.ROAD_BOT_ORDER[grade(room)]
        tr["kick"] = rng.uniform((1 + order) / 2, (3 - order) / 2)
        if x["kind"] in C.ROAD_BOT_PLACE and rng.random() < order:
            tr["place"] = C.ROAD_BOT_PLACE[x["kind"]]
        out[rid] = Brain(rid, x["kind"], cp, wp * t["wp"] * kg, p5 * t["p5"] * kg, agg, tr)
        out[rid].next_surge = tr.get("surge_every", 0.0)
    sprinters = [rid for rid, b in out.items() if b.kind == "sprinter"]
    for k, b in enumerate(b for b in out.values() if b.kind == "domestique"):
        b.traits["loyal"] = sprinters[k % len(sprinters)] if sprinters else ""
    return out
