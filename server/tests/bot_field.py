"""Headless road races with bots: one field on a bare RoadSim, plus the stats the outcome test checks."""

from __future__ import annotations

from collections import Counter

from zombie_bus_server import config as C
from zombie_bus_server import road_bots
from zombie_bus_server.bot_brain import Brain, drive
from zombie_bus_server.modes.road import RoadSim
from zombie_bus_server.road_room import RoadRoom

DT = 1 / C.ROAD_TICK_HZ
HUMAN_WKG, HUMAN_KG = 2.4, 72
FINALE_M = 800  # the lead group is counted this far out, before the sprint strings it out


def field(route: str, laps: int, game: str, grade: str, bots: int, seed: int, agg: str = "balanced"):
    """A grid of bots and one steady 'human' who sits in and never works or attacks."""
    room = RoadRoom(f"S{seed}")
    room.grade, room.agg = grade, agg
    road_bots.set_bots(room, bots)
    brains = road_bots.brains(room)
    sim = RoadSim(route, laps, False, game, seed=seed)
    for rid, b in brains.items():
        sim.add(rid, room.kg_of(rid), round(b.cp), bot=True)
    cp = HUMAN_WKG * HUMAN_KG
    brains["h"] = Brain("h", "allrounder", cp, 180 * HUMAN_KG, 12 * HUMAN_KG, traits={"patience": 1e9})
    sim.add("h", HUMAN_KG, round(cp))
    sim.grid(["h"])
    return sim, brains


def lead_group(sim: RoadSim) -> list[str]:
    live = sorted((m for m in sim.movers.values() if m.fin is None), key=lambda m: -m.d)
    out = live[:1]
    for a, b in zip(live, live[1:], strict=False):
        if a.d - b.d > C.ROAD_BOT_GROUP_GAP_M:
            break
        out.append(b)
    return [m.id for m in out]


def group_of(sim: RoadSim) -> dict[str, int]:
    live = sorted((m for m in sim.movers.values() if m.fin is None), key=lambda m: -m.d)
    g, out = 0, {}
    for k, m in enumerate(live):
        g += k > 0 and live[k - 1].d - m.d > C.ROAD_BOT_GROUP_GAP_M
        out[m.id] = g
    return out


def stats(rows: list[dict]) -> dict:
    """One line of the table: shares of races, as percentages."""
    n = len(rows)
    big = [r for r in rows if r["bunch"] >= 5]
    chase = sum((r["chase_s"] for r in rows), Counter())
    return {
        "n": n,
        "kmh": round(sum(r["kmh"] for r in rows) / n, 1),
        "sprint_win_big": round(100 * sum(r["win"] == "sprinter" for r in big) / max(1, len(big))),
        "big": len(big),
        "break": round(100 * sum(r["break"] for r in rows) / n),
        "stick": round(100 * sum(r["stick"] for r in rows) / n),
        "late": sum(bool(r["late"]) for r in rows),
        "late_won": sum(r["late_won"] for r in rows),
        "sprinter_chase": round(100 * chase["sprinter"] / max(1, sum(chase.values()))),
        "human_in": round(100 * sum(r["human"] for r in rows) / n),
        "wins": dict(Counter(r["win"] for r in rows)),
    }


def race(route: str, laps: int, game: str, grade: str, bots: int, seed: int, agg: str = "balanced") -> dict:
    """Runs one race to the line and returns what happened."""
    sim, brains = field(route, laps, game, grade, bots, seed, agg)
    out = {"break": False, "late": [], "with": set(), "chase_s": Counter(), "bunch": None, "human": None}
    while sim.first_fin is None and sim.el < 4 * 3600:
        drive(sim, brains, DT)
        sim.step(DT)
        lead = max(sim.movers.values(), key=lambda m: m.d)
        group = lead_group(sim)
        if out["bunch"] is None and lead.d >= sim.road.distance - FINALE_M:
            gof = group_of(sim)
            main = Counter(gof.values()).most_common(1)[0][0]
            out["bunch"], out["front"] = len(group), group
            out["human"] = gof.get("h") in (0, main)  # with the leaders, or in the main bunch
        if sim.el > 60 and len(group) <= 3 and len(group) < len(sim.movers) - 1:
            rest = [m.d for m in sim.movers.values() if m.id not in group]
            out["break"] |= (sim.movers[group[-1]].d - max(rest)) / max(lead.v, 1) >= 5
        gof = group_of(sim)
        sizes = Counter(gof.values())
        for b in brains.values():
            if b.state == "pull" and b.chasing and sizes[gof.get(b.id, -1)] >= 3:
                out["chase_s"][b.kind] += DT
            if b.state == "attack" and b.move == "late" and b.id not in out["late"]:
                out["late"].append(b.id)
            if b.state == "bridge" and b.move.split(":")[0] in out["late"]:
                out["with"].add(b.id)  # went with a late attack
    win = sim.movers[min((m for m in sim.movers.values() if m.fin), key=lambda m: m.fin).id]
    out["win"] = brains[win.id].kind if win.id != "h" else "human"
    move = set(out["late"]) | out["with"]
    rest = [m for m in sim.movers.values() if m.id not in move]
    clear = min(((sim.road.distance - m.d) / max(m.v, 1) for m in rest), default=99) >= 1
    out["late_won"] = win.id in move and clear  # the late move stayed clear of the bunch to the line
    out["stick"] = out["bunch"] <= 4 and win.id in out["front"]
    out["kmh"] = sim.road.distance / win.fin * 3.6
    return out
