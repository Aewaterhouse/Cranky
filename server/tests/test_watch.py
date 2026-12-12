"""Watch Party: the shared video, the queue, the driver's remote and the pause that stops the clock."""

import asyncio

from test_bots import lobby_with
from test_zombie_bus import STEADY, FakeRoom, run

from zombie_bus_server.modes.watch import Watch

VID, VID2 = "aqz-KE-bpKQ", "dQw4w9WgXcQ"


def party():
    room, w = FakeRoom(STEADY), Watch()
    room.host = "r0"
    return room, w, room.riders["r0"], room.riders["r1"]


def test_the_first_video_starts_and_the_rest_queue():
    room, w, host, guest = party()
    w.on_act(room, guest, "add", VID)
    g = w.game(room)
    assert g["vid"] == VID and g["playing"] and g["pos"] == 0
    w.on_act(room, guest, "add", VID2)
    assert [q["vid"] for q in w.game(room)["queue"]] == [VID2] and w.vid == VID
    w.on_act(room, guest, "add", "not a video id")
    w.on_act(room, guest, "add", "https://youtu.be/x")
    assert len(w.queue) == 1


def test_the_position_runs_with_the_ride_clock_and_only_the_driver_holds_the_remote():
    room, w, host, guest = party()
    w.on_act(room, host, "add", VID)
    run(room, w, 30)
    assert w.where(room.el) == 30
    w.on_act(room, guest, "pause", None)
    assert w.playing
    w.on_act(room, host, "pause", None)
    run(room, w, 10)
    assert not w.playing and w.where(room.el) == 30
    w.on_act(room, host, "seek", "-45")
    assert w.where(room.el) == 0
    w.on_act(room, host, "seek", "90")
    w.on_act(room, host, "play", None)
    run(room, w, 5)
    assert w.where(room.el) == 95


def test_next_plays_the_queue_and_then_stops():
    room, w, host, guest = party()
    for v in (VID, VID2):
        w.on_act(room, guest, "add", v)
    run(room, w, 20)
    w.on_act(room, host, "next", None)
    assert w.vid == VID2 and w.where(room.el) == 0 and not w.queue
    w.on_act(room, host, "next", None)
    assert w.vid is None and not w.playing


def test_a_watch_party_room_rides_its_workout_on_erg_and_sends_the_video():
    async def main():
        room, ws = await lobby_with(1, "WTCH")
        await room.handle("h0", ws, {"t": "game", "game": "watch"})
        await room.handle("h0", ws, {"t": "setup", "plan": "bus-lunch-quickie", "minutes": 0})
        lobby = [m for m in ws.sent if m["t"] == "lobby"][-1]
        assert lobby["game"] == "watch" and lobby["trainers"] != "gears"
        assert lobby["plan"]["id"] == "bus-lunch-quickie"
        room.start()
        await room.handle("h0", ws, {"t": "act", "k": "add", "v": VID})
        return room

    room = asyncio.run(main())
    assert room.mode.vid == VID and room.mode.summary(room)["mode"] == "watch"


def test_a_player_names_the_video_for_everyone():
    room, w, host, guest = party()
    for v in (VID, VID2):
        w.on_act(room, guest, "add", v)
    w.on_act(room, guest, "title", f"{VID}\tBig Buck Bunny")
    w.on_act(room, guest, "title", f"{VID2}\tNever Gonna Give You Up")
    assert w.game(room)["title"] == "Big Buck Bunny"
    w.on_act(room, host, "next", None)
    assert w.game(room)["title"] == "Never Gonna Give You Up"


def test_the_drivers_pause_stops_the_workout_clock_too():
    async def main():
        room, ws = await lobby_with(1, "WTCH")
        await room.handle("h0", ws, {"t": "game", "game": "watch"})
        room.start()
        room.el = 10.0
        await room.handle("h0", ws, {"t": "act", "k": "add", "v": VID})
        await room.handle("h0", ws, {"t": "act", "k": "pause"})
        held = room.step(0)
        await room.handle("h0", ws, {"t": "act", "k": "play"})
        return room, held, room.step(0.5)

    room, held, going = asyncio.run(main())
    assert held["hold"] and not going["hold"] and held["game"]["vid"] == VID


def test_the_driver_reorders_and_drops_queued_videos_and_anyone_reacts():
    room, w, host, guest = party()
    a, b, c = "aaaaaaaaaaa", "bbbbbbbbbbb", "ccccccccccc"
    for v in (VID, a, b, c):
        w.on_act(room, guest, "add", v)
    w.on_act(room, guest, "up", c)
    assert [q["vid"] for q in w.queue] == [a, b, c]
    w.on_act(room, host, "up", c)
    w.on_act(room, host, "up", a)
    w.on_act(room, host, "drop", b)
    assert [q["vid"] for q in w.queue] == [a, c]
    w.on_act(room, guest, "emoji", "🔥")
    w.on_act(room, guest, "emoji", "not an emoji")
    fx = w.tick(room, 0.5, 1, 0, "longhaul")
    assert [(f["k"], f["text"], f["id"]) for f in fx if f["k"] == "emoji"] == [("emoji", "🔥", guest.id)]


def test_twitch_channels_and_video_files_queue_like_videos():
    room, w, host, guest = party()
    for v in ("tw:gcn", "url:https://example.com/ride.mp4", "tw:x", "url:http://example.com/a.mp4"):
        w.on_act(room, guest, "add", v)
    assert w.vid == "tw:gcn" and [q["vid"] for q in w.queue] == ["url:https://example.com/ride.mp4"]


def test_a_saved_watch_party_comes_back_as_one():
    from zombie_bus_server.session import Room

    async def main():
        room, ws = await lobby_with(1, "WSAV")
        await room.handle("h0", ws, {"t": "game", "game": "watch"})
        room.start()
        room.task.cancel()
        room.el = 5.0
        await room.handle("h0", ws, {"t": "act", "k": "add", "v": VID})
        return room.to_dict()

    back = Room.from_dict(asyncio.run(main()))
    assert back.game == "watch" and back.mode.vid == VID


def test_the_first_video_can_go_on_during_the_countdown():
    async def main():
        room, ws = await lobby_with(1, "WCNT")
        await room.handle("h0", ws, {"t": "game", "game": "watch"})
        room.start()
        room.task.cancel()
        await room.handle("h0", ws, {"t": "act", "k": "add", "v": VID})
        return room, room.step(0.5)

    room, tick = asyncio.run(main())
    assert room.el < 0 and tick["game"]["vid"] == VID


def test_bots_ride_a_watch_party_to_the_end():
    async def main():
        room, ws = await lobby_with(1, "WBOT")
        await room.handle("h0", ws, {"t": "bots", "n": 3})
        await room.handle("h0", ws, {"t": "game", "game": "watch"})
        room.start()
        room.task.cancel()
        await room.handle("h0", ws, {"t": "act", "k": "add", "v": VID})
        for _ in range(200):
            room.el += 0.5
            tick = room.step(0.5)
        await room.finish()
        return room, tick

    room, tick = asyncio.run(main())
    assert tick["game"]["vid"] == VID and room.summary["mode"] == "watch"
    assert any(a["award"] == "Programme Director" for a in room.summary["awards"])


def test_a_watch_party_swaps_a_bus_run_for_a_steady_workout_and_back():
    async def main():
        room, ws = await lobby_with(1, "WPLN")
        await room.handle("h0", ws, {"t": "game", "game": "watch"})
        watch = room.plan_id
        await room.handle("h0", ws, {"t": "setup", "plan": "ss-2x15"})
        await room.handle("h0", ws, {"t": "game", "game": "bus"})
        bus = room.plan_id
        await room.handle("h0", ws, {"t": "setup", "plan": "bus-quick-30"})
        await room.handle("h0", ws, {"t": "game", "game": "bus"})
        return watch, bus, room.plan_id

    assert asyncio.run(main()) == ("z2-45", "bus-crew-45", "bus-quick-30")
