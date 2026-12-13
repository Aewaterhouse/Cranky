import { describe, expect, it } from 'vitest'
import { applyRide, bestEfforts, curves, newProfile, nonRising } from '../src/core/curve'
import { mateLine } from '../src/core/crewCurve'
import { curveLines, fmtDur, nearestDur, xFrac, yTop, yValue } from '../src/core/powerCurve'

const NOW = Date.parse('2026-06-01T12:00:00Z')
const ride = (date: string, best: Record<number, number>) => ({
  date,
  secs: 3600,
  kj: 100,
  best,
  zones: [],
})

describe('power curve maths', () => {
  const p = [
    ride('2026-01-10T08:00:00Z', { 5: 900, 60: 400 }),
    ride('2026-05-20T08:00:00Z', { 5: 800, 60: 380, 300: 300 }),
    ride('2026-05-28T08:00:00Z', { 5: 700, 60: 350 }),
  ].reduce(applyRide, newProfile('a', 'A', 250))

  it('builds three lines with dates and real flags', () => {
    const [all, d90, last] = curveLines(p, NOW)
    expect(all.pts.find((q) => q.d === 5)).toMatchObject({ w: 900, real: true })
    expect(all.pts.find((q) => q.d === 5)!.date).toContain('2026-01-10')
    // Once a line has real efforts, FTP estimates drop out of it.
    expect(all.pts.find((q) => q.d === 3600)).toBeUndefined()
    expect(all.pts.every((q) => q.real)).toBe(true)
    expect(d90.pts.find((q) => q.d === 5)).toMatchObject({ w: 800 })
    expect(d90.pts.find((q) => q.d === 5)!.date).toContain('2026-05-20')
    expect(last.pts.map((q) => q.d)).toEqual([5, 60])
    expect(last.pts[0].w).toBe(700)
  })
  it('has an empty last-ride line for a new rider', () => {
    expect(curveLines(newProfile('b'), NOW)[2].pts).toEqual([])
  })
  it('shows the FTP estimate to a rider with no efforts yet', () => {
    const [all] = curveLines(newProfile('b'), NOW)
    expect(all.pts.length).toBeGreaterThan(5)
    expect(all.pts.every((q) => !q.real && q.date === null)).toBe(true)
  })
  it('log axis and snapping', () => {
    expect(xFrac(1)).toBe(0)
    expect(xFrac(3600)).toBe(1)
    expect(nearestDur(0)).toBe(1)
    expect(nearestDur(1)).toBe(3600)
    expect(nearestDur(xFrac(280))).toBe(300)
  })
  it('labels and units', () => {
    expect(fmtDur(45)).toBe('45 s')
    expect(fmtDur(1200)).toBe('20 min')
    expect(fmtDur(3600)).toBe('1 h')
    expect(yValue(300, 75)).toBe(4)
    expect(yValue(300)).toBe(300)
    const lines = curveLines(p, NOW)
    expect(yTop(lines) % 100).toBe(0)
    expect(yTop(lines, 75)).toBeLessThan(yTop(lines))
  })
})

const rising = (ws: number[]) => ws.some((w, i) => i > 0 && w > ws[i - 1])

describe('a power curve never rises with duration', () => {
  // A ride from before the curve had 23 durations (only the ten labelled ones, not made non-rising) and a weaker,
  // newer ride with every duration: the fine durations only had the weaker ride, so the merged curve zig-zagged.
  const legacy = ride('2026-05-01T08:00:00Z', {
    1: 950,
    5: 880,
    15: 560,
    30: 470,
    60: 420,
    120: 345,
    300: 330,
    600: 290,
    1200: 275,
    3600: 230,
  })
  const seed = 7
  let r = seed
  const rand = () => (r = (r * 16807) % 2147483647) / 2147483647
  const power = Array.from({ length: 3600 }, (_, i) =>
    Math.round(180 + 120 * rand() + (i % 600 < 60 ? 250 : 0)),
  )
  const newer = { ...ride('2026-05-25T08:00:00Z', bestEfforts(power)), secs: 3600 }
  const p = [legacy, newer].reduce(applyRide, newProfile('s', 'S', 260))

  it('bests from one ride never rise', () => {
    const b = bestEfforts(power)
    expect(
      rising(
        Object.keys(b)
          .map(Number)
          .sort((x, y) => x - y)
          .map((d) => b[d]),
      ),
    ).toBe(false)
  })
  it('merged all-time, 90-day and last-ride lines never rise', () => {
    for (const l of curveLines(p, NOW)) {
      expect(l.pts.length).toBeGreaterThan(5)
      expect(rising(l.pts.map((q) => q.w))).toBe(false)
    }
  })
  it('the stored all-time bests and the grading curve never rise', () => {
    expect(
      rising(
        Object.keys(p.allTime)
          .map(Number)
          .sort((x, y) => x - y)
          .map((d) => p.allTime[d].w),
      ),
    ).toBe(false)
    const c = curves(p, NOW)
    expect(
      rising(
        Object.keys(c.allTime)
          .map(Number)
          .sort((x, y) => x - y)
          .map((d) => c.allTime[d].w),
      ),
    ).toBe(false)
  })
  it('mends a wobbly stored curve, keeping the date of the effort that sets each point', () => {
    const wobbly = {
      180: { w: 300, date: 'b' },
      240: { w: 290, date: 'b' },
      300: { w: 330, date: 'a' },
      420: { w: 300, date: 'b' },
    }
    const m = nonRising(wobbly)
    expect([180, 240, 300, 420].map((d) => m[d].w)).toEqual([330, 330, 330, 300])
    expect(m[240].date).toBe('a')
    expect(
      rising(mateLine({ id: 'x', name: 'X', weightKg: null, best: m }, 0).pts.map((q) => q.w)),
    ).toBe(false)
  })
})
