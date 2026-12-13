"""A rider whose connection drops gets back into the same running ride with what they had."""

import asyncio
import time

from fastapi.testclient import TestClient
from test_bots import lobby_with
from test_resume import FakeWS, join

from zombie_bus_server import app as app_mod
from zombie_bus_server import config as C
from zombie_bus_server import road_bots
from zombie_bus_server.rider import Rider
from zombie_bus_server.road_room import RoadRoom

DT = 1 / C.ROAD_TICK_HZ
DATA = {"t": "data", "p": 300, "w": 300, "cad": 90}


async def road_race(code: str, game: str = "race", bots: int = 2) -> tuple[RoadRoom, FakeWS]:
    """One human and some bots, running, stepped by hand (the room's own loop is stopped)."""
    room, ws = RoadRoom(code), FakeWS()
    await room.handle("me", ws, join("Me"))
    await room.handle(
        "me", ws, {"t": "road", "route": "nundah-crit", "laps": 2, "style": "race", "game": game}
    )
    road_bots.set_bots(room, bots)
    room.start()
    room.task.cancel()
    return room, ws


async def pedal(room: RoadRoom, ws: FakeWS, secs: float) -> None:
    for _ in range(round(secs / DT)):
        if room.riders["me"].connected:
            await room.handle("me", ws, DATA)
        room.step(DT)


def test_a_dropped_racer_keeps_their_place_on_the_road_and_their_result():
    async def main():
        room, ws = await road_race("RJ01")
        await pedal(room, ws, C.ROAD_COUNTDOWN_S + 60)
        me = room.sim.movers["me"]
        d0 = me.d
        await room.disconnect("me", ws)
        # Every human is away, yet the race waits for them (it used to end on the spot).
        room.riders["me"].last_data = time.monotonic() - C.ROAD_BLIP_S - 1  # past the blip: they coast
        await pedal(room, ws, 60)
        assert me.st in ("away", "finished") or not me.here
        assert not room.sim.rules.over(room.sim) and room.riders["me"].st != "gone"
        assert me.d >= d0  # never sent back to the start
        back = FakeWS()
        await room.handle("me", back, join("Me"))
        assert room.riders["me"].ws is back and me.here is False  # here again from the next step
        d1 = me.d
        await pedal(room, back, 1)
        assert me.here and me.away == 0 and me.d >= d1 and me.start_d == 0
        while not room.sim.rules.over(room.sim):
            await pedal(room, back, 5)
        return room

    room = asyncio.run(main())
    row = next(r for r in room.sim.rules.results(room.sim) if r["id"] == "me")
    assert row["time"] is not None and not row["late"]  # the finish counts; not ranked as a late joiner


def test_a_race_ends_without_a_rider_gone_longer_than_the_seat_hold():
    async def main():
        room, ws = await road_race("RJ02")
        await pedal(room, ws, C.ROAD_COUNTDOWN_S + 10)
        await room.disconnect("me", ws)
        room.riders["me"].last_data = 0.0  # gone for good: they coast to a stop
        await pedal(room, ws, C.ROAD_SEAT_HOLD_S - 5)
        assert not room.sim.rules.over(room.sim)
        await pedal(room, ws, 10)
        assert room.sim.rules.over(room.sim)  # the bots do not wait for ever
        return room

    room = asyncio.run(main())
    assert any(r["id"] == "me" for r in room.sim.rules.results(room.sim))  # still in the results


def test_a_wifi_blip_costs_nothing_on_the_road():
    async def main():
        room, ws = await road_race("RJ03", "ride", 0)
        await pedal(room, ws, C.ROAD_COUNTDOWN_S + 30)
        me = room.sim.movers["me"]
        v = me.v
        await room.disconnect("me", ws)
        await pedal(room, ws, 5)
        assert me.p == 300 and me.v > v - 0.5  # still riding at the last 3 s power
        room.riders["me"].last_data = time.monotonic() - C.ROAD_BLIP_S - 1
        await pedal(room, ws, 1)
        assert me.p == 0  # a longer drop coasts

    asyncio.run(main())


def test_rejoining_a_running_bus_keeps_the_seat_and_the_ride_so_far():
    async def main():
        room, ws = await lobby_with(2, "RJBU")
        await room.handle("h0", ws, {"t": "start"})
        room.task.cancel()
        room.el = 30.0
        for _ in range(20):
            for rid in ("h0", "h1"):
                await room.handle(rid, ws, {"t": "data", "p": 250, "w": 250, "cad": 90, "s": 1})
            room.step(0.5)
            room.el += 0.5
        h1 = room.riders["h1"]
        kj = h1.report(h1.ftp, h1.kg, None, 0)["kj"]
        await room.disconnect("h1", ws)
        assert "h1" in room.riders and room.step(0.5)["riders"]["h1"]["st"] == "spectator"
        await room.disconnect("h0", ws)
        assert room.host == "h0"  # nobody left to take it
        back = FakeWS()
        await room.handle("h1", back, join("H1"))
        assert room.host == "h1"  # someone has to drive
        await room.handle("h0", FakeWS(), join("H0"))
        assert room.host == "h0"  # the maker takes the wheel back
        await room.handle("h1", back, {"t": "data", "p": 250, "w": 250, "cad": 90, "s": 1})
        tick = room.step(0.5)
        assert tick["riders"]["h1"]["st"] == "riding" and room.state == "running"
        assert h1.report(h1.ftp, h1.kg, None, 0)["kj"] >= kj
        assert [m["state"] for m in back.sent if m["t"] == "lobby"][-1] == "running"

    asyncio.run(main())


def test_rejoining_a_watch_party_keeps_the_video_and_the_remote():
    async def main():
        room, ws = await lobby_with(2, "RJWP")
        await room.handle("h0", ws, {"t": "game", "game": "watch"})
        await room.handle("h0", ws, {"t": "start"})
        room.task.cancel()
        room.el = 10.0
        await room.handle("h0", ws, {"t": "act", "k": "add", "v": "aqz-KE-bpKQ"})
        await room.disconnect("h0", ws)
        assert room.host == "h1"
        await room.handle("h0", FakeWS(), join("H0"))
        assert room.host == "h0" and room.mode.vid == "aqz-KE-bpKQ" and room.state == "running"

    asyncio.run(main())


def test_a_running_ride_stays_on_its_riders_home_screen_while_they_are_all_away():
    client = TestClient(app_mod.app)
    app_mod.store.add_user("Rejoiner", "pw")
    token = client.post("/api/login", json={"name": "rejoiner", "password": "pw"}).json()["token"]
    room = app_mod.rooms["RJLS"] = RoadRoom("RJLS")
    room.riders["rejoiner"] = Rider("rejoiner", "Rejoiner", 250, "hard")
    room.host, room.state = "rejoiner", "running"

    def listed() -> bool:
        rows = client.get("/api/rooms", headers={"Authorization": f"Bearer {token}"}).json()
        return any(r["code"] == "RJLS" for r in rows)

    try:
        assert listed()
        room.state = "lobby"
        assert not listed()
    finally:
        del app_mod.rooms["RJLS"]
