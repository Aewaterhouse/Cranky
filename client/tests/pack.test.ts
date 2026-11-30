import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ROUTE_INDEX, PACK_CREDITS, loadRoute } from '../src/core/routeLibrary'
import { routeSegments } from '../src/core/segments'
import { validate, type Pack } from '../src/scene/pack/load'
import { PackLifePlan, anchorXZ } from '../src/scene/pack/packLife'
import { planPackSigns } from '../src/scene/pack/packFun'
import { Profile } from '../src/scene/pack/profile'
import type { Anchor, RouteJson, TileIndex } from '../src/scene/pack/types'
import { VIS } from '../src/scene/params'

const PUBLIC = resolve(__dirname, '../public')
const baked = ROUTE_INDEX.filter((r) => r.baked)

/** A pack read straight from client/public, as the browser would fetch it. */
async function readPack(id: string): Promise<Pack> {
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
  return {
    base,
    route: meta,
    profile: new Profile(meta, bin(meta.profile.file), ride),
    index,
    anchors,
  }
}

describe('baked route packs', () => {
  it('there is at least one, each with its data credits', () => {
    expect(baked.length).toBeGreaterThan(0)
    for (const r of baked)
      expect(PACK_CREDITS[r.id]?.some((a) => /OpenStreetMap/.test(a.source))).toBe(true)
  })

  it('refuses a pack of another major version', () => {
    expect(() => validate('route', { schema_version: '3.0.0' })).toThrow(/2\.x/)
    expect(() => validate('route', { schema_version: '2.9.0' })).toThrow()
  })

  it.each(baked.map((r) => r.id))('%s: schema, length, segments as given', async (id) => {
    const pack = await readPack(id)
    const route = await loadRoute(id)
    expect(route.distance).toBeCloseTo(pack.route.length_m, 1)
    expect(route.loop).toBe(pack.route.loop)
    for (const f of pack.index.tiles.slice(0, 3))
      expect(readFileSync(`${pack.base}tiles/${f.file}`).length).toBe(f.bytes)
    const segs = routeSegments(route)
    expect(segs.at(-1)!.end).toBe(route.distance)
    for (const s of route.segments ?? [])
      expect(segs.find((g) => g.id === s.id)).toMatchObject({ start: s.start, end: s.end })
  })

  it.each(baked.map((r) => r.id))(
    '%s: life stands only on anchors, within their clear radius',
    async (id) => {
      const pack = await readPack(id)
      const closed = pack.route.loop && pack.route.length_m < VIS.route.pack.closedLoopM
      const plan = new PackLifePlan(id, pack.profile, pack.anchors, {
        bush: true,
        traffic: !closed,
      })
      const spots = pack.anchors.map((a) => [...anchorXZ(a, pack.profile), a.clear_radius_m])
      for (let k = 0; k * VIS.route.chunk < pack.route.length_m; k++)
        for (const h of plan.chunk(k)) {
          if (h.kind === 'magpie' || h.kind === 'ute' || h.kind === 'caravan') {
            expect(closed && h.kind !== 'magpie').toBe(false)
            continue
          }
          const on = spots.find(([x, z]) => Math.hypot(x - h.x, z - h.z) < 0.01)
          expect(on, `${h.kind} at ${h.d}`).toBeDefined()
          expect(h.r!).toBeLessThanOrEqual(on![2])
        }
    },
  )

  it.each(baked.map((r) => r.id))(
    '%s: a few funny signs, on anchors, no line said twice',
    async (id) => {
      const pack = await readPack(id)
      const signs = planPackSigns(id, pack, true)
      const F = VIS.route.pack.fun
      expect(new Set(signs.map((s) => s.text)).size).toBe(signs.length)
      expect(signs.length).toBeLessThanOrEqual(Math.ceil(pack.route.length_m / (F.everyM * 0.7)))
      for (const [i, s] of signs.entries()) {
        if (i) expect(s.d - signs[i - 1].d).toBeGreaterThanOrEqual(F.everyM * 0.7 - 1)
        expect(pack.anchors.some((a) => a.d === s.d && a.ground_y === s.y)).toBe(true)
      }
    },
  )
})

describe('riding line (contract 2.2)', () => {
  const meta = {
    length_m: 10,
    loop: false,
    profile: {
      file: '',
      spacing_m: 10,
      count: 2,
      columns: [
        'd',
        'x',
        'y',
        'z',
        'grade',
        'heading',
        'bank',
        'width_left',
        'width_right',
        'flags',
      ],
    },
    ride: { file: '', columns: ['offset_fwd', 'offset_rev'] },
  } as unknown as RouteJson
  // Heading north (−z) from the origin; riders keep 1.5 m left going forward, 1.5 m right of forward in reverse.
  const rows = new Float32Array([
    0, 0, 0, 0, 0.05, 0, 0, 4, 4, 0, 10, 0, 0.5, -10, 0.05, 0, 0, 4, 4, 0,
  ])
  const ride = new Float32Array([1.5, -1.5, 1.5, -1.5])
  const p = new Profile(meta, rows.buffer, ride.buffer)

  it('forward rides left of the centreline (west, going north)', () => {
    const s = p.rideSample(5, 'forward')
    expect(s.x).toBeCloseTo(-1.5)
    expect(s.z).toBeCloseTo(-5)
  })

  it('reverse maps r to length − r, flips grade, and rides its own left (east of forward)', () => {
    const s = p.rideSample(2, 'reverse')
    expect(s.z).toBeCloseTo(-8)
    expect(s.grade).toBeCloseTo(-0.05)
    expect(s.x).toBeCloseTo(1.5)
  })
})
