# Protocol

Source of truth for client ↔ server messages. Python: `server/src/zombie_bus_server/protocol.py`.
TypeScript: `client/src/net/protocol.ts`. Keep all three in step.

## REST

| Method | Path | Body / result |
| --- | --- | --- |
| GET | `/api/ladder?season=2026-Q4` | Season ladder from Zombie Bus results only: top runs, rider standings and titles. Season defaults to the current quarter |
| GET | `/api/health` | → `{ok: true}` (no auth) |
| GET | `/api/riders` | → `[{id, name}]` (admins also get `username`); logged-in riders only, the login page lists nobody |
| POST | `/api/login` | `{username, password}` (`name` still accepted for `username`) → `{token, id, name, mustChange}`; username in any case; 401 "Wrong username or password" if either is wrong, 429 with a wait message after 5 wrong for that name in 10 min. The first password is the name, case-insensitive; `mustChange` is true until the rider sets their own. |
| GET | `/api/me` | → `{id, name, admin, mustChange, username}`; `admin` is true for ids in `config.ADMINS`. While `mustChange`, every other logged-in endpoint answers 403 "Set your password first" and the WebSocket only lets them watch. |
| POST | `/api/riders` | `{name, password?}` → `{id, name}`; admin only. Password defaults to the name. 409 if the name exists. |
| POST | `/api/riders/{id}/password` | `{password, current?}`; the rider themselves only. 8+ characters, not their name; `current` is needed unless they are still on the default. |
| POST | `/api/riders/{id}/username` | `{username}` → `{ok, username}`; the rider themselves or an admin. 3 to 24 letters, numbers, spaces, - and _ (400); 409 if another rider has it in any case. Id and shown name unchanged. |
| POST | `/api/riders/{id}/reset` | Admin only: the password goes back to the username and the rider must set their own at next login. |
| DELETE | `/api/riders/{id}` | Admin only; not yourself. Removes the login and tokens; the profile and rides stay. |
| GET | `/api/profile/{id}` | Profile JSON, 404 if unknown |
| PUT | `/api/profile/{id}` | Profile JSON (newer `updated` wins); 403 unless `id` is your own |
| POST | `/api/rides` | `{summary}` → `{ok, saved}`: ride summary from the client, stored for the logged-in rider. The client adds `crew: true` for bus rides. A ride the rider already has with the same start time (`summary.record.date`) is ignored and `saved` is false, so a queued ride can be sent again safely. |
| GET | `/api/rides` | → the caller's rides, newest first: `[{id, date, plan, secs, avgPower, np, tss, kj, compliance, crew, route, distance}]`. Fields missing from older rides are null; `crew` is false. `route` (a route id) and `distance` (m) are set on free and group rides. |
| GET | `/api/rides/{n}` | → the full stored summary (per-second arrays included); 404 unless it is your ride |
| DELETE | `/api/rides/{n}` | Removes one of your rides; 404 unless it is yours. The profile is not touched. |
| POST | `/api/efforts` | `{efforts: [{route, segment, secs, watts, wkg, date, rideDate?, trace?}]}` → `{saved}`: segment efforts for the logged-in rider. `segment` is `<route>:<kind>:<start m>`; `date` is when the effort finished and `rideDate` the start of its ride. Repeats (same rider, segment and `date`) are ignored, so a retried sync is safe. `trace` is metres from the segment's start every 5 s (the effort's pace); only a rider's best per segment keeps it. 422 on a bad value. |
| GET | `/api/efforts?route=ID` | → `{mine: {segment: {segment, route, secs, watts, wkg, date, ride, count, trace}}, crew: {segment: [{id, name, secs, watts, wkg, date, ride}]}}`: the caller's best on each segment of the route and each segment's leaderboard, read before a ride. The first two rows of each leaderboard also carry `trace` |
| GET | `/api/efforts/mine` | → the caller's best on every segment they have ridden: `[{segment, route, secs, watts, wkg, date, ride, count}]` |
| GET | `/api/segments/{segment}/leaderboard?by=time\|wkg` | → each rider's best effort, fastest first (or highest W/kg first), at most 10: `[{id, name, secs, watts, wkg, date, ride}]`. `ride` is the id of the ride it came from, or null |
| GET | `/api/segments/{segment}/ghost/{rider}` | → that rider's best traced effort `{id, name, secs, watts, wkg, date, ride, trace}`; 404 if none |
| POST | `/api/rooms` | Optional `{kind: 'bus' \| 'road'}` (default `bus`) → `{code}`: new 4-letter room code |
| GET | `/api/rooms` | → open rooms `[{code, kind, state, plan, host, riders: [names]}]`; for a road room `plan` is the route's name |
| POST | `/api/presence` | Heartbeat while riding (every `CFG.presence.beatMs`): `{ride, code?, watts?, secs, sim?}`. `ride` is what the rider is on ("Sweet Spot 2x20", "Free ride · Mount Coot-tha"); `code` is the room of a group ride, and while that room lives the server names the ride from it. Kept in memory only, dropped `PRESENCE_TTL_S` after the last beat |
| DELETE | `/api/presence` | The rider has stopped riding |
| GET | `/api/presence` | → riding now `[{id, name, ride, code, watts, secs, sim}]`, longest ride first; `secs` counts on since the last beat |
| GET | `/api/plans` | → `[{id, name, desc, secs}]` |
| GET | `/api/intervals` | → `{connected, athlete, name, auto}`: the caller's intervals.icu connection, never the key |
| POST | `/api/intervals/connect` | `{key}` (a personal API key) → status. The server checks it with intervals.icu (`GET /api/v1/athlete/0`, Basic auth `API_KEY`) and keeps it; 422 if refused, 502 if unreachable |
| PUT | `/api/intervals/auto` | `{on}` → status; 409 unless connected |
| POST | `/api/intervals/disconnect` | → status; the key is deleted |
| GET | `/api/intervals/athlete` | → `{ftp, weight}` from intervals.icu (cycling FTP, the indoor one if set; kg); either may be null. 409 unless connected |
| GET | `/api/intervals/planned` | → `{workouts: [{id, date, name, zwo}]}`: the caller's planned Ride and VirtualRide workouts with structured steps, from yesterday to three days ahead (`GET /api/v1/athlete/{id}/events?category=WORKOUT`, then each one's `events/{id}/download.zwo`). The client picks its own today and imports the .zwo. `[]` when not connected; cached five minutes; 409 if the key is refused, 502 if unreachable |
| GET | `/api/intervals/rides` | → `{connected, rides: {n: {status, activity, error}}}`; status `queued`, `done` or `failed` |
| POST | `/api/intervals/upload/{n}` | `{fit (base64), auto?}` → the job. Same rules as Strava's upload: 404 unless your ride, 409 unless connected, 422 for a test (simulator) or under-30 s ride, 409 for `auto` on a "Don't post" ride. A ride already queued or done is left alone |

Every endpoint except health, riders and login needs `Authorization: Bearer <token>` (401 otherwise). Riders are seeded from `config.SEED_USERS`; the rider id is the lower-case name. Security is deliberately light (friends only, Tailscale).

## WebSocket `/ws/{code}?token={token}`

The token identifies the rider. A bad token or unknown code gets an `error` message and the socket closes.

All messages are JSON objects with a `t` field. Times are seconds of session time.

### Client → server

| t | Fields | Notes |
| --- | --- | --- |
| `join` | `name, ftp, tier, look` | First message. `look` is `{body}`: the rider's body from the character creator as a string (`1-50-45-…`: a version, then one whole number per option of `content/avatar.json`); the server clamps each value to its range and drops a `body` it does not understand, and a look without one shows the rider's default body. Any other key (an old client's Garage `hat`, `outfit`, `bike`, `horn`, `paint`, `bullbar`, `spikes`) is dropped, so lobbies carry only `body`. Same `id` reconnecting reclaims the slot. |
| `watch` | | First message instead of `join`: a TV / second-screen spectator. No seat, not counted in `MAX_RIDERS`, not in `/api/rooms`, never keeps a room alive. Gets the same `lobby`, `tick` and `end` messages (and `end` straight away if the ride is done). Every other message from a spectator socket is ignored. The same account may ride on one socket and watch on another. |
| `setup` | `plan` | Host only, lobby only. The plan runs as written. |
| `bots` | `n` | Host only, lobby only. Sets the number of bot riders (0..29), capped so humans + bots fit the 6 seats. A human joining a full bus takes a bot's seat. |
| `difficulty` | `level` | Host only, not while running. `easy`, `normal`, `hard` or `nightmare`. |
| `start` | | Host only. 5 s countdown (negative `el`). |
| `tier` | `tier` | Rider changes own tier. |
| `data` | `p, w, cad, s` | 2 Hz. Instant power, 3 s power, cadence, compliance (0..1 or null). |
| `sprint` | `blk, dur, avg, pct, grade, combo` | Sent once when a sprint block ends; graded client-side. |
| `ready` | `on` | A guest in the lobby is ready (or not). The lobby carries `ready` per rider (bots always true); every ride starts everyone unready. |
| `end` | | Host only: finish the ride now. |

### Server → client

| t | Fields |
| --- | --- |
| `lobby` | `code, host, difficulty, state ('lobby'/'running'/'done'), plan (expanded Plan), riders: [{id, name, tier, ftp, connected, look, bot, erg, titles, ready}], mutator`; `bot` is true for NPC riders (always `connected`, never host, hidden from `/api/rooms`); `titles` are held titles (`config.TITLES`) such as "🔨 Roadblock MVP"; `mutator` is this week's twist `{id, name, desc, ...}` or null. The crew game's `end` summary carries `titles`: lines like "Kat takes 🔨 Roadblock MVP from Dazza". |
| `tick` | `el, i, bel, ev, riders: {id: {name, tier, tgt, w, cad, s, st}}, bus, fx, load` |
| `end` | `summary` (GroupSummary, see `client/src/ui/results.ts`) |
| `error` | `msg` |

`data` also carries `hr` (bpm or null) and `hrp` (bpm / the rider's max heart rate, or null). Each rider in a tick has the same two fields.

`join` and `data` (bus and road rooms alike) may carry `sim: true`: the rider is on the simulated trainer, a test rider. In the lobby the join's value is the trainer now; once riding it only sticks. Lobby riders carry `sim`, and the `end` summary marks a test rider's row `test: true`. Test riders count for nothing: the ladder, crew best, campaign, titles and Discord see the result without them, and nothing at all when no real rider rode. A saved ride (`POST /api/rides`) carries `test: true` when the simulator was used; it is kept but counted nowhere.

When the host drops out (bus and road rooms alike) the next connected rider takes over; the rider who made the room takes it back when they rejoin.

### Dropping out and rejoining (every room kind)

- **The seat.** In the lobby a dropped rider's seat is freed (they just join again). Once the ride is running the seat is kept until the ride ends, whatever the room (Zombie Bus, Watch Party, group ride, every race): a `join` on a new socket with the same token takes it back, with the ride so far (stats, falls, score, road position, laps, points, finish). The newer socket wins; the old one's close is ignored. A running room is saved every `SNAPSHOT_S` and restored after a server restart, paused until a rider joins (`ROOM_RESUME_MAX_AGE_S`).
- **While away.** Lobby riders carry `connected: false`. On the bus a dropped rider is a `spectator` (never falls, never scores) until power comes back. On the road the rider's last 3 s power (`w`) keeps them riding for `ROAD_BLIP_S` (15 s, a Wi-Fi blip) after their last `data`, then they coast to a stop (`st: 'away'`); they come back where they stopped, behind the group, never on the line or the back of the bunch, and not as a late joiner.
- **The end waits.** A road ride or race counts a dropped human as still in it for `ROAD_SEAT_HOLD_S` (5 min): it does not end because every human left is home (or because the only human dropped) until that has passed. A rider who never comes back stays in the results with the distance they rode.
- **`GET /api/rooms`** lists a running ride to its own riders even while nobody is connected, so the home screen's Rejoin card can offer it.
- **Client.** The room socket reconnects by itself (1 s, doubling to 10 s; at once when the browser says it is back online) and sends `join` again on every open. A small "Reconnecting…" pill shows meanwhile; the ride screen stays up and keeps recording. While riding, a socket that has heard nothing for 8 s (a laptop back from sleep) is replaced. A bus rider's ERG holds the last target for 20 s, then eases to 50% FTP until ticks come back (sprints never get a target). A group rider rides on from their own power and is put back on the server's line by the first tick (a jump back if the server has them well behind). The room code is remembered on the device for 6 h from the last (re)connect; after a reload, the home screen's Rejoin card puts the rider straight back into the running ride (one tap, plus the trainer). Each ride's recording is snapshotted every 5 s (`cranky.bus.<rider>.<code>`, `cranky.road.<rider>.<code>`) and carries on after the reload. If the server answers "No bus with code …" mid-ride (the room could not be brought back) the ride ends on the device and is saved as usual.

The crew games are Zombie Bus and Watch Party (the others went on 17/11/2026); the lobby carries `game: 'bus' | 'watch'`. The host's `{t:'game', game}` switches it outside a ride; any other id gets `error` "That game has gone. Zombie Bus is the crew game now." and the room keeps its game. A saved room of a game that has gone comes back as an empty bus lobby.

Watch Party (`game: 'watch'`): the driver's workout, no horde, mutator, trophies or campaign, and not on the ladder. The tick's `bus` is neutral and `game` is `{g: 'watch', vid, title, playing, pos, at, queue: [{vid, title, by}]}`: the video is `pos` seconds in at ride time `at`. `vid` is a YouTube id, `tw:<channel>` (Twitch) or `url:https://…` (a video file). `hold` is true while the driver has paused: the room's clock stops. Acts (allowed from the countdown on): anyone `add` (a source; the first plays, the rest queue, 20 at most), `title` (`"<vid>\t<title>"`, a player naming what it loaded), `emoji` (one of `config.WATCH_EMOJI`); the driver only `play`, `pause`, `seek` (± seconds, 600 at most), `next`, `up` and `drop` (a queued `vid`). The summary is `mode: 'watch'` with the crew score (mean compliance) and On the Couch and Programme Director awards.

`tick.load` is what the targets of riders still on the bus are multiplied by while others have fallen off (1 when nobody has). `tick.i` is -1 during the countdown. `tgt` is the rider's target watts or null (ERG off).

`tick.stats` (from 2026-11-14; absent on the ticks in between and from older servers, and clients that do not know it ignore it) is each rider's ride so far, sent on the ride's whole seconds only: `{"<id>": {"ftp": 250, "kg": 72.5, "avg": 182, "np": 196, "on": 0.81, "kj": 412.3, "falls": 1}}`. The server works it out from the `p` it receives (average, NP over a rolling 30 s, kJ), the scored time on target (`on`, null before any) and its own fall count; `kg` comes from the rider's stored profile, null when they have not set a weight. Spectators are not sampled.
`st` is `riding`, `fell` or `spectator`. `ev` is `warmup`, `longhaul`, `rampup`, `surge`, `roadblock`,
`servo` or `cooldown`.

`bus`: `{speed (m/s), dist (m), armour (0..100), gap (m), sync (bool), tune (bool), rb (0..1 roadblock progress or null), combo, nitro (0..1 charge), boost (bool), streak (0..1 progress to the next streak reward), next (`drop`, `airstrike` or `gunship`), gunship (bool, gunship up)}`.

`fx`: list of `{k, text?, id?}`, one-shot effects since the last tick. `k` is one of
`drop, airstrike, gunship, nitro, challenge, challenge_won, challenge_lost, hit, grab, shake, smash, crash, fell, hauled, sprint, tune, slowmo, roadblock, servo, surge, longhaul`. `roadblock`, `servo`, `surge` and `longhaul` mark event starts.

## Road rooms (group free ride)

A room made with `{kind: 'road'}` is a ride on a bundled route. The server owns every rider's position; the
client sends what the trainer measures and draws what the server says. Same socket, same `join`, `watch`,
`bots`, `start`, `end` and `error` messages as a bus room. Every `lobby` message carries `kind` (`bus` or
`road`), so a client that joined the wrong sort of room by code can say so.

### Client → server

| t | Fields | Notes |
| --- | --- | --- |
| `join` | `name, ftp, tier, look` | As the bus (`tier` is ignored). The rider's weight comes from their stored profile (`weightKg`, default 75). Joining a ride that is already running puts the rider on the back of the group; the same id joining again takes its old place on the road back. |
| `road` | `route, laps, style, together?, draft?, game?, rev?, finish?` | Host only, not while running. `route` is a pack id from `content/routes`; `laps` is clamped to 1 unless the route is a circuit; `style` is `social` or `race`; `together` (the keep-together band) defaults to on for social and off for race, and is always off in a race game; `game` is the rule set (`ride`, `race`, `crit`, `handicap`; left out keeps the room's); `rev` (default false) rides a baked route the other way round (a rough route stays forward); `finish` names one of the route's finish lines for that direction (pack 2.5 `finishes`; unknown or left out is the main (first) one, or the start line when the route has none). |
| `share` | `id, share` | Host only, not while running. Handicap effort share of FTP, 0.6 to 1.0: `id` null sets the room's (null `share` puts back 0.85); a human's `id` sets their override, remembered by the server for their next ride (null clears it). Bots ride the room's. |
| `bots` | `n, grade?, agg?` | Host only, not while running. 0..29 road bots; humans + bots fit the 30 places. `grade` (`E`, `D`, `C`, `B`, `A`: Easy to Racer) sets how strong they are and sticks for the room; left out, the room keeps its pick, or follows `suggest` if the host never picked. `agg` (`calm`, `balanced`, `aggressive`, `chaos`) sets how often they attack; left out keeps the room's. |
| `data` | `p, w, cad, hr?` | About 2 Hz. Instant power, 3 s power, cadence, heart rate. No data for 3 s reads as zero power: the rider coasts to a stop and the ride goes on. |
| `start` / `end` | | Host only. `start` begins a 10 s countdown with everyone on a grid behind the line (rows of four, 2 m apart, people in front; a handicap starts everyone on the line); `end` finishes the ride now. |

### Server → client

| t | Fields |
| --- | --- |
| `lobby` | `kind: 'road', code, host, state, route, laps, rev, finish, distance (m, all laps to the finish), style, together, draft, game, share, grade, suggest, agg, riders: [{id, name, ftp, kg, connected, look, bot, line, nick, kind, share}]`; `grade` is the bots' grade, `suggest` the grade that fits the room's median FTP W/kg, `agg` their aggressiveness. `line`, `nick` and `kind` (`sprinter`, `puncher`, `allrounder`, `rouleur`, `climber`, `domestique`) describe a bot and are null for people; bots get a new name and weight every race |
| `tick` | `kind: 'road', el, riders: {id: {d, v, w, cad, hr, lane, draft, band, st, fin}}, game, fx`; 4 Hz |
| `end` | `summary: {kind: 'road', game, route, name, laps, rev, finish, distance, secs, style, together, podium?, award?, riders: [{id, name, bot, place, time, dist, late, avgPower, wkg, saved, gap?, pts?, line?, prime?, head?}]}` |

`el` is ride seconds, negative during the countdown. Per rider: `d` metres along the whole ride (all laps),
`v` ground speed in m/s (the keep-together band included), `lane` metres right of the centre line, `draft` the
drag multiplier (1 is clean air, 0.73 is a 27% saving), `band` the keep-together scale on distance covered
(1 when off), `st` one of `riding`, `stopped`, `away` (socket gone) or `finished`, `fin` the rider's time in
seconds once finished. `game` is the rule set's own state (null for a plain ride). `fx` is a list of
`{k, id, text}`: `finish` (`text` the finishing place) and, in races, `bell` (`text` the banner, e.g. `LAST LAP`;
`id` null) and `points` (`id` scored `text`, e.g. `+5`).

The games are `ride`, `race`, `points`, `crit` and `handicap`. A `road` message naming any other game (an old
client's `chaingang`, gone) keeps the room's game; a room saved mid-way through one restores as a plain ride.
Races (`game` other than `ride`): the tick's `game` is `{kind, lap, laps}` (`lap` the leader's lap); a points
race adds `pts: {id: points}`. The summary adds `podium` (ids of the first three across the line) and each row's
`gap` (seconds behind the winner, null for a rider who did not finish). A points race scores a sprint at every
finish line once a lap (5, 3, 2 and 1 to the first four, double on the last lap) with a `bell` 400 m before each
(`SPRINT n · POINTS`, `FINAL SPRINT · DOUBLE POINTS`); its rows are by points (ties to the better finish) with
`pts` and `line` (place across the line), and the summary has `award: {kind: 'points', id}` for the points
winner (null if nobody scored). A crit's tick `game` adds
`prime` (the lap whose line is the prime) and `primeBy` (who took it, null before); its bells are `PRIME NEXT LAP`
as the leader starts the prime lap and `PRIME!` (with `id` the winner) at the line; its rows carry `prime` (true
for the winner) and the summary `award: {kind: 'prime', id}`. A handicap's lobby has `share` (the room's effort share) and each rider's `share` (the host's override, null for the room's); each starter's ride time is estimated at their share of FTP. Its tick `game` adds `starts: {id: s}`,
the ride clock second each starter rolls off (slowest at 0, the scratch rider last); a rider is held at the line
(`st` `stopped`, `d` 0) until then. Its rows are in finish order, `gap` is seconds behind the first across the
line, `time` is from the rider's own start and `head` is their head start on the scratch rider (null for a late
joiner). A race ends once every human present is home and three riders (or everyone)
have finished, or 3 min after the first rider home.

**Way round and finish.** Every `d` in a reversed ride counts from the start going the other way (the pack's
`length − d` forward). A ride with a `finish` ends on its last lap at that line: `distance` is `(laps − 1) × lap`
plus the line's metres into the lap the way ridden (pack `d_m` forward, `length − d_m` in reverse; a line on the
start is a whole lap). A points race's sprints and a crit's prime are at that finish line on every lap, so a
hill-top finish puts every sprint on the crest; the lap bells stay on the start line.

Results: `time` is null for a rider who did not finish; `dist` is what they rode; `late` marks a late joiner
(ranked after everyone who rode the whole way); `saved` is the average watts drafting saved them.

A road tick never carries a power target (`tgt`): the trainer only ever gets a gradient from the rider's own
position, through `ErgController.setGrade`.

## Drafting (road rooms)
- The host's `road` message can carry `draft: 'off' | 'realistic' | 'strong'` (left out keeps the room's level, strong by default). The road lobby carries `draft`.

## Crew game input (bus rooms)
- Client `{t: 'act', k, v?}`: a rider's input to the bus (an emoji, the servo's route vote). `k` is up to 24 of `a-z0-9_`; `v` is a boolean, a number, a string of up to 300 characters or absent. Dropped outside a running ride, during the countdown and past 8 in 4 s per rider.
- Tick riders carry `ask`: the bus's question to that rider right now, or null. `{k, title, sub?, opts: [{v, label, icon?, sub?, off?}], left?, v?}`: `left` is seconds to answer, `v` their answer so far, `off` an option they cannot pick. The rider answers with `{t: 'act', k, v}` using the question's `k` and an option's `v` (always a string).

## ERG or gears (bus rooms)
- Client `{t: 'erg', on}` at any time: this rider's trainer mode (ERG, or ERG off on virtual gears). Lobby riders and tick riders carry `erg` (default true).
- Host `{t: 'trainers', mode: 'choose' | 'erg' | 'gears'}` before the start: the ride's trainer mode, in the lobby as `trainers`. Unless it is `choose`, every rider's `erg` follows it.

## Downloads
- `PUT /api/rides/files/<name>` (logged in; body is the file, a .fit, .json or .png up to 8 MB) returns `{"url": "/api/rides/files/<key>/<name>"}`.
- `GET /api/rides/files/<key>/<name>` (no login) serves it as an attachment for 10 minutes; `?inline=1` serves it inline.

## Bus rooms, more
- `GET /api/rooms/{code}`: `{code, kind, state}` for a ride that exists (any case), 404 otherwise. The home screen checks a typed code with it before asking for a trainer.
- Crew ride summaries carry `crewBest`: the crew's best score in that game before this ride (null the first time). The server keeps one best per game (`bests` table; rows for games that have gone stay, unread).
- Old saved rides may carry `group.mode` of a game that has gone (`madness`, `ambo`, `date`, `climate`, `last`, `ttt`, `quiz`, `galley`, `hunt`). History, results, postcards and the Strava post show the game's name and the plain numbers for them. A `sash` in a look (Climate Lawsuit's, now gone) is dropped on join.
