"""intervals.icu endpoints: connect with an API key, auto-upload, disconnect, FTP and weight, uploads."""

from typing import Any

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from .intervals import Busy, Intervals
from .intervals_plan import planned
from .strava_api import Auto, postable, unpack
from .strava_ctx import ride_context
from .strava_text import describe


class Key(BaseModel):
    key: str


class Upload(BaseModel):
    fit: str  # base64
    auto: bool = False  # sent by itself after the ride was saved, not from the rider's Upload button


def router(icu: Intervals, user: Any) -> APIRouter:
    """The intervals.icu endpoints; `user` is the app's logged-in-rider dependency."""
    api = APIRouter()
    away = HTTPException(502, "Couldn't reach intervals.icu. Try again in a few minutes.")

    @api.get("/api/intervals")
    def status(u: user) -> dict:
        return icu.status(u["id"])

    @api.post("/api/intervals/connect")
    def connect(body: Key, u: user) -> dict:
        try:
            return icu.connect(u["id"], body.key)
        except ValueError as e:
            raise HTTPException(422, str(e)) from None
        except (httpx.HTTPError, Busy):
            raise away from None

    @api.put("/api/intervals/auto")
    def auto(body: Auto, u: user) -> dict:
        if not icu.set_auto(u["id"], body.on):
            raise HTTPException(409, "Connect intervals.icu first")
        return icu.status(u["id"])

    @api.post("/api/intervals/disconnect")
    def disconnect(u: user) -> dict:
        icu.disconnect(u["id"])
        return icu.status(u["id"])

    @api.get("/api/intervals/athlete")
    def athlete(u: user) -> dict:
        try:
            return icu.athlete(u["id"])
        except PermissionError as e:
            raise HTTPException(409, str(e)) from None
        except (httpx.HTTPError, Busy, ValueError):
            raise away from None

    @api.get("/api/intervals/planned")
    def plan(u: user) -> dict:
        """The caller's planned rides on their intervals.icu calendar, a .zwo each ([] when not connected)."""
        try:
            return {"workouts": planned(icu, u["id"])}
        except PermissionError as e:
            raise HTTPException(409, str(e)) from None
        except (httpx.HTTPError, Busy, ValueError):
            raise away from None

    @api.get("/api/intervals/rides")
    def rides(u: user) -> dict:
        """The caller's own uploads by ride number, for History."""
        return {"connected": icu.status(u["id"])["connected"], "rides": icu.rides(u["id"])}

    @api.post("/api/intervals/upload/{n}")
    def upload(n: int, body: Upload, u: user) -> dict:
        """Sends one of the caller's own saved rides (its .fit built on the device) to intervals.icu."""
        ride = postable(
            icu.store.ride(u["id"], n), icu.status(u["id"])["connected"], body.auto, "intervals.icu"
        )
        name, about = describe(ride, u["id"], "", ride_context(icu.store, u["id"], ride), cat=True)
        return icu.queue(u["id"], n, name, about, unpack(body.fit, ".fit"))

    return api
