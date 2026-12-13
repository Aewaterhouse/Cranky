import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PACK_CREDITS, loadRoute } from '../src/core/routeLibrary'
import { routeSegments } from '../src/core/segments'
import { validate } from '../src/scene/pack/load'
import { planPackSigns } from '../src/scene/pack/packFun'
import { roadRoom } from '../src/scene/pack/packLine'
import { Profile } from '../src/scene/pack/profile'
import type { RouteJson } from '../src/scene/pack/types'
import { baked, readPack } from './readPack'
import { VIS } from '../src/scene/params'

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

  it.each(baked.map((r) => r.id))('%s: the bunch spread stays on the road', async (id) => {
    const pack = await readPack(id)
    const room = roadRoom(pack)
    const p = pack.profile
    for (let d = 0; d < p.length; d += 5) {
      const [lo, hi] = room(d)
      expect(lo).toBeLessThanOrEqual(0)
      expect(hi).toBeGreaterThanOrEqual(0)
      if (!Number.isFinite(lo)) continue
      const c = p.sample(d, 'forward')
      const r = p.rideSample(d, 'forward')
      const right = (r.x - c.x) * Math.cos(c.heading) + (r.z - c.z) * Math.sin(c.heading)
      expect(right + hi, `${id} at ${d}`).toBeLessThanOrEqual(Math.max(right, c.widthRight) + 1e-3)
      expect(right + lo, `${id} at ${d}`).toBeGreaterThanOrEqual(
        Math.min(right, -c.widthLeft) - 1e-3,
      )
    }
  })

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

describe('riding paths (contract 2.4)', () => {
  const cols = [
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
  ]
  const meta = {
    length_m: 10,
    loop: true,
    profile: { file: '', spacing_m: 10, count: 2, columns: cols },
    ride: { file: '', columns: ['offset_fwd', 'offset_rev'] },
    paths: {
      file: '',
      columns: ['fwd_x', 'fwd_y', 'fwd_z', 'fwd_heading', 'rev_x', 'rev_y', 'rev_z', 'rev_heading'],
    },
  } as unknown as RouteJson
  const rows = new Float32Array([
    0, 0, 0, 0, 0.05, 0, 0, 4, 4, 0, 10, 0, 0.5, -10, 0.05, 0, 0, 4, 4, 0,
  ])
  const ride = new Float32Array([1.5, -1.5, 1.5, -1.5])
  // The reverse path swings 30 m off the row, past the widths, as round a roundabout's island.
  const paths = new Float32Array([-1, 0, 0, 6.2, 30, 1, 0, 3, -1, 0.5, -10, 0.1, 40, 2, -10, 3.2])
  const p = new Profile(meta, rows.buffer, ride.buffer, paths.buffer)

  it('forward reads the forward columns, heading the short way round', () => {
    const s = p.rideSample(5, 'forward')
    expect(s.x).toBeCloseTo(-1)
    expect(s.z).toBeCloseTo(-5)
    expect(s.y).toBeCloseTo(0.25)
    expect(s.heading).toBeCloseTo((6.2 + (0.1 + Math.PI * 2 - 6.2) / 2) % (Math.PI * 2))
    expect(s.grade).toBeCloseTo(0.05)
  })

  it('reverse reads the reverse columns at length − r, as given: no π, no clamp', () => {
    const s = p.rideSample(2, 'reverse')
    expect(s.x).toBeCloseTo(38)
    expect(s.z).toBeCloseTo(-8)
    expect(s.y).toBeCloseTo(1.8)
    expect(s.heading).toBeCloseTo(3 + 0.2 * 0.8)
    expect(s.grade).toBeCloseTo(-0.05)
  })
})
