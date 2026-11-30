import { describe, expect, it } from 'vitest'
import { CyclistPlan, memberAt, placeAt, twoWay, type Bunch } from '../src/scene/pack/cyclistPlan'
import { Profile } from '../src/scene/pack/profile'
import type { RouteJson } from '../src/scene/pack/types'
import { VIS } from '../src/scene/params'

const C = VIS.route.pack.riders
const COLUMNS = [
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

/** A straight road north from the origin, `length` m long, riding lines 1.5 m left of each direction. */
function road(
  length: number,
  o: { loop?: boolean; width?: number; flags?: (d: number) => number } = {},
) {
  const count = length / 10 + 1
  const meta = {
    length_m: length,
    loop: !!o.loop,
    profile: { file: '', spacing_m: 10, count, columns: COLUMNS },
    ride: { file: '', columns: ['offset_fwd', 'offset_rev'] },
  } as unknown as RouteJson
  const rows = new Float32Array(count * 10)
  const ride = new Float32Array(count * 2)
  const w = (o.width ?? 8) / 2
  for (let i = 0; i < count; i++) {
    rows.set([i * 10, 0, 0, -i * 10, 0, 0, 0, w, w, o.flags?.(i * 10) ?? 0], i * 10)
    ride.set([1.5, -1.5], i * 2)
  }
  return new Profile(meta, rows.buffer, ride.buffer)
}

function all(plan: CyclistPlan, length: number): Bunch[] {
  const out: Bunch[] = []
  for (let k = 0; k * VIS.route.chunk < length; k++) out.push(...plan.chunk(k))
  return out
}

describe('cyclists on baked routes', () => {
  const long = road(50000)

  it('plans the same riders for the same route, others for another', () => {
    const a = all(new CyclistPlan('coot-tha', long, false), 50000)
    expect(all(new CyclistPlan('coot-tha', long, false), 50000)).toEqual(a)
    expect(all(new CyclistPlan('nundah', long, false), 50000)).not.toEqual(a)
  })

  it('keeps to the tunable density, fewer on a narrow road', () => {
    const per = (p: Profile, kind: string) =>
      all(new CyclistPlan('x', p, false), 50000).filter((b) => b.kind === kind).length / 50
    for (const kind of ['oncoming', 'slow', 'fast'] as const) {
      expect(per(long, kind)).toBeGreaterThan(C.perKm[kind] * 0.6)
      expect(per(long, kind)).toBeLessThan(C.perKm[kind] * 1.4)
    }
    const narrow = per(road(50000, { width: C.narrowM - 1 }), 'oncoming')
    expect(narrow).toBeLessThan(C.perKm.oncoming * C.narrow * 1.5)
  })

  it('bunches are 1 to bunchMax, at believable speeds', () => {
    for (const b of all(new CyclistPlan('x', long, false), 50000)) {
      expect(b.n).toBeGreaterThanOrEqual(1)
      expect(b.n).toBeLessThanOrEqual(b.kind === 'oncoming' ? C.bunchMax : 1)
      expect(b.speed).toBeGreaterThanOrEqual(C.ms[b.kind][0])
      expect(b.speed).toBeLessThanOrEqual(C.ms[b.kind][1])
    }
    expect(all(new CyclistPlan('x', long, false), 50000).some((b) => b.n > 1)).toBe(true)
  })

  it('nobody comes the other way on a closed circuit or a one-way stretch', () => {
    const crit = road(1200, { loop: true })
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const list = all(new CyclistPlan(id, crit, true), 1200)
      expect(list.some((b) => b.kind === 'oncoming')).toBe(false)
    }
    const oneWay = road(50000, { flags: (d) => (d < 25000 ? 32 : 0) })
    const list = all(new CyclistPlan('x', oneWay, false), 50000)
    expect(list.some((b) => b.kind === 'oncoming' && b.d < 24800)).toBe(false)
    expect(list.some((b) => b.kind === 'oncoming' && b.d > 25200)).toBe(true)
    expect(twoWay(oneWay, 30000, 30400)).toBe(true)
    expect(twoWay(oneWay, 24800, 25200)).toBe(false)
  })

  it('oncoming ride the reverse line, slow ones left of ours, fast ones right', () => {
    // Going north, the forward line is 1.5 m west (x −1.5); the reverse line is 1.5 m east.
    const on = placeAt(long, 49000, 'reverse', memberAt('oncoming', 0, 49000)[1])
    expect(on.x).toBeCloseTo(1.5)
    expect(on.z).toBeCloseTo(-1000)
    expect(on.heading).toBeCloseTo(Math.PI)
    const pair = placeAt(long, 49000, 'reverse', memberAt('oncoming', 1, 49000)[1])
    expect(pair.x).toBeCloseTo(1.5 - C.abreast)
    expect(memberAt('oncoming', 2, 49000)[0]).toBeCloseTo(49000 - C.gap)
    const slow = placeAt(long, 1000, 'forward', memberAt('slow', 0, 1000)[1])
    expect(slow.x).toBeCloseTo(-1.5 - C.slowLeft)
    expect(slow.z).toBeCloseTo(-1000)
    expect(placeAt(long, 1000, 'forward', memberAt('fast', 0, 1000)[1]).x).toBeCloseTo(
      -1.5 + C.fastRight,
    )
  })

  it('stays on the road', () => {
    const tight = road(1000, { width: 4 })
    expect(placeAt(tight, 500, 'forward', 5).x).toBeCloseTo(-2 + 0.4)
  })
})
