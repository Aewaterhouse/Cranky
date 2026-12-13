import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { ROUTE_INDEX, loadRoute } from '../src/core/routeLibrary'
import { validate, type Pack } from '../src/scene/pack/load'
import { Profile } from '../src/scene/pack/profile'
import type { Anchor, RouteJson, TileIndex } from '../src/scene/pack/types'

const PUBLIC = resolve(__dirname, '../public')
export const baked = ROUTE_INDEX.filter((r) => r.baked)

/** A pack read straight from client/public, as the browser would fetch it. */
export async function readPack(id: string): Promise<Pack> {
  const route = await loadRoute(id)
  const base = `${PUBLIC}${route.baked!.url}`
  const json = <T>(f: string) => JSON.parse(readFileSync(base + f, 'utf8')) as T
  const bin = (f: string) => {
    const b = readFileSync(base + f)
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
  }
  const meta = json<RouteJson>('route.json')
  validate('route', meta)
  const index = json<TileIndex>('tiles/index.json')
  validate('tiles', index)
  const anchors = json<Anchor[]>('anchors.json')
  validate('anchors', anchors)
  const ride = meta.ride ? bin(meta.ride.file) : null
  const paths = meta.paths ? bin(meta.paths.file) : null
  return {
    base,
    route: meta,
    profile: new Profile(meta, bin(meta.profile.file), ride, paths),
    index,
    anchors,
  }
}
