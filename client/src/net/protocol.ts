import type { DraftLevel } from '../core/physics'
// Mirrors docs/protocol.md and server/src/zombie_bus_server/protocol.py.
import type { GroupSummary } from '../ui/results'
import type { Look } from '../core/body'
import type { Grade, Plan, Tier } from '../types'

export type TrainerMode = 'erg' | 'gears' | 'choose'
export type Difficulty = 'easy' | 'normal' | 'hard' | 'nightmare'
export type Game = 'bus' | 'watch'

export type ClientMsg =
  | { t: 'join'; name: string; ftp: number; tier: Tier; look: Look; sim?: boolean }
  | { t: 'watch' }
  | { t: 'setup'; plan: string }
  | { t: 'bots'; n: number; grade?: BotGrade; agg?: BotAgg }
  | { t: 'share'; id: string | null; share: number | null }
  | { t: 'difficulty'; level: Difficulty }
  | { t: 'game'; game: Game }
  | { t: 'start' }
  | { t: 'end' }
  | { t: 'tier'; tier: Tier }
  | {
      t: 'road'
      route: string
      laps: number
      style: RoadStyle
      together?: boolean
      draft?: DraftLevel
      game?: RoadGame
      /** A baked route the other way round, and a named finish (pack 2.5; null: the start line). */
      rev?: boolean
      finish?: string | null
    }
  | {
      t: 'data'
      p: number
      w: number
      cad: number
      s?: number | null
      hr: number | null
      hrp?: number | null
      /** The simulator was used at some point this ride: a test rider. */
      sim?: boolean
    }
  | { t: 'ready'; on: boolean }
  | { t: 'campaign'; on: boolean }
  | { t: 'erg'; on: boolean }
  | { t: 'act'; k: string; v?: string | number | boolean | null }
  | { t: 'trainers'; mode: TrainerMode }
  | { t: 'sprint'; blk: number; dur: number; avg: number; pct: number; grade: Grade; combo: number }

export interface LobbyRider {
  id: string
  name: string
  tier: Tier
  ftp: number
  connected: boolean
  look: Look
  bot?: boolean
  /** On the simulated trainer: a test rider whose ride counts for nothing. */
  sim?: boolean
  /** ERG holds this rider's target; false means they ride on virtual gears. */
  erg?: boolean
  /** Held titles, from awards, until someone takes them ("🔨 Roadblock MVP"). */
  titles?: string[]
  /** Said they are ready in the lobby (bots always are). */
  ready?: boolean
}
export interface Lobby {
  /** Bus rooms on a campaign ride: the leg it is and the armour it starts on. */
  campaign?: {
    leg: number
    of: number
    from: string
    to: string
    armour: number
    stops: string[]
    trips: number
  } | null
  /** Bus rooms: every LEGEND sprint the crew has ever ridden on the bus (trophies on the roof). */
  trophies?: number
  t: 'lobby'
  /** `road` means this code is a group ride and the message is really a RoadLobby: hand over to that flow. */
  kind?: 'bus' | 'road'
  code: string
  host: string
  state: 'lobby' | 'running' | 'done'
  plan: Plan
  difficulty: Difficulty
  /** The host's pick for the ride: everyone on ERG, everyone on gears, or each rider chooses. */
  trainers?: TrainerMode
  game?: Game
  mutator: { id: string; name: string; desc: string } | null
  riders: LobbyRider[]
}
/** A crew game's question to one rider; answered with `{t: 'act', k, v}`. `v` is their answer so far. */
export interface Ask {
  k: string
  title: string
  sub?: string | null
  opts: { v: string; label: string; icon?: string | null; sub?: string | null; off?: boolean }[]
  left?: number | null
  v?: string | null
}
export interface RiderTick {
  ask?: Ask | null
  name: string
  tier: Tier
  tgt: number | null
  w: number
  cad: number
  s: number | null
  st: 'riding' | 'fell' | 'spectator'
  /** Heart rate in bpm, and as a fraction of the rider's max (null without a strap or a max). */
  hr?: number | null
  hrp?: number | null
  erg?: boolean
}
export interface BusState {
  speed: number
  dist: number
  armour: number
  gap: number
  sync: boolean
  tune: boolean
  rb: number | null
  combo: number
  /** The ride's weather: rain hurts more, dust hides the gap, a night run is dark. */
  weather?: 'clear' | 'rain' | 'dust' | 'night'
  /** The boss fight while it is on: its name and the share of its health left. */
  boss?: { name: string; left: number } | null
  /** The zombie type this event brings and what beats it ("🏃 RUNNERS: keep your cadence over 85"). */
  zed?: string | null
  /** Crew roles: each rider's role, what fires it and seconds until it is ready again. */
  roles?: Record<string, { role: string; tip: string; cd: number }>
  nitro: number
  boost: boolean
  /** 0..1 progress of the clean-riding streak towards `next`. */
  streak: number
  next: 'drop' | 'airstrike' | 'gunship'
  gunship: boolean
}
export interface Fx {
  k: string
  text?: string | null
  id?: string | null
}
export interface Tick {
  t: 'tick'
  el: number
  i: number
  bel: number
  ev: string
  riders: Record<string, RiderTick>
  bus: BusState
  fx: Fx[]
  /** Targets of riders still on the bus are multiplied by this while others have fallen off (1 when none). */
  load?: number
  /** Each rider's ride so far, at most once a second (absent on the ticks in between, and from older servers). */
  stats?: Record<string, RideStats>
  /** The crew game's own state: a watch party's video and queue. */
  game?: WatchState | null
  /** The game has stopped the clock (a watch party paused by its driver): the workout waits. */
  hold?: boolean
}
/** Watch party state (`tick.game`): the room's video is `pos` seconds in at ride time `at`. */
export interface WatchState {
  g: 'watch'
  vid: string | null
  title: string | null
  playing: boolean
  pos: number
  at: number
  /** Videos waiting their turn, with who added them. */
  queue: { vid: string; title: string | null; by: string }[]
}
/** A rider's ride so far, worked out on the server from the power it has received. */
export interface RideStats {
  ftp: number
  /** Kilograms, or null when the rider has not set a weight. */
  kg: number | null
  /** Average and normalised watts, the share of scored time on target (null before any), kJ and falls. */
  avg: number
  np: number
  on: number | null
  kj: number
  falls: number
}

/** Road rooms (group free ride): see "Road rooms" in docs/protocol.md. */
export type RoadStyle = 'social' | 'race'
/** The road layer's rule sets (the server's `RULES`). */
export type RoadGame = 'ride' | 'race' | 'points' | 'crit' | 'handicap'
/** A race's tick `game`: the leader's lap and, in a points race, everyone's points. */
export interface RaceState {
  kind: RoadGame
  lap: number
  laps: number
  pts?: Record<string, number>
  /** Crit: the lap whose line is the prime, and who took it. */
  prime?: number
  primeBy?: string | null
  /** Handicap: when each starter rolls off, in seconds of the ride clock (the slowest at 0). */
  starts?: Record<string, number>
}
export interface RoadLobbyRider {
  id: string
  name: string
  ftp: number
  kg: number
  /** The weight the rider set (null if none; `kg` falls back to a default for the physics). From 2026-11-14. */
  weightKg?: number | null
  connected: boolean
  look: Look
  bot: boolean
  /** On the simulated trainer: a test rider whose ride counts for nothing. */
  sim?: boolean
  /** A bot's one-line character, nickname and archetype (null for people). */
  line: string | null
  nick?: string | null
  kind?: BotKind | null
  /** Handicap: the host's effort share for this rider (null: the room's). */
  share?: number | null
}
export interface RoadLobby {
  t: 'lobby'
  kind: 'road'
  code: string
  host: string
  state: 'lobby' | 'running' | 'done'
  route: string
  laps: number
  /** Which way round (a baked route in reverse) and the named finish, on the last lap (null: the start line). */
  rev?: boolean
  finish?: string | null
  /** Metres, all laps, to the finish. */
  distance: number
  style: RoadStyle
  together: boolean
  /** The host's drafting level for the ride. */
  draft?: DraftLevel
  game?: RoadGame
  /** Handicap: the room's effort share of FTP that sets the start gaps. */
  share?: number
  /** The bots' grade (the host's pick, else `suggest`, from the room's median W/kg) and aggressiveness. */
  grade?: BotGrade
  suggest?: BotGrade
  agg?: BotAgg
  riders: RoadLobbyRider[]
}
export type BotGrade = 'E' | 'D' | 'C' | 'B' | 'A'
export type BotAgg = 'calm' | 'balanced' | 'aggressive' | 'chaos'
export type BotKind = 'sprinter' | 'puncher' | 'allrounder' | 'rouleur' | 'climber' | 'domestique'
export interface RoadRiderTick {
  /** Metres along the whole ride, and ground speed in m/s. */
  d: number
  v: number
  w: number
  cad: number
  hr: number | null
  /** Metres right of the centre line. */
  lane: number
  /** Drag multiplier (1 is clean air) and the keep-together scale on distance covered (1 is off). */
  draft: number
  band: number
  st: 'riding' | 'stopped' | 'away' | 'finished'
  /** The rider's time in seconds once finished. */
  fin: number | null
}
export interface RoadTick {
  t: 'tick'
  kind: 'road'
  el: number
  riders: Record<string, RoadRiderTick>
  game: Record<string, unknown> | null
  fx: Fx[]
}
export interface RoadSummary {
  kind: 'road'
  route: string
  name: string
  laps: number
  distance: number
  secs: number
  style: RoadStyle
  together: boolean
  /** A `RoadGame`, or chaingang (a game that has gone) on an old summary. */
  game?: string
  /** The bots' grade ('C' for C cat), null without bots. */
  grade?: string | null
  /** Races: the first three across the line, in order, and the points or prime winner. */
  podium?: string[]
  award?: { kind: 'points' | 'prime'; id: string } | null
  riders: {
    id: string
    name: string
    bot: boolean
    test?: boolean
    place: number
    /** Null for a rider who did not finish. */
    time: number | null
    dist: number
    late: boolean
    avgPower: number
    wkg: number
    /** Average watts saved by drafting. */
    saved: number
    /** Races: seconds behind the winner (null for a rider who did not finish). */
    gap?: number | null
    /** Points race: the rider's points and their place across the line. */
    pts?: number
    line?: number
    /** Crit: this rider won the prime. */
    prime?: boolean
    /** Handicap: seconds of head start on the scratch rider. */
    head?: number | null
  }[]
}
/** What a road room's socket sends. */
export type RoadMsg =
  RoadLobby | RoadTick | { t: 'end'; summary: RoadSummary } | { t: 'error'; msg: string }

export type ServerMsg =
  | Lobby
  | Tick
  | { t: 'end'; summary: GroupSummary & { score: number } }
  | { t: 'error'; msg: string }
