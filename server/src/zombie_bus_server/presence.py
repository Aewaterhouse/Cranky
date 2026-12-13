"""Who is riding right now: each riding client sends a heartbeat, kept in memory until it goes stale."""

import time
from collections.abc import Callable
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from . import config


class Beat(BaseModel):
    """What a rider is on. `code` is the room of a group ride; the server names the ride from it."""

    ride: str = Field(max_length=80)
    code: str | None = Field(default=None, max_length=4)
    watts: int | None = Field(default=None, ge=0, le=3000)
    secs: int = Field(default=0, ge=0, le=24 * 3600)
    sim: bool = False


def router(user: Any, room_name: Callable[[str], str | None]) -> APIRouter:
    """The presence endpoints; `room_name(code)` names a live room's ride, or None if it has gone."""
    api = APIRouter()
    riding: dict[str, dict] = {}

    @api.post("/api/presence")
    def beat(body: Beat, u: user) -> dict:
        riding[u["id"]] = {**body.model_dump(), "id": u["id"], "name": u["name"], "at": time.monotonic()}
        return {"ok": True}

    @api.delete("/api/presence")
    def stop(u: user) -> dict:
        riding.pop(u["id"], None)
        return {"ok": True}

    @api.get("/api/presence")
    def now(u: user) -> list[dict]:
        t = time.monotonic()
        for k, v in list(riding.items()):
            if t - v["at"] > config.PRESENCE_TTL_S:
                del riding[k]
        out = [
            {
                **{k: v[k] for k in ("id", "name", "code", "watts", "sim")},
                "ride": (v["code"] and room_name(v["code"])) or v["ride"],
                "secs": v["secs"] + int(t - v["at"]),
            }
            for v in riding.values()
        ]
        return sorted(out, key=lambda r: -r["secs"])

    return api
