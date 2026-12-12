import { CFG } from '../config'
import { defaultCurve, nonRising, recentBests, type Bests, type Profile } from './curve'

const D = CFG.curveDurations
export const CURVE_MAX = D[D.length - 1]

export interface CurvePt {
  d: number
  w: number
  /** True when the point comes from a real effort rather than the FTP estimate. */
  real: boolean
  /** ISO date the effort was set; null for estimates. */
  date: string | null
}
export interface CurveLine {
  key: 'all' | 'd90' | 'last' | 'mate'
  label: string
  /** Crewmates only: their colour and weight (no weight, no W/kg). */
  colour?: string
  kg?: number
  pts: CurvePt[]
}

/**
 * All-time, 90-day and last-ride curves with the date each point was set: only real efforts, made non-rising. A rider
 * with no efforts yet sees the FTP estimate instead; the 90-day line is left out when there is nothing recent.
 */
export function curveLines(p: Profile, now = Date.now()): CurveLine[] {
  const pts = (b: Bests): CurvePt[] =>
    D.filter((d) => b[d]).map((d) => ({ d, w: b[d].w, real: true, date: b[d].date }))
  const def = defaultCurve(p.ftp)
  const all = pts(nonRising(p.allTime))
  const est = all.length ? [] : D.map((d) => ({ d, w: def[d], real: false, date: null }))
  const last = p.rides.reduce<Profile['rides'][number] | null>(
    (m, r) => (!m || r.date >= m.date ? r : m),
    null,
  )
  const lastBests = Object.fromEntries(
    Object.entries(last?.best ?? {}).map(([d, w]) => [d, { w, date: last!.date }]),
  )
  const d90 = pts(recentBests(p, now))
  return [
    { key: 'all', label: 'All time', pts: all.length ? all : est },
    { key: 'd90', label: 'Last 90 days', pts: d90.length ? d90 : est },
    { key: 'last', label: 'Last ride', pts: pts(nonRising(lastBests)) },
  ]
}

/** Position of a duration along a 1 s to 60 min log axis, 0..1. */
export const xFrac = (d: number) => Math.log(d) / Math.log(CURVE_MAX)

/** The curve duration closest (in log time) to a 0..1 position on the axis. */
export const nearestDur = (f: number) =>
  D.reduce((best, d) => (Math.abs(xFrac(d) - f) < Math.abs(xFrac(best) - f) ? d : best), D[0])

/** Duration label: 5 s, 20 min, 1 h. */
export const fmtDur = (s: number) =>
  s < 60 ? `${s} s` : s < 3600 ? `${s / 60} min` : `${s / 3600} h`

/** Y value for the chart: watts, or W/kg (rounded to two places) when a weight is given. */
export const yValue = (w: number, kg?: number) => (kg ? Math.round((w / kg) * 100) / 100 : w)

/** The weight to divide a line by: the chosen mode's weight, or the crewmate's own. */
export const lineKg = (l: CurveLine, kg?: number) => (kg && l.key === 'mate' ? l.kg : kg)

/** Top of the y axis: the highest point plus 8%, rounded up to a step of 100 W (or 1 W/kg). */
export function yTop(lines: CurveLine[], kg?: number) {
  const step = kg ? 1 : 100
  const hi = Math.max(1, ...lines.flatMap((l) => l.pts.map((q) => yValue(q.w, lineKg(l, kg)))))
  return Math.ceil((hi * 1.08) / step) * step
}
