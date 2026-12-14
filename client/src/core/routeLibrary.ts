import { packLoaded } from './offline'
import { rideSeconds, totalMass } from './physics'
import {
  buildRoute,
  clockwise,
  finishIn,
  haversine,
  reversePts,
  type BakedRef,
  type RawPoint,
  type Route,
  type RouteFeatures,
  type TerrainData,
} from './route'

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
  /** A race course: the only routes races run on. */
  race?: boolean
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
  /** Pack 2.5: named finish lines at forward `d_m`, raced in `directions`. */
  finishes?: { name: string; d_m: number; directions: ('forward' | 'reverse')[] }[]
}

export const ROUTE_INDEX: RouteSummary[] = Object.values(
  import.meta.glob<RouteSummary[]>('../../../content/routes/index.json', {
    eager: true,
    import: 'default',
  }),
).flat()
/** The routes a race may run on. */
export const RACE_ROUTES = ROUTE_INDEX.filter((r) => r.race)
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

/**
 * Pack to Route: cumulative haversine distance, then the same resampling as an imported GPX. `rev` rides a baked
 * pack the other way round; its segments are the forward ones, so it has none of its own yet.
 */
export function packToRoute(pack: RoutePack, rev = false): Route {
  rev &&= !!pack.baked
  const pts = rev ? reversePts(pack.pts) : pack.pts
  let d = 0
  const raw: RawPoint[] = pts.map(([lat, lon, ele, at], i) => {
    if (i) d += haversine(pts[i - 1][0], pts[i - 1][1], lat, lon)
    return { d: at ?? d, lat, lon, ele }
  })
  const route = buildRoute(
    pack.id,
    pack.name,
    raw,
    pack.blurb,
    {
      region: pack.region,
      loop: pack.loop,
      terrain: pack.terrain,
      features: pack.features,
      segments: rev ? [] : pack.segments,
      baked: pack.baked,
    },
    { space: pack.space, smoothM: pack.smoothM },
  )
  const way = rev ? 'reverse' : 'forward'
  const finishes = pack.finishes
    ?.filter((f) => f.directions.includes(way))
    .map((f) => ({ name: f.name, at: finishIn(f.d_m, route.distance, rev) }))
  if (finishes?.length) route.finishes = finishes
  if (rev) route.rev = true
  if (rev) route.name += route.loop ? ` ${wayName(route)}` : ' reversed'
  return route
}

/** "clockwise" or "anticlockwise": which way a loop goes round as ridden. */
export const wayName = (r: Route) => (clockwise(r) ? 'clockwise' : 'anticlockwise')

/** A bundled route; `rev` the other way round (baked packs only). */
export async function loadRoute(id: string, rev = false): Promise<Route> {
  const load = packs[`../../../content/routes/${id}.json`]
  if (!load) throw new Error(`No bundled route called ${id}`)
  const pack = await load()
  packLoaded(id)
  return packToRoute(pack, rev)
}

/** Rough ride time without the full pack: flat riding for the distance plus the climb's work at `power`. */
export function estimateSeconds(km: number, gainM: number, power: number, weightKg?: number) {
  const mass = totalMass(weightKg)
  return rideSeconds([0], km * 1000, power, mass) + (gainM * mass * 9.81) / Math.max(1, power)
}
