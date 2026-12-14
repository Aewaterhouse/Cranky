"""Race realism report: intensity by phase, power-duration, attrition, moves and the sitting-in human's view.

Analysis only, not a test. Run from `server/tests/`:
    uv run python bot_report.py [seeds] [grades] [routes,]   e.g. `... bot_report.py 12 DCB`
Set BOT_REPORT_CACHE to a directory to keep the raw races and re-run only the report.
"""

from __future__ import annotations

import os
import pickle
import sys
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from statistics import mean, median

from bot_field import DT, field, group_of

from zombie_bus_server import config as C
from zombie_bus_server.bot_brain import drive
from zombie_bus_server.bot_terrain import kick_m, wind_up

# The race courses: laps and game, chosen for a 30-60 min C-grade race.
COURSES = {
    "nundah-crit": (20, "crit"),
    "howick-street-crit": (8, "crit"),
    "darren-smith": (1, "race"),
    "metros-road-race": (1, "race"),
}
FLAT_WB = 0.3  # a bot that loses contact on the flat with more W'bal than this share was not tired
FINAL_S = 60  # the summary reads the race this long before the line, before the sprint strings it out
HUMAN_WKG = 2.7
DURS = (5, 15, 30, 60, 120, 300, 600, 1200)
BINS = 10
MOVE_GAP_S = 5  # a move that gets this far clear of the bunch is "established"
STICK_S = 180  # ... and has "stuck" if still ahead of the biggest group this long after it started


def np_(ps: list[float]) -> float:
    """Normalised power from 1 s samples (30 s rolling mean, 4th power)."""
    if len(ps) < 30:
        return mean(ps) if ps else 0.0
    s, roll = sum(ps[:30]), []
    for k in range(30, len(ps) + 1):
        roll.append((s / 30) ** 4)
        if k < len(ps):
            s += ps[k] - ps[k - 30]
    return mean(roll) ** 0.25


def mmp(ps: list[float], t: int) -> float:
    if len(ps) < t:
        return 0.0
    s = best = sum(ps[:t])
    for k in range(t, len(ps)):
        s += ps[k] - ps[k - t]
        best = max(best, s)
    return best / t


def run(job: tuple) -> dict:
    route, grade, seed = job
    laps, game = COURSES[route]
    sim, brains = field(route, laps, game, grade, 11, seed, wkg=HUMAN_WKG)
    ids = list(brains)
    acc = {i: 0.0 for i in ids}
    pw = {i: [] for i in ids}  # 1 s power
    contend = {i: [] for i in ids}  # 1 s: in the biggest group or a group ahead of it
    wb = {i: [] for i in ids}
    pos = {i: [] for i in ids}
    lead_n, main_n, speed, groups, alone = [], [], [], [], []
    moves, made, state0 = [], {i: 0 for i in ids}, {i: "sit" for i in ids}
    drops, launch = [], {}  # launch: metres out and W'bal share when a bot went for the finish
    road = sim.road
    kick, hard = kick_m(road.lap.id, road.lap.rev, road.at), C.ROAD_BOT_FINALE["hard"][0]
    tick = 0
    while sim.first_fin is None and sim.el < 3 * 3600:
        drive(sim, brains, DT)
        sim.step(DT)
        tick += 1
        for i in ids:
            acc[i] += sim.movers[i].p
        for b in brains.values():
            if b.moves > made[b.id]:
                made[b.id] = b.moves
                moves.append({"id": b.id, "kind": b.move, "t": sim.el, "max": 0.0, "alive": None})
            if b.state == "dropped" and state0[b.id] != "dropped":
                m = sim.movers[b.id]
                g = max(sim.road.grade_at(m.d - s) for s in range(0, 201, 25))
                drops.append({"id": b.id, "t": sim.el, "climb": g > 3})
            state0[b.id] = b.state
            m = sim.movers[b.id]
            if b.state == "sprint" and b.id not in launch and sim.rules.line(sim, m) >= road.distance - 1:
                launch[b.id] = (road.distance - m.d, b.wbal / b.wp)
        if tick % round(1 / DT):
            continue
        gof = group_of(sim)
        sizes = Counter(gof.values())
        main = min(g for g, n in sizes.items() if n == max(sizes.values())) if sizes else 0
        live = sorted((m for m in sim.movers.values() if m.fin is None), key=lambda m: -m.d)
        lead_n.append(sizes[0])
        main_n.append(sizes[main])
        groups.append(len(sizes))
        alone.append(sum(n == 1 for n in sizes.values()))
        speed.append(mean(m.v for m in live if gof[m.id] == main) * 3.6)
        for i in ids:
            pw[i].append(acc[i] / round(1 / DT))
            acc[i] = 0.0
            contend[i].append(gof.get(i, 0) <= main)
            wb[i].append(brains[i].wbal / brains[i].wp)
            pos[i].append(sim.movers[i].d)
        # Moves: seconds gained on the front of the biggest group, and whether still ahead of it later.
        front = max((m for m in live if gof[m.id] == main), key=lambda m: m.d)
        for mv in moves:
            if mv["alive"] is not None:
                continue
            m = sim.movers[mv["id"]]
            gap = (m.d - front.d) / max(3.0, front.v)
            mv["g0"] = gap if mv.get("g0") is None else mv["g0"]
            mv["max"] = max(mv["max"], gap - mv["g0"])
            if sim.el - mv["t"] >= STICK_S or m.fin is not None:
                mv["alive"] = gof.get(m.id, -1) < main
    T = len(lead_n)
    for mv in moves:
        if mv["alive"] is None:
            m = sim.movers[mv["id"]]
            mv["alive"] = m.fin is not None or (m.d - front.d) / max(3.0, front.v) > 1
    fin = sim.first_fin
    # Final drop: the last second a rider went from contending to not, if it never came back.
    out_at = {}
    for i in ids:
        c = contend[i]
        if not c[-1]:
            k = max((k for k in range(1, T) if c[k - 1] and not c[k]), default=0)
            out_at[i] = k
    climb = {
        i: max(sim.road.grade_at(pos[i][k] - s) for s in range(0, 201, 25)) > 3 for i, k in out_at.items()
    }
    return {
        "route": route,
        "grade": grade,
        "seed": seed,
        "T": fin,
        "t0": sim.el - T,
        "km": sim.road.distance / 1000,
        "cp": {i: b.cp for i, b in brains.items()},
        "wp": {i: b.wp for i, b in brains.items()},
        "p5": {i: b.p5 for i, b in brains.items()},
        "kind": {i: (b.kind if i != "h" else "human") for i, b in brains.items()},
        "pw": pw,
        "contend": contend,
        "wb": wb,
        "lead_n": lead_n,
        "main_n": main_n,
        "speed": speed,
        "groups": groups,
        "alone": alone,
        "moves": moves,
        "drops": drops,
        "out_at": out_at,
        "out_climb": climb,
        "zone": {i: [finale_zone(road, kick, hard, d) for d in ps] for i, ps in pos.items()},
        "launch": launch,
    }


def phase(r: dict) -> list[dict]:
    """Per tenth: contending bots' mean P/CP, NP/CP, share of seconds over CP; the biggest group's km/h."""
    T = len(r["lead_n"])
    out = []
    for k in range(BINS):
        a, b = k * T // BINS, (k + 1) * T // BINS
        bots = [i for i in r["pw"] if i != "h" and all(r["contend"][i][max(a, 30) : b])]
        if not bots:
            out.append(None)
            continue
        ps = {i: r["pw"][i][a:b] for i in bots}
        out.append(
            {
                "ap": mean(mean(ps[i]) / r["cp"][i] for i in bots),
                "np": mean(np_(ps[i]) / r["cp"][i] for i in bots),
                "above": mean(sum(p > r["cp"][i] for p in ps[i]) / len(ps[i]) for i in bots),
                "kmh": mean(r["speed"][a:b]),
                "n": len(bots),
            }
        )
    return out


def finale_zone(road, kick: float, hard: float, d: float) -> str:
    """The finale as the bots ride it: the km before the build, the build, hard to the kick, the kick."""
    x = wind_up(road, d)
    if road.distance - d <= kick:
        return "kick"
    return "hard" if x >= hard else "build" if x else "pre" if wind_up(road, d + 1000) else ""


def finale(rs: list[dict]) -> None:
    """Contending bots' mean P/CP per finale zone (sprinters apart in the kick), and where each kind kicks."""
    acc = defaultdict(list)
    for r in rs:
        for i, zs in r["zone"].items():
            if i == "h":
                continue
            for p, z, c in zip(r["pw"][i], zs, r["contend"][i], strict=False):
                if z and c:
                    acc[z].append(p / r["cp"][i])
                    if z == "kick" and r["kind"][i] == "sprinter":
                        acc["kick/sprinter"].append(p / r["cp"][i])
    zones = ("pre", "build", "hard", "kick", "kick/sprinter")
    print("  finale P/CP: " + "  ".join(f"{z} {mean(acc[z]):.2f}" for z in zones if acc[z]))
    go = defaultdict(list)
    for r in rs:
        for i, (m, w) in r["launch"].items():
            go[r["kind"][i]].append((m, w))
    print(
        "  kick m (W'bal): "
        + "  ".join(
            f"{k} {median(m for m, _ in v):.0f} ({mean(w for _, w in v):.2f})" for k, v in sorted(go.items())
        )
    )


def limit(r: dict, i: str, t: int) -> float:
    return min(r["p5"][i], r["cp"][i] + r["wp"][i] / t)


def summary(rows: list[dict]) -> None:
    """Per course, FINAL_S from the line: the front group, groups, riders alone, whether the human is in
    the selection; and bots that lost contact for good on the flat before then, how many with W'bal left."""
    by = defaultdict(list)
    for r in rows:
        by[r["route"]].append(r)
    print(
        "\ncourse               front groups alone  human-in  flat drops/race, with W'bal left (mean W'bal)"
    )
    for route, rs in by.items():
        t = [max(0, len(r["lead_n"]) - FINAL_S) for r in rs]
        flat = [
            r["wb"][i][k]
            for r, end in zip(rs, t, strict=True)
            for i, k in r["out_at"].items()
            if i != "h" and not r["out_climb"][i] and k < end
        ]
        fresh = sum(w > FLAT_WB for w in flat)
        print(
            f"{route:20} {mean(r['lead_n'][k] for r, k in zip(rs, t, strict=True)):5.1f}"
            f" {mean(r['groups'][k] for r, k in zip(rs, t, strict=True)):6.1f}"
            f" {mean(r['alone'][k] for r, k in zip(rs, t, strict=True)):5.1f}"
            f"  {sum(r['contend']['h'][k] for r, k in zip(rs, t, strict=True)):3}/{len(rs):<3}"
            f"  {len(flat) / len(rs):.1f}, {fresh / len(rs):.1f} over {FLAT_WB:.0%}"
            f" ({mean(flat) if flat else 0:.2f})"
        )


def report(rows: list[dict]) -> None:
    by = defaultdict(list)
    for r in rows:
        by[(r["route"], r["grade"])].append(r)
    for (route, grade), rs in sorted(by.items()):
        print(f"\n=== {route} {grade}  n={len(rs)}  race {mean(r['T'] for r in rs) / 60:.0f} min ===")
        # 1. intensity by phase
        ph = [phase(r) for r in rs]
        fmts = (("ap", "{:.2f}"), ("np", "{:.2f}"), ("above", "{:.0%}"), ("kmh", "{:.1f}"), ("n", "{:.1f}"))
        for key, fmt in fmts:
            vals = []
            for k in range(BINS):
                xs = [p[k][key] for p in ph if p[k]]
                vals.append(fmt.format(mean(xs)) if xs else "-")
            print(f"  {key:6}", " ".join(f"{v:>5}" for v in vals))
        # Whole-race bunch numbers for every bot that finished in contention, and the human.
        fin = [(r, i) for r in rs for i in r["pw"] if i != "h" and r["contend"][i][-1]]
        whole = lambda r, i: (np_(r["pw"][i]) / r["cp"][i], mean(r["pw"][i]) / r["cp"][i])  # noqa: E731
        w = [whole(r, i) for r, i in fin]
        above = [sum(p > 1.2 * r["cp"][i] for p in r["pw"][i]) / len(r["pw"][i]) for r, i in fin]
        low = [sum(p < 0.5 * r["cp"][i] for p in r["pw"][i]) / len(r["pw"][i]) for r, i in fin]
        print(
            f"  finishers: NP/CP {mean(x for x, _ in w):.2f}  AP/CP {mean(y for _, y in w):.2f}"
            f"  VI {mean(x / y for x, y in w):.2f}  >1.2CP {mean(above):.0%}  <0.5CP {mean(low):.0%}"
        )
        finale(rs)
        # 2. power-duration vs the CP model, all bots
        ratio = {t: [] for t in DURS}
        over = Counter()
        for r in rs:
            for i in r["pw"]:
                if i == "h":
                    continue
                for t in DURS:
                    m = mmp(r["pw"][i], t)
                    if m:
                        ratio[t].append(m / limit(r, i, t))
                        over[t] += m > 1.01 * limit(r, i, t)
        print(
            "  MMP/limit med (max) [over]: "
            + "  ".join(
                f"{t}s {median(ratio[t]):.2f}({max(ratio[t]):.2f})[{over[t]}]" for t in DURS if ratio[t]
            )
        )
        bots = [(r, i) for r in rs for i in r["pw"] if i != "h"]
        mm = {t: median(mmp(r["pw"][i], t) / r["cp"][i] for r, i in bots) for t in DURS}
        print("  MMP/CP med: " + "  ".join(f"{t}s {v:.2f}" for t, v in mm.items()))
        # 3. attrition
        at = {}
        for q in (0.1, 0.25, 0.5, 0.75, 1.0):
            ks = [(r, min(len(r["lead_n"]) - 1, int(q * len(r["lead_n"])))) for r in rs]
            at[q] = (
                mean(r["lead_n"][k] for r, k in ks),
                mean(r["main_n"][k] for r, k in ks),
                mean(sum(c[k] for c in r["contend"].values()) for r, k in ks),
                mean(r["groups"][k] for r, k in ks),
            )
        print(
            "  lead/main/contend/groups: "
            + "  ".join(f"{int(q * 100)}% {a:.1f}/{b:.1f}/{c:.1f}/{d:.1f}" for q, (a, b, c, d) in at.items())
        )
        outs = [(r["out_at"][i] / len(r["lead_n"]), r, i) for r in rs for i in r["out_at"] if i != "h"]
        hist = Counter(min(BINS - 1, int(f * BINS)) for f, _, _ in outs)
        why = Counter()
        for _, r, i in outs:
            k = r["out_at"][i]
            ds = [d for d in r["drops"] if d["id"] == i and abs(d["t"] - k) < 60]
            hot = any(0 <= k + r["t0"] - m["t"] < 30 for m in r["moves"])
            cause = "climb" if any(d["climb"] for d in ds) else "W'empty" if ds else "gapped"
            why[cause + ("+move" if hot else "")] += 1
        wb_at = [r["wb"][i][r["out_at"][i]] for _, r, i in outs]
        print(
            f"  bots out per race {len(outs) / len(rs):.1f}; by tenth "
            + " ".join(str(hist[k]) for k in range(BINS))
            + f"; why {dict(why)}; W'bal at drop {mean(wb_at) if wb_at else 0:.2f}"
        )
        kinds = Counter(r["kind"][i] for _, r, i in outs)
        print(f"  dropped kinds {dict(kinds)}")
        # 4. moves
        mv = [m for r in rs for m in r["moves"]]
        hm = defaultdict(lambda: [0] * BINS)
        for r in rs:
            for m in r["moves"]:
                hm[m["kind"]][min(BINS - 1, int(BINS * m["t"] / r["T"]))] += 1
        for kind, h in sorted(hm.items()):
            sub = [m for m in mv if m["kind"] == kind]
            est = [m for m in sub if m["max"] >= MOVE_GAP_S]
            stuck = sum(m["alive"] is True for m in sub) / max(1, len(sub))
            tenths = " ".join(f"{x / len(rs):.1f}" for x in h)
            print(
                f"  {kind:7} per race {len(sub) / len(rs):4.1f} by tenth {tenths}"
                f" | est {len(est) / max(1, len(sub)):.0%} stuck {stuck:.0%}"
                f" gap med {median([m['max'] for m in sub]):.1f}s max {max(m['max'] for m in sub):.0f}s"
            )
        # 5. human
        h = [
            (
                np_(r["pw"]["h"]) / r["cp"]["h"],
                mean(r["pw"]["h"]) / r["cp"]["h"],
                sum(p > r["cp"]["h"] for p in r["pw"]["h"]) / len(r["pw"]["h"]),
                r["contend"]["h"][-1],
                r["out_at"].get("h", 0) / len(r["lead_n"]),
            )
            for r in rs
        ]
        dropped = [x[4] for x in h if not x[3]]
        print(
            f"  HUMAN {HUMAN_WKG} W/kg: NP/CP {mean(x[0] for x in h):.2f} AP/CP {mean(x[1] for x in h):.2f}"
            f" >CP {mean(x[2] for x in h):.0%}  in at finish {sum(x[3] for x in h)}/{len(h)}"
            f"  dropped at {' '.join(f'{d:.0%}' for d in sorted(dropped))}"
        )
        hm5 = {t: median(mmp(r["pw"]["h"], t) / limit(r, "h", t) for r in rs) for t in DURS}
        print("  HUMAN MMP/limit: " + " ".join(f"{t}s {v:.2f}" for t, v in hm5.items()))


if __name__ == "__main__":
    seeds = int(sys.argv[1]) if len(sys.argv) > 1 else 10
    grades = sys.argv[2] if len(sys.argv) > 2 else "C"
    routes = sys.argv[3].split(",") if len(sys.argv) > 3 else list(COURSES)
    jobs = [(rt, g, s) for rt in routes for g in grades for s in range(seeds)]
    cache = (
        Path(os.environ.get("BOT_REPORT_CACHE", ".")) / f"bot_report_{seeds}_{grades}_{'_'.join(routes)}.pkl"
    )
    if "BOT_REPORT_CACHE" in os.environ and cache.exists():
        rows = pickle.loads(cache.read_bytes())
    else:
        with ProcessPoolExecutor(int(os.environ.get("BOT_REPORT_JOBS", 3))) as ex:
            rows = list(ex.map(run, jobs))
        if "BOT_REPORT_CACHE" in os.environ:
            cache.write_bytes(pickle.dumps(rows))
    report(rows)
    summary(rows)
