"""Road rooms: the bus room's lobby, sockets, spectators and snapshots around a `RoadSim`."""

from __future__ import annotations

import asyncio
import time
from dataclasses import asdict
from typing import TYPE_CHECKING

from fastapi import WebSocket

from . import bot_brain, road_bots
from . import config as C
from .modes.road import RULES, RoadSim
from .protocol import Bots, ClientMsg, Data, End, Join, RoadSetup, Share, Start, Watch
from .ride_stats import profile_kg
from .road_route import Road, load_lap, race_route
from .session import Rider, Room

if TYPE_CHECKING:
    from .store import Store


class RoadRoom(Room):
    """A group ride on a route. The host picks the route, laps and options; the server owns the positions."""

    kind = "road"

    def __init__(self, code: str, store: Store | None = None) -> None:
        super().__init__(code, store)
        self.route, self.laps = C.ROAD_DEFAULT_ROUTE, C.ROAD_DEFAULT_LAPS
        self.rev, self.line = False, None  # which way round, and the named finish (None: the start line)
        self.style, self.together, self.drafting, self.game = "social", True, C.DRAFT_DEFAULT, "ride"
        self.share, self.shares = C.HANDICAP_FTP_X, {}  # handicap effort share: the room's and overrides
        self.grade: str | None = None  # the host's pick; None follows the room's suggestion
        self.agg, self.races = C.ROAD_BOT_AGG_DEFAULT, 0
        self.roster: dict[str, dict] = {}  # bot id -> kind, kg, nick, line for this race
        self.brains: dict[str, bot_brain.Brain] = {}
        self.sim: RoadSim | None = None
        self.empty_s = 0.0
        self.plan = {"name": load_lap(self.route).name}  # what the list of open rooms shows

    def kg_of(self, rid: str) -> float:
        """A rider's weight from their stored profile; a bot's from the roster."""
        if rid in self.roster:
            return self.roster[rid]["kg"]
        profile = self.store.get_profile(rid) if self.store else None
        return float((profile or {}).get("weightKg") or C.ROAD_DEFAULT_KG)

    def weight_of(self, rid: str) -> float | None:
        """The weight a rider set (a bot's from its card), or None: no W/kg on the crew cards."""
        return self.roster[rid]["kg"] if rid in self.roster else profile_kg(self.store, rid)

    def lobby_msg(self) -> dict:
        return {
            "t": "lobby",
            "kind": "road",
            "code": self.code,
            "host": self.host,
            "state": self.state,
            "route": self.route,
            "laps": self.laps,
            "rev": self.rev,
            "finish": self.line,
            "distance": Road(self.route, self.laps, self.rev, self.line).distance,
            "style": self.style,
            "together": self.together,
            "draft": self.drafting,
            "game": self.game,
            "share": self.share,
            "grade": road_bots.grade(self),
            "suggest": road_bots.suggest(self),
            "agg": self.agg,
            "riders": [
                {
                    "id": r.id,
                    "name": r.name,
                    "ftp": r.ftp,
                    "kg": self.kg_of(r.id),
                    "weightKg": self.weight_of(r.id),
                    "connected": r.connected,
                    "look": r.look,
                    "bot": r.bot,
                    **{k: self.roster.get(r.id, {}).get(k) for k in ("line", "nick", "kind")},
                    "sim": r.sim,
                    "share": self.shares.get(r.id),
                }
                for r in self.riders.values()
            ],
        }

    def to_dict(self) -> dict:
        return {
            "kind": "road",
            "code": self.code,
            "host": self.host,
            "owner": self.owner,
            "state": self.state,
            "route": self.route,
            "laps": self.laps,
            "rev": self.rev,
            "finish": self.line,
            "style": self.style,
            "together": self.together,
            "draft": self.drafting,
            "game": self.game,
            "share": self.share,
            "shares": self.shares,
            "grade": self.grade,
            "agg": self.agg,
            "races": self.races,
            "roster": self.roster,
            "brains": {rid: asdict(b) for rid, b in self.brains.items()},
            "riders": [r.to_dict() for r in self.riders.values()],
            "sim": self.sim.to_dict() if self.sim else None,
        }

    @classmethod
    def from_dict(cls, d: dict, store: Store | None = None) -> RoadRoom:
        """Rebuilds a room with every rider disconnected. A running ride stays paused until a rider joins."""
        room = cls(d["code"], store)
        room.host, room.state, room.route, room.laps = d["host"], d["state"], d["route"], d["laps"]
        room.owner = d.get("owner", room.host)
        room.rev, room.line = d.get("rev", False), d.get("finish")
        room.style, room.together = d["style"], d["together"]
        room.drafting, room.game = d.get("draft", C.DRAFT_DEFAULT), d.get("game", "ride")
        room.game = room.game if room.game in RULES else "ride"  # a saved room of a game that has gone
        if room.state != "running":  # a saved race lobby from before race courses
            room.route = race_route(room.route, RULES[room.game].race)
        room.plan = {"name": load_lap(room.route).name}
        room.share, room.shares = d.get("share", C.HANDICAP_FTP_X), d.get("shares", {})
        room.grade, room.agg, room.races = (
            d.get("grade"),
            d.get("agg", C.ROAD_BOT_AGG_DEFAULT),
            d.get("races", 0),
        )
        room.roster = d.get("roster", {})
        room.brains = {rid: bot_brain.Brain(**b) for rid, b in d.get("brains", {}).items()}
        room.riders = {x["id"]: Rider.from_dict(x) for x in d["riders"]}
        room.sim = RoadSim.from_dict(d["sim"]) if d["sim"] else None
        room.paused = room.state == "running"
        for r in room.riders.values():
            r.connected = r.bot
        return room

    async def join(self, rid: str, ws: WebSocket, msg: Join) -> None:
        r = self.riders.get(rid)
        if r:
            r.name, r.ftp, r.look = msg.name, msg.ftp, msg.look
        else:
            if len(self.riders) >= C.ROAD_MAX_RIDERS:
                bots = sum(x.bot for x in self.riders.values())
                if self.state == "running" or not bots:
                    await ws.send_json({"t": "error", "msg": "That ride is full. Start another one."})
                    return
                road_bots.set_bots(self, bots - 1)
            r = self.riders[rid] = Rider(rid, msg.name, msg.ftp, "hard", look=msg.look)
            if (share := self.store and self.store.share(rid)) is not None:
                self.shares[rid] = share
            if self.state == "running" and self.sim:  # late: on the back of the group
                self.sim.add(rid, self.kg_of(rid), r.ftp)
        r.note_sim(msg.sim, self.state == "running")
        r.ws, r.connected, r.last_data = ws, True, time.monotonic()
        if self.paused:
            self.paused = False
            self.task = asyncio.create_task(self.run())
        self.owner = self.owner or rid
        if self.host is None or not self.riders[self.host].connected or rid == self.owner:
            self.host = rid
        if self.state != "running":
            road_bots.draw(self)
        await self.lobby()
        if self.state == "done" and self.summary:
            await self.send(r, {"t": "end", "summary": self.summary})

    async def handle(self, rid: str, ws: WebSocket, raw: dict) -> None:
        """Applies one client message."""
        msg = ClientMsg.validate_python(raw)
        if isinstance(msg, Watch):
            return await self.watch(ws)
        if ws in self.watchers:
            return
        if isinstance(msg, Join):
            return await self.join(rid, ws, msg)
        r = self.riders.get(rid)
        if not r:
            return
        if isinstance(msg, Data):
            r.p, r.w, r.cad, r.hr, r.last_data = msg.p, msg.w, msg.cad, msg.hr or None, time.monotonic()
            r.sim = r.sim or msg.sim
        elif not isinstance(msg, RoadSetup | Share | Bots | Start | End):
            return
        elif rid != self.host:
            await self.send(r, {"t": "error", "msg": "Only the host can do that."})
        elif isinstance(msg, RoadSetup) and self.state != "running":
            game = msg.game if msg.game in RULES else self.game
            route = race_route(msg.route, RULES[game].race)
            try:
                lap = load_lap(route)
            except KeyError:
                return await self.send(r, {"t": "error", "msg": f"Unknown route {msg.route}"})
            self.route, self.laps, self.game = route, max(1, min(lap.laps_max(), msg.laps)), game
            road = Road(route, self.laps, msg.rev, msg.finish)  # drops a way round or finish it lacks
            self.rev, self.line = road.lap.rev, road.finish
            self.style, self.state, self.plan = msg.style, "lobby", {"name": lap.name}
            self.together = msg.style == "social" if msg.together is None else msg.together
            self.drafting = msg.draft or (C.DRAFT_RACE_DEFAULT if RULES[self.game].race else self.drafting)
            self.together = self.together and not RULES[self.game].race
            await self.lobby()
        elif isinstance(msg, Share) and self.state != "running":
            self.set_share(msg.id, msg.share)
            await self.lobby()
        elif isinstance(msg, Bots) and self.state != "running":
            self.grade, self.agg = msg.grade or self.grade, msg.agg or self.agg
            road_bots.set_bots(self, msg.n)
            await self.lobby()
        elif isinstance(msg, Start) and self.state != "running":
            self.start()
            await self.lobby()
        elif isinstance(msg, End) and self.state == "running":
            await self.finish()

    def set_share(self, rid: str | None, share: float | None) -> None:
        """The room's handicap share, or a human's override (remembered for their next race)."""
        if rid is None:
            self.share = share or C.HANDICAP_FTP_X
        elif rid in self.riders and not self.riders[rid].bot:
            if share is None:
                self.shares.pop(rid, None)
            else:
                self.shares[rid] = share
            if self.store:
                self.store.set_share(rid, share)

    def start(self) -> None:
        road_bots.draw(self)
        self.brains = road_bots.brains(self)
        self.sim = RoadSim(
            self.route, self.laps, self.together, self.game, self.drafting, rev=self.rev, finish=self.line
        )
        if self.game == "handicap":
            self.sim.rules.share, self.sim.rules.shares = self.share, dict(self.shares)
        for r in self.riders.values():
            self.sim.add(r.id, self.kg_of(r.id), r.ftp, r.bot)
        self.sim.grid([r.id for r in self.humans()])
        self.state, self.summary, self.empty_s = "running", None, 0.0
        self.task = asyncio.create_task(self.run())

    async def run(self) -> None:
        dt, n, fx = 1 / C.ROAD_TICK_HZ, 0, []
        # A sped-up (test) server still sends ticks at the real tick rate, the effects of the skipped ones
        # carried on: pages flooded at 20x fall behind and stop sending their power.
        every = max(1, round(C.TIME_SCALE))
        while self.state == "running" and self.sim:
            await asyncio.sleep(dt / C.TIME_SCALE)
            tick = self.step(dt)
            n, fx = n + 1, fx + tick["fx"]
            self.empty_s = 0.0 if any(r.connected for r in self.humans()) else self.empty_s + dt
            if self.sim.rules.over(self.sim) or self.empty_s > C.ROAD_ABANDON_S:
                await self.broadcast(tick | {"fx": fx})
                await self.finish()
                return
            if n % every == 0:
                await self.broadcast(tick | {"fx": fx})
                fx = []
            if time.monotonic() - self.saved_at >= C.SNAPSHOT_S:
                self.save()

    def step(self, dt: float) -> dict:
        """Feeds the riders' latest power to the sim, advances it one tick and returns the tick message."""
        sim, now = self.sim, time.monotonic()
        assert sim
        bot_brain.drive(sim, self.brains, dt)
        for r in self.riders.values():
            m = sim.movers[r.id]
            if r.bot and r.id in self.brains:
                r.p = r.w = m.p
                continue
            # A dropped rider rides on at their 3 s power for a blip, so a short Wi-Fi drop costs nothing.
            fresh = r.bot or now - r.last_data <= (C.STALE_DATA_S if r.connected else C.ROAD_BLIP_S)
            p = r.p if r.connected else r.w
            m.p, m.cad, m.hr, m.here = (p if fresh else 0.0), (r.cad if fresh else 0.0), r.hr, r.connected
        fx = sim.step(dt)
        return {
            "t": "tick",
            "kind": "road",
            "el": round(sim.el, 2),
            "riders": sim.riders(),
            "game": sim.rules.state(sim),
            "fx": fx,
        }

    async def finish(self) -> None:
        self.state = "done"
        if self.task and self.task is not asyncio.current_task():
            self.task.cancel()
        sim, lap = self.sim, load_lap(self.route)
        assert sim
        rows = [
            {**x, "name": self.riders[x["id"]].name, **({"test": True} if self.riders[x["id"]].sim else {})}
            for x in sim.rules.results(sim)
        ]
        self.summary = {
            **sim.rules.extra(sim, rows),
            "kind": "road",
            "game": self.game,
            "route": self.route,
            "name": lap.name,
            "laps": self.laps,
            "rev": self.rev,
            "finish": self.line,
            "distance": sim.road.distance,
            "secs": round(max(0.0, sim.el)),
            "style": self.style,
            "together": self.together,
            "grade": road_bots.grade(self) if any(r.bot for r in self.riders.values()) else None,
            "riders": rows,
        }
        self.races += 1
        road_bots.draw(self)  # a new field for the next race
        await self.broadcast({"t": "end", "summary": self.summary})
        await self.lobby()
