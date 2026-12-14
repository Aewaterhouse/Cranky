import Ajv2020 from 'ajv/dist/2020'
import routeSchema from '../../schema/route.schema.json'
import tilesSchema from '../../schema/tiles.schema.json'
import anchorsSchema from '../../schema/anchors.schema.json'
import { Profile } from './profile'
import type { Anchor, RouteJson, TileIndex } from './types'
import { PACK_MAJOR } from './types'

export interface Pack {
  base: string
  route: RouteJson
  profile: Profile
  index: TileIndex
  anchors: Anchor[]
}

const ajv = new Ajv2020({ allErrors: false, strict: false, validateFormats: false })
const check = {
  route: ajv.compile(routeSchema),
  tiles: ajv.compile(tilesSchema),
  anchors: ajv.compile(anchorsSchema),
}

async function fetchOk(url: string): Promise<Response> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return res
}

/** Throws unless `data` passes the named schema; a pack of another major version is refused first. */
export function validate(kind: keyof typeof check, data: unknown) {
  if (kind === 'route') {
    const v = String((data as RouteJson).schema_version ?? '')
    if (Number(v.split('.')[0]) !== PACK_MAJOR)
      throw new Error(`pack schema ${v}: the app reads 2.x`)
  }
  if (!check[kind](data)) throw new Error(`${kind}: ${ajv.errorsText(check[kind].errors)}`)
}

/** The pack as a rider going the other way sees it (`rev`): profile and anchors counted from the far end. */
export function facing(pack: Pack, rev: boolean): Pack {
  if (!rev) return pack
  const L = pack.profile.length
  const anchors = pack.anchors.map((a) => ({
    ...a,
    d: L - a.d,
    side: a.side === 'left' ? ('right' as const) : ('left' as const),
  }))
  return { ...pack, profile: pack.profile.flipped(), anchors }
}

/** Loads the small pack files, checked against the schema. Tiles stream separately through TileStreamer. */
export async function loadPack(base: string): Promise<Pack> {
  if (!base.endsWith('/')) base += '/'
  const route: RouteJson = await (await fetchOk(base + 'route.json')).json()
  validate('route', route)
  const [profileBuf, rideBuf, pathsBuf, index, anchors] = await Promise.all([
    fetchOk(base + route.profile.file).then((r) => r.arrayBuffer()),
    route.ride ? fetchOk(base + route.ride.file).then((r) => r.arrayBuffer()) : null,
    route.paths ? fetchOk(base + route.paths.file).then((r) => r.arrayBuffer()) : null,
    fetchOk(base + 'tiles/index.json').then((r) => r.json() as Promise<TileIndex>),
    fetchOk(base + 'anchors.json').then((r) => r.json() as Promise<Anchor[]>),
  ])
  validate('tiles', index)
  validate('anchors', anchors)
  return { base, route, profile: new Profile(route, profileBuf, rideBuf, pathsBuf), index, anchors }
}
