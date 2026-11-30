import { packLoaded } from './offline'
import { CFG } from '../config'
import { rideSeconds, totalMass } from './physics'
import {
  buildRoute,
  haversine,
  type BakedRef,
  type RawPoint,
  type Route,
  type RouteFeatures,
  type TerrainData,
} from './route'

const L = CFG.freeRide.library

/** One line per bundled route, small enough to load with the app. */
export interface RouteSummary {
  id: string
  name: string
  region: string
  blurb: string
  km: number
  gainM: number
  avgGrade: number
  maxGrade: number
  profile: number[]
  /** A circuit: laps can be chosen. */
  loop?: boolean
  /** Cut from one of the crew's own recordings, not drawn from map data. */
  real?: boolean
  /** A finished, baked route from cranky-routes; the rest are rough. */
  baked?: boolean
}
/** The lazy-loaded pack for one route; `pts` are [lat, lon, ele], or [lat, lon, ele, d] for a baked one. */
export interface RoutePack {
  id: string
  name: string
  region: string
  blurb: string
  published: { km: number | null; gainM: number | null; source: string }
  loop?: boolean
  pts: number[][]
  terrain?: TerrainData
  features?: RouteFeatures
  /** Baked packs: the sample spacing and smoothing window, segments and where the tiles are. */
  space?: number
  smoothM?: number
  segments?: Route['segments']
  baked?: BakedRef
}

export const ROUTE_INDEX: RouteSummary[] = Object.values(
  import.meta.glob<RouteSummary[]>('../../../content/routes/index.json', {
    eager: true,
    import: 'default',
  }),
).flat()
const packs = import.meta.glob<RoutePack>(
  ['../../../content/routes/*.json', '!**/index.json', '!**/credits.json'],
  { import: 'default' },
)
/** Each baked route's data credits (route.json `attribution`), which the app must show. */
export const PACK_CREDITS: Record<
  string,
  { source: string; licence: string; url: string; notice?: string }[]
> =
  Object.values(
    import.meta.glob<Record<string, []>>('../../../content/routes/credits.json', {
      eager: true,
      import: 'default',
    }),
  )[0] ?? {}

/** Pack to Route: cumulative haversine distance, then the same resampling as an imported GPX. */
export function packToRoute(pack: RoutePack): Route {
  let d = 0
  const raw: RawPoint[] = pack.pts.map(([lat, lon, ele, at], i) => {
    if (i) d += haversine(pack.pts[i - 1][0], pack.pts[i - 1][1], lat, lon)
    return { d: at ?? d, lat, lon, ele }
  })
  return buildRoute(
    pack.id,
    pack.name,
    raw,
    pack.blurb,
    {
      region: pack.region,
      loop: pack.loop,
      terrain: pack.terrain,
      features: pack.features,
      segments: pack.segments,
      baked: pack.baked,
    },
    { space: pack.space, smoothM: pack.smoothM },
  )
}

export async function loadRoute(id: string): Promise<Route> {
  const load = packs[`../../../content/routes/${id}.json`]
  if (!load) throw new Error(`No bundled route called ${id}`)
  const pack = await load()
  packLoaded(id)
  return packToRoute(pack)
}

/** Difficulty 1 to 5 from total climb, plus one for a steep average gradient. */
export function difficulty(gainM: number, avgGrade: number) {
  const level = 1 + L.gainForLevel.filter((g) => gainM >= g).length
  return Math.min(5, level + (avgGrade >= L.steepPct ? 1 : 0))
}

export const lengthClass = (km: number) =>
  km < L.lengthKm.short ? 'short' : km >= L.lengthKm.long ? 'long' : 'medium'

/** Rough ride time without the full pack: flat riding for the distance plus the climb's work at `power`. */
export function estimateSeconds(km: number, gainM: number, power: number, weightKg?: number) {
  const mass = totalMass(weightKg)
  return rideSeconds([0], km * 1000, power, mass) + (gainM * mass * 9.81) / Math.max(1, power)
}
