import { describe, expect, it } from 'vitest'
import {
  clockwise,
  finishAt,
  finishIn,
  lapEnd,
  reversePts,
  routeAt,
  withLaps,
} from '../src/core/route'
import { loadRoute } from '../src/core/routeLibrary'
import { routeSegments, wholeId } from '../src/core/segments'
import { facing } from '../src/scene/pack/load'
import { anchorXZ } from '../src/scene/pack/packLife'
import { readPack } from './readPack'

const L = 2328.49 // Lakeside's lap
const HILL = 654.2 // its hill-top finish, forward

describe('finish lines and the way round (pack 2.5)', () => {
  it('puts a finish metres into the lap the way ridden; the start line ends the lap', () => {
    expect(finishIn(HILL, L, false)).toBe(HILL)
    expect(finishIn(HILL, L, true)).toBeCloseTo(L - HILL, 6)
    expect(finishIn(0, L, false)).toBe(L)
    expect(finishIn(0, L, true)).toBe(L)
    expect(
      reversePts([
        [1, 2, 3, 0],
        [4, 5, 6, 10],
        [7, 8, 9, 30],
      ]),
    ).toEqual([
      [7, 8, 9, 0],
      [4, 5, 6, 20],
      [1, 2, 3, 30],
    ])
  })

  it('rides Lakeside anticlockwise forward and clockwise in reverse', async () => {
    const fwd = await loadRoute('lakeside')
    const rev = await loadRoute('lakeside', true)
    expect(clockwise(fwd)).toBe(false)
    expect(clockwise(rev)).toBe(true)
    expect(rev).toMatchObject({ rev: true, name: 'Lakeside clockwise', segments: [] })
    expect(fwd.rev).toBeUndefined()
    expect(rev.distance).toBeCloseTo(fwd.distance, 6)
    expect(rev.ascent).toBeGreaterThan(0)
    // The same road from the other end: heights mirror.
    for (const d of [100, 654, 1500, 2200])
      expect(routeAt(rev, fwd.distance - d).ele).toBeCloseTo(routeAt(fwd, d).ele, 0)
    expect(fwd.finishes).toEqual([
      { name: 'Flat sprint', at: fwd.distance },
      { name: 'Hill top', at: HILL },
    ])
    expect(finishAt(rev, 'Hill top')).toBeCloseTo(fwd.distance - HILL, 1)
    expect(finishAt(rev, 'Nowhere')).toBe(rev.distance)
    // A rough route has no pack to ride backwards.
    expect((await loadRoute('willunga-hill', true)).rev).toBeUndefined()
  })

  it('rides both Muzz layouts clockwise forward, to the Clubhouse line either way', async () => {
    for (const id of ['muzz-outer', 'muzz-inner']) {
      const [fwd, rev] = await Promise.all([loadRoute(id), loadRoute(id, true)])
      expect(clockwise(fwd)).toBe(true)
      expect(rev.name).toMatch(/anticlockwise$/)
      for (const r of [fwd, rev])
        expect(r.finishes).toEqual([{ name: 'Clubhouse', at: r.distance }])
    }
  })

  it('finishes Darren Smith at the school oval by default, forward only', async () => {
    const [fwd, rev] = await Promise.all([
      loadRoute('darren-smith'),
      loadRoute('darren-smith', true),
    ])
    expect(finishAt(fwd)).toBeCloseTo(25795.2, 1)
    expect(finishAt(fwd, 'Nowhere')).toBeCloseTo(25795.2, 1)
    expect(finishAt(rev)).toBe(rev.distance)
  })

  it('finishes Metros on the lap line at Kalbar, forward only', async () => {
    const [fwd, rev] = await Promise.all([
      loadRoute('metros-road-race'),
      loadRoute('metros-road-race', true),
    ])
    expect(fwd.distance).toBeCloseTo(31088.5, 0)
    expect(finishAt(fwd)).toBe(fwd.distance)
    expect(finishAt(rev)).toBe(rev.distance)
  })

  it('rides Mondo point to point to the Coot-tha summit, keeping its old segment ids', async () => {
    const r = await loadRoute('mondo')
    expect(r.loop).toBe(false)
    expect(r.distance).toBeCloseTo(28927.05, 0)
    expect(finishAt(r)).toBe(r.distance)
    const segs = routeSegments(r)
    expect(wholeId(r)).toBe('mondo:route:0')
    expect(segs.map((s) => s.id)).toContain('mondo:sprint:24700')
    expect(segs.every((s) => s.start >= 0 && s.end <= r.distance)).toBe(true)
  })

  it('ends a lap ride at the finish on its last lap', async () => {
    const lap = await loadRoute('lakeside', true)
    const at = finishAt(lap, 'Hill top')
    const r = withLaps(lap, 3, at)
    expect(r).toMatchObject({ laps: 3, lapOf: lap, name: 'Lakeside clockwise · 3 laps' })
    expect(r.distance).toBeCloseTo(2 * lap.distance + at, 6)
    expect(lapEnd(r)).toBeCloseTo(at, 6)
    expect(r.points.at(-2)!.d).toBeLessThanOrEqual(r.distance)
    expect(r.points.at(-1)!.d).toBeGreaterThan(r.distance - 1e-6)
    const one = withLaps(lap, 1, at)
    expect(one).toMatchObject({ laps: 1, lapOf: lap, name: 'Lakeside clockwise' })
    expect(one.distance).toBeCloseTo(at, 6)
    expect(withLaps(lap, 1)).toBe(lap)
    expect(withLaps(lap, 2).distance).toBeCloseTo(2 * lap.distance, 6)
  })

  it('keeps segments, boards and ghosts per direction', async () => {
    const fwd = await loadRoute('lakeside')
    const rev = await loadRoute('lakeside', true)
    expect(wholeId(fwd)).toBe('lakeside:lap:0')
    expect(wholeId(withLaps(rev, 3))).toBe('lakeside:rev:lap:0')
    expect(routeSegments(rev).map((s) => s.name)).toEqual(['Lakeside clockwise · one lap'])
  })

  it('turns the pack round for a reversed world: same road, counted from the far end', async () => {
    const pack = await readPack('lakeside')
    const back = facing(pack, true)
    const len = pack.profile.length
    expect(facing(pack, false)).toBe(pack)
    for (const d of [10, 654.2, 1500]) {
      const a = back.profile.rideSample(d, 'forward')
      const b = pack.profile.rideSample(d, 'reverse')
      expect([a.x, a.z, a.heading]).toEqual([b.x, b.z, b.heading])
      const c = back.profile.sample(d, 'reverse')
      expect(c).toEqual(pack.profile.sample(d, 'forward')) // its reverse is the pack's forward
    }
    for (const [i, a] of back.anchors.entries()) {
      const was = pack.anchors[i]
      expect(a.d).toBeCloseTo(len - was.d, 6)
      const [x, z] = anchorXZ(a, back.profile)
      const [x0, z0] = anchorXZ(was, pack.profile)
      expect(Math.hypot(x - x0, z - z0)).toBeLessThan(1e-3)
    }
  })
})
