"""Imports a released route pack from the cranky-routes repo into the app.

Copies `data/releases/<course>/v<N>/pack` to `client/public/packs/<app-id>/v<N>/` and the schema to
`client/src/schema/`, then writes `content/routes/<app-id>.json` (the line as lat/lon/height with exact
distances, the segments, a `baked` reference) and its card in `index.json`. Physics and the server's group
rides read that line exactly as they read any route; the 3D world loads the pack's tiles.

Usage: python import_pack.py <course-id> <version> [--routes ../cranky-routes] [--dev]
`--dev` takes the pack from `data/build/` and skips the RELEASES.md check (never commit a dev import).
"""

import json
import math
import re
import shutil
import struct
import subprocess
import sys
from pathlib import Path

from build_routes import HERE, OUT, ROOT, SPACING_M, stats
from mga import lat_lon_to_mga, mga_to_lat_lon, origin_of, zone_of

ROUTES_REPO = ROOT.parent / "cranky-routes"
PACKS = ROOT / "client" / "public" / "packs"
SCHEMA = ROOT / "client" / "src" / "schema"
OLD_SEGS = Path(__file__).parent / "old_segments.json"
# The app keeps the ids it had before baked packs, so history, passport stamps and boards stay linked.
APP_ID = {"mount-coot-tha-backs": "mount-coot-tha-back"}
REGION = {"howick-street-crit": "TAS"}  # QLD otherwise
# The app's own card text where the pack's description is not written for riders.
BLURB = {
    "howick-street-crit": "Launceston's Howick Street criterium: 1.6 km a lap with a proper hill in it, "
    "which is not what anyone signs up to a crit for. Up, over, down, repeat.",
    "muzz-outer": "Balmoral Cycling Club at Murarrie, the outer layout: 1.16 km of smooth, flat club track "
    "round open parkland, past the clubhouse on the main straight.",
    "muzz-inner": 'Balmoral Cycling Club at Murarrie, the inner "OG" layout: 1.47 km, the perimeter with an S'
    " and two tight hairpins through the middle.",
}
SMOOTH_M = (
    20  # pack heights are already smooth; the app only evens out its 10 m samples
)
SEG_MATCH_M = 40  # an old segment end further than this from the new line is dropped
SEG_NUDGE_M = 150  # a published climb end takes the old climb end within this


def read_profile(pack: Path, meta: dict) -> list[tuple[float, ...]]:
    """profile.bin rows: d, x, y, z, grade, heading, bank, width_left, width_right, flags."""
    cols = len(meta["profile"]["columns"])
    raw = (pack / meta["profile"]["file"]).read_bytes()
    count = meta["profile"]["count"]
    if len(raw) != count * cols * 4:
        raise ValueError(
            f"profile.bin is {len(raw)} bytes, expected {count * cols * 4}"
        )
    return [struct.unpack_from(f"<{cols}f", raw, i * cols * 4) for i in range(count)]


def sample(rows: list[tuple[float, ...]], d: float, col: int) -> float:
    """Column `col` at distance `d`, linear between rows."""
    space = rows[1][0] - rows[0][0]
    i = min(len(rows) - 2, max(0, int(d / space)))
    while i < len(rows) - 2 and rows[i + 1][0] < d:
        i += 1
    span = rows[i + 1][0] - rows[i][0]
    t = min(1.0, max(0.0, (d - rows[i][0]) / span)) if span > 0 else 0.0
    return rows[i][col] + (rows[i + 1][col] - rows[i][col]) * t


def released(routes: Path, course: str, version: int) -> bool:
    """True when the release is tagged `<course>-v<N>` or RELEASES.md lists it."""
    tag = f"{course}-v{version}"
    tags = subprocess.run(
        ["git", "-C", str(routes), "tag", "-l", tag], capture_output=True, text=True
    ).stdout.split()
    text = (
        (routes / "RELEASES.md").read_text()
        if (routes / "RELEASES.md").exists()
        else ""
    )
    return (
        tag in tags
        or bool(re.search(rf"{re.escape(tag)}\b", text))
        or bool(
            re.search(rf"\|\s*`?{re.escape(course)}`?\s*\|\s*v?{version}\s*\|", text)
        )
    )


def nearest_d(
    line: list[tuple[float, float, float]], x: float, z: float, near: float
) -> tuple[float, float]:
    """The distance along `line` ([d, x, z] rows) closest to (x, z), near `near` wins ties; and the gap."""
    best, gap = 0.0, math.inf
    for d, lx, lz in line:
        m = math.hypot(lx - x, lz - z) + abs(d - near) * 0.01
        if m < gap:
            best, gap = d, m
    return best, gap - abs(best - near) * 0.01


def map_segments(
    old: list[dict], rows, meta: dict, app_id: str, length: float
) -> list[dict]:
    """Published climbs, each end nudged to the old app climb's end where that is close; then the old
    segments that do not overlap one, moved onto the pack's line."""
    o, zone = origin_of(meta), zone_of(meta)
    line = [(r[0], r[1], r[3]) for r in rows[::2]]

    def moved(lat: float, lon: float, near: float) -> float | None:
        e, n = lat_lon_to_mga(lat, lon, zone)
        d, gap = nearest_d(line, e - o[0], -(n - o[1]), near)
        return d if gap <= SEG_MATCH_M else None

    olds = [
        {
            **s,
            "a_new": moved(*s["a"][:2], s["start"]),
            "b_new": moved(*s["b"][:2], s["end"]),
        }
        for s in old
        if s["kind"] not in ("lap", "route")
    ]
    segs = []
    for c in meta.get("climbs_published", []):
        if c["direction"] != "forward":
            continue
        a, b = c["start_m"], c["end_m"]
        for s in olds:
            if s["kind"] == "climb" and (s["a_new"] or a) < b and a < (s["b_new"] or b):
                a = (
                    s["a_new"]
                    if s["a_new"] is not None and abs(s["a_new"] - a) < SEG_NUDGE_M
                    else a
                )
                b = (
                    s["b_new"]
                    if s["b_new"] is not None and abs(s["b_new"] - b) < SEG_NUDGE_M
                    else b
                )
                s["used"] = True
        name = c["name"] if "climb" in c["name"].lower() else f"{c['name']} climb"
        segs.append(("climb", name, a, b))
    for s in olds:
        a, b = s["a_new"], s["b_new"]
        if s.get("used") or a is None or b is None or b <= a:
            if not s.get("used"):
                print(f"     dropped {s['name']}: not on the new line")
            continue
        if s["kind"] == "sprint":
            b = min(length, a + (s["end"] - s["start"]))
        name = (
            f"{meta['name']} · {s['name'].split(' · ')[1]}"
            if " · " in s["name"]
            else s["name"]
        )
        segs.append((s["kind"], name, a, b))
    return [
        {
            "id": f"{app_id}:{k}:{round(a / 100) * 100}",
            "kind": k,
            "name": nm,
            "start": round(a, 1),
            "end": round(b, 1),
        }
        for k, nm, a, b in sorted(segs, key=lambda q: q[2])
    ]


def main(argv: list[str]) -> int:
    """Imports one course version; see the module docstring."""
    args = [a for a in argv if not a.startswith("--")]
    dev = "--dev" in argv
    routes = (
        Path(argv[argv.index("--routes") + 1]) if "--routes" in argv else ROUTES_REPO
    )
    if "--routes" in argv:
        args.remove(str(routes))
    course, version = args[0], int(args[1].lstrip("v"))
    app_id = APP_ID.get(course, course)
    if dev:
        src = routes / "data" / "build" / course
    else:
        if not released(routes, course, version):
            print(
                f"{course} v{version} is not in RELEASES.md; use --dev for a dev build"
            )
            return 1
        src = routes / "data" / "releases" / course / f"v{version}"
    pack = src / "pack"
    meta = json.loads((pack / "route.json").read_text())
    if not meta["schema_version"].startswith("2."):
        print(f"schema {meta['schema_version']}: the app reads major version 2 only")
        return 1
    rows = read_profile(pack, meta)
    length = meta["length_m"]
    sf = meta["start_finish"]["forward"]
    if sf["start_m"] != 0 or abs(sf["finish_m"] - length) > 0.01:
        print(
            f"start {sf['start_m']} and finish {sf['finish_m']}: only whole-line rides are supported yet"
        )
        return 1
    o, zone = origin_of(meta), zone_of(meta)
    n = max(2, math.ceil(length / SPACING_M))
    space = round(length, 2) / n  # the last point's rounded d is then exactly n spaces
    pts = []
    for i in range(n + 1):
        d = min(length, i * space)
        x, y, z = (sample(rows, d, c) for c in (1, 2, 3))
        lat, lon = mga_to_lat_lon(o[0] + x, o[1] - z, zone)
        pts.append([round(lat, 6), round(lon, 6), round(o[2] + y, 2), round(d, 2)])
    old_segs = json.loads(OLD_SEGS.read_text()).get(app_id, {}).get("segs", [])
    segments = map_segments(old_segs, rows, meta, app_id, length)
    # A segment keeps the id it had (same kind and name), so its efforts and boards stay linked.
    prev_file = OUT / f"{app_id}.json"
    prev = (
        json.loads(prev_file.read_text()).get("segments")
        if prev_file.exists()
        else None
    ) or old_segs
    ids = {(s["kind"], s["name"]): s["id"] for s in prev}
    for s in segments:
        s["id"] = ids.get((s["kind"], s["name"]), s["id"])
    dest = PACKS / app_id / f"v{version}"
    if PACKS.joinpath(app_id).exists():
        shutil.rmtree(PACKS / app_id)
    shutil.copytree(pack, dest)
    if (src / "schema").exists():
        SCHEMA.mkdir(parents=True, exist_ok=True)
        for f in (src / "schema").glob("*.json"):
            shutil.copy(f, SCHEMA / f.name)
    out = {
        "id": app_id,
        "name": meta["name"],
        "region": REGION.get(course, "QLD"),
        "blurb": BLURB.get(course, meta["description"]),
        "published": {
            "km": round(length / 1000, 2),
            "gainM": None,
            "source": f"cranky-routes {course} v{version}",
        },
        "loop": bool(meta["loop"]),
        "space": space,
        "smoothM": SMOOTH_M,
        "pts": pts,
        "segments": segments,
        **({"finishes": meta["finishes"]} if meta.get("finishes") else {}),
        "baked": {
            "course": course,
            "version": version,
            "url": f"/packs/{app_id}/v{version}/",
            "length": length,
            "dev": dev,
        },
    }
    (OUT / f"{app_id}.json").write_text(json.dumps(out, separators=(",", ":")))
    credits_file = OUT / "credits.json"
    credits = json.loads(credits_file.read_text()) if credits_file.exists() else {}
    credits[app_id] = meta["attribution"]
    credits_file.write_text(json.dumps(dict(sorted(credits.items())), indent=1) + "\n")
    index_file = OUT / "index.json"
    index = json.loads(index_file.read_text())
    ele10 = [
        sample(rows, min(length, i * SPACING_M), 2) + o[2]
        for i in range(int(length // SPACING_M) + 1)
    ]
    entry = {
        "id": app_id,
        "name": meta["name"],
        "region": REGION.get(course, "QLD"),
        "blurb": BLURB.get(course, meta["description"]),
    }
    if meta["loop"]:
        entry["loop"] = True
    # Race courses are the app's choice, kept in routes.json, so a re-import keeps the flag.
    specs = json.loads((HERE / "routes.json").read_text())
    if any(s["id"] == app_id and s.get("race") for s in specs):
        entry["race"] = True
    entry |= {"real": True, "baked": True, **stats(ele10, SMOOTH_M)}
    entry["km"] = round(length / 1000, 1)
    # Flags set by hand (a race course) survive a re-import.
    old = next((e for e in index if e["id"] == app_id), {})
    entry |= {k: old[k] for k in ("race",) if k in old}
    index = [entry if e["id"] == app_id else e for e in index]
    if app_id not in [e["id"] for e in index]:
        index.insert(0, entry)
    index_file.write_text(json.dumps(index, indent=1) + "\n")
    print(
        f"ok   {app_id} <- {course} v{version}{' (dev)' if dev else ''}: {entry['km']} km, "
        f"{entry['gainM']} m, {len(segments)} segments: "
        + ", ".join(f"{s['name']} {s['start']:.0f}-{s['end']:.0f}" for s in segments)
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
