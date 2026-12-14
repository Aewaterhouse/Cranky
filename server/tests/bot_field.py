"""Headless road races with bots: one field on a bare RoadSim, plus the stats the outcome test checks."""

from __future__ import annotations

from collections import Counter

from zombie_bus_server import config as C
from zombie_bus_server import road_bots
from zombie_bus_server.bot_brain import Brain, drive, spend
from zombie_bus_server.modes.road import RoadSim
from zombie_bus_server.road_room import RoadRoom

DT = 1 / C.ROAD_TICK_HZ
HUMAN_WKG, HUMAN_KG = 2.4, 72
FINALE_M = 800  # the lead group is counted this far out, before the sprint strings it out


def field(
    route: str,
    laps: int,
    game: str,
    grade: str,
    bots: int,
    seed: int,
    agg: str = "balanced",
    wkg: float = HUMAN_WKG,
):
    """A grid of bots and one steady 'human' who sits in and never works or attacks."""
    room = RoadRoom(f"S{seed}")
    room.grade, room.agg = grade, agg
    road_bots.set_bots(room, bots)
    brains = road_bots.brains(room)
    sim = RoadSim(route, laps, False, game, C.DRAFT_RACE_DEFAULT, seed=seed)
    for rid, b in brains.items():
        sim.add(rid, room.kg_of(rid), round(b.cp), bot=True)
    cp = wkg * HUMAN_KG
    sit = {"sit": True, "patience": 1e9}
    brains["h"] = Brain("h", "allrounder", cp, 180 * HUMAN_KG, 12 * HUMAN_KG, traits=sit)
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


TERRAIN = ("climb", "flat", "desc", "other")


def terrain(g: float) -> str:
    return "climb" if g > 4 else "desc" if g < -3 else "flat" if abs(g) < 2 else "other"


def where(sim: RoadSim, d: float) -> str:
    """Where a move started: on a climb (near its crest or not), off a descent, or on the flat."""
    g = sim.road.grade_at
    if g(d) >= 2:
        return "crest" if min(g(d + s) for s in (50, 100, 150)) < 2 else "climb"
    return "off-descent" if min(g(d - s) for s in (50, 100, 150)) < -2 else "flat"


def terrain_stats(rows: list[dict]) -> dict:
    """Main bunch watts on climbs >4%, flats and descents <-3%, % coasting downhill, where moves start."""
    t = {k: [sum(r["terr"][k][i] for r in rows) for i in range(3)] for k in TERRAIN}
    out = {f"w_{k}": round(t[k][0] / max(1, t[k][1])) for k in ("climb", "flat", "desc")}
    out["coast_desc"] = round(100 * t["desc"][2] / max(1, t["desc"][1]))
    return out | {"at": dict(sum((r["at"] for r in rows), Counter()))}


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
    out |= {"terr": {k: [0.0, 0, 0] for k in TERRAIN}, "at": Counter()}
    made = {b.id: 0 for b in brains.values()}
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
        main = sizes.most_common(1)[0][0]
        for b in brains.values():
            m = sim.movers[b.id]
            if b.moves > made[b.id]:
                made[b.id] = b.moves
                out["at"][where(sim, m.d)] += 1
            if b.id != "h" and gof.get(b.id) == main and sim.el > 30:
                t = out["terr"][terrain(sim.road.grade_at(m.d))]
                t[0], t[1], t[2] = t[0] + m.p, t[1] + 1, t[2] + (m.p < 5)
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


def chase(route: str, laps: int, grade: str, bots: int, seed: int, wkg: float, go_m: float) -> dict:
    """A person who sits in, then attacks `go_m` from the line: a 12 s jump, then 1.3 x FTP while their W'
    lasts and FTP after. Says whether they got clear (5 s), whether and how soon the bunch caught them, the
    biggest gap and who won."""
    sim, brains = field(route, laps, "race", grade, bots, seed, wkg=wkg)
    h, hb = sim.movers["h"], brains["h"]
    hb.wbal = hb.wp = 200 * HUMAN_KG
    out = {"go": None, "caught": None, "gap_s": 0.0, "follow": False}
    while sim.first_fin is None and sim.el < 4 * 3600:
        drive(sim, brains, DT)
        if out["go"] is None and h.d >= sim.road.distance - go_m:
            out["go"] = sim.el
            del brains["h"]
        if out["go"] is not None and out["caught"] is None:
            h.p = h.ftp * (2.2 if sim.el - out["go"] < 12 else 1.3 if hb.wbal > 0 else 1.0)
            spend(hb, h.p, DT)
            gof = group_of(sim)
            main = Counter(gof.values()).most_common(1)[0][0]  # the bunch (0 m if h is in it)
            gap = h.d - max(
                (sim.movers[i].d for i, g in gof.items() if g == main and g != gof["h"]), default=h.d
            )
            out["gap_s"] = max(out["gap_s"], gap / max(3.0, h.v))
            out["follow"] |= any(b.state == "bridge" and b.move.startswith("h:") for b in brains.values())
            if out["gap_s"] >= 5 and gap <= C.ROAD_BOT_GROUP_GAP_M:
                out["caught"] = sim.el - out["go"]
                brains["h"] = hb
        sim.step(DT)
    win = min((m for m in sim.movers.values() if m.fin), key=lambda m: m.fin).id
    return out | {"won": win == "h", "solo": win == "h" and out["caught"] is None}


def chase_stats(rows: list[dict]) -> dict:
    caught = [r["caught"] for r in rows if r["caught"] is not None]
    clear = [r for r in rows if r["gap_s"] >= 5]
    return {
        "n": len(rows),
        "clear": round(100 * len(clear) / len(rows)),
        "caught": round(100 * len(caught) / max(1, len(clear))),
        "catch_s": round(sum(caught) / max(1, len(caught))),
        "gap_s": round(sum(r["gap_s"] for r in clear) / max(1, len(clear)), 1),
        "solo_win": round(100 * sum(r["solo"] for r in clear) / max(1, len(clear))),
        "won": round(100 * sum(r["won"] for r in rows) / len(rows)),
        "followed": round(100 * sum(r["follow"] for r in rows) / len(rows)),
    }
