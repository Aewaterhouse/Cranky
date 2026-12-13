"""Workout plans: loading, validation, flattening and targets.

Mirrors client/src/core/plan.ts.
"""

import copy
import json
import re
from functools import cache

import jsonschema

from . import config

Block = dict


def pct_for(p: float | dict, tier: str) -> float:
    """Fraction of FTP for a pct value (number = hard tier, scaled) and tier."""
    return (p * config.TIER_FACTOR[tier] if isinstance(p, int | float) else p[tier]) / 100


def flatten(blocks: list[Block]) -> list[Block]:
    """Expands `set` blocks into repeated copies of their inner blocks."""
    out: list[Block] = []
    for b in blocks:
        if b["type"] == "set":
            inner = flatten(b["blocks"])
            for _ in range(b["rep"]):
                out.extend(copy.deepcopy(inner))
        else:
            out.append(b)
    return out


def block_target(b: Block, tier: str, bel: float) -> float | None:
    """Target as a fraction of FTP at `bel` seconds into the block, None when ERG is off."""
    t = b["type"]
    if t == "steady":
        return pct_for(b["pct"], tier)
    if t == "ramp":
        a, z = pct_for(b["pct"][0], tier), pct_for(b["pct"][1], tier)
        return a + (z - a) * min(1.0, bel / b["dur"])
    if t == "over-under":
        return pct_for(b["pct"][int(bel // b["step"]) % 2], tier)
    return None


def is_over(b: Block, bel: float) -> bool:
    return b["type"] == "over-under" and int(bel // b["step"]) % 2 == 0


def total(blocks: list[Block]) -> float:
    return sum(b["dur"] for b in blocks)


def locate(blocks: list[Block], el: float) -> tuple[int, float] | None:
    """Index of the block at `el` and seconds into it, or None past the end."""
    t = 0.0
    for i, b in enumerate(blocks):
        if el < t + b["dur"]:
            return i, el - t
        t += b["dur"]
    return None


def event_for(blocks: list[Block], i: int) -> str:
    """Maps a block to a Zombie Bus event."""
    b = blocks[i]
    if i == 0:
        return "warmup"
    if i == len(blocks) - 1:
        return "cooldown"
    if b["type"] == "sprint":
        return "roadblock"
    if b["type"] == "over-under":
        return "surge"
    if b["type"] == "free" or (b["type"] == "steady" and pct_for(b["pct"], "hard") < 0.6):
        return "servo"
    if b["type"] == "ramp":
        return "rampup"
    return "longhaul"


@cache
def schema() -> dict:
    return json.loads((config.CONTENT / "schema" / "workout.schema.json").read_text())


@cache
def load_plans() -> dict[str, dict]:
    """All workout JSON files, validated against the shared schema."""
    plans = {}
    for f in sorted((config.CONTENT / "workouts").glob("*.json")):
        raw = json.loads(f.read_text())
        jsonschema.validate(raw, schema())
        plans[raw["id"]] = raw
    return plans


def expand(raw: dict) -> dict:
    """A raw plan with its sets flattened (mirrors the TS `parsePlan`)."""
    return {**raw, "blocks": flatten(raw["blocks"])}


@cache
def aliases() -> dict[str, str]:
    """Old ids of merged workouts to `base` or `base@reps`."""
    return json.loads((config.CONTENT / "workout-aliases.json").read_text())


def rep_set(raw: dict) -> Block | None:
    """The one repeat set whose count can change (not bus runs or tests)."""
    sets = [b for b in raw["blocks"] if b["type"] == "set"]
    return sets[0] if len(sets) == 1 and raw.get("goal") not in ("bus", "test") else None


def rep_range(raw: dict) -> tuple[int, int] | None:
    """Rep bounds: 1 up to double the default, kept under the cap (mirrors the TS `repRange`)."""
    s = rep_set(raw)
    if s is None:
        return None
    one = total(flatten(s["blocks"]))
    rest = total(flatten(raw["blocks"])) - s["rep"] * one
    hi = min(s["rep"] * config.REP_MAX_FACTOR, int((config.REP_CAP_S - rest) // one))
    return 1, max(s["rep"], hi)


def with_reps(raw: dict, n: int) -> dict:
    """A raw plan with its repeat set at `n` reps (clamped), id `base@n` and the count in the name."""
    s, r = rep_set(raw), rep_range(raw)
    if s is None or r is None:
        return raw
    n = min(r[1], max(r[0], n))
    if n == s["rep"]:
        return raw
    name = raw["name"]
    name = re.sub(r"\d+x(?=\d)", f"{n}x", name, count=1) if re.search(r"\d+x\d", name) else f"{name} ×{n}"
    blocks = [{**b, "rep": n} if b is s else b for b in raw["blocks"]]
    return {**raw, "id": f"{raw['id']}@{n}", "name": name, "blocks": blocks}


def raw_plan(pid: str) -> dict | None:
    """A raw plan by id: `base@n` sets the reps; old ids of merged workouts go through the alias map."""
    base, _, n = aliases().get(pid, pid).partition("@")
    raw = load_plans().get(base)
    if raw is None or not n:
        return raw
    return with_reps(raw, int(n)) if n.isdigit() else None
