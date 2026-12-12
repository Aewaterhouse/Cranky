import { CFG } from '../config'
import { planById } from '../content'
import { dayKey } from './day'
import { parsePlan, planStats } from './plan'

/** A bundled multi-week plan: each week is its sessions in order, as workout ids. */
export interface TrainingPlan {
  id: string
  name: string
  emoji: string
  blurb: string
  weeks: string[][]
}
/** The plan a rider is on: its id, the first day (yyyy-mm-dd) and the weekdays they ride (0 is Sunday). */
export interface PlanPick {
  id: string
  start: string
  days: number[]
  /** Sessions the rider moved: planned day → the day it now sits on. */
  moved?: Record<string, string>
  /** Planned days of sessions the rider rode outside instead. */
  outside?: string[]
}
export interface Session {
  /** The day it sits on (after any move). */
  date: string
  /** The day the plan put it on: the session's key for moves and outside marks. */
  planned: string
  outside?: boolean
  /** Plan week, from 0. */
  week: number
  workout: string
}
/** What a ride needs for matching: its start, the workout it rode (by name) and its length. */
export interface RideLite {
  date: string
  plan?: string | null
  secs: number
  /** A test ride (simulator) never completes a session. */
  test?: boolean
}
export type SessionState = 'done' | 'outside' | 'missed' | 'today' | 'upcoming'

export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
export const perWeek = (p: TrainingPlan) => Math.max(...p.weeks.map((w) => w.length))

/** The local day `n` days after a yyyy-mm-dd day. */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d + n, 12))
}
const weekday = (day: string) => new Date(`${day}T12:00`).getDay()

/** The Monday on or before a day. */
export const monday = (day: string) => addDays(day, -((weekday(day) + 6) % 7))

/**
 * Plan week 1's Monday: the start day's week, or the next one when too few riding days are left in it
 * for week 1's sessions.
 */
export function firstMonday(p: TrainingPlan, pick: PlanPick): string {
  const m = monday(pick.start)
  const left = Array.from({ length: 7 }, (_, i) => addDays(m, i)).filter(
    (d) => d >= pick.start && pick.days.includes(weekday(d)),
  ).length
  return left >= Math.min(p.weeks[0]?.length ?? 0, pick.days.length) ? m : addDays(m, 7)
}

/**
 * Lays each plan week onto the rider's weekdays in its Monday-to-Sunday week, then applies the rider's moves
 * and outside marks. A week with fewer sessions than riding days spreads them out (first and last day
 * first); one with more drops the extras.
 */
export function schedule(p: TrainingPlan, pick: PlanPick): Session[] {
  const first = firstMonday(p, pick)
  return p.weeks.flatMap((w, week) => {
    const slots = Array.from({ length: 7 }, (_, i) => addDays(first, week * 7 + i)).filter(
      (d) => d >= pick.start && pick.days.includes(weekday(d)),
    )
    const list = w.slice(0, slots.length)
    return list.map((workout, i) => {
      const planned =
        slots[list.length > 1 ? Math.round((i * (slots.length - 1)) / (list.length - 1)) : 0]
      const s: Session = { date: pick.moved?.[planned] ?? planned, planned, week, workout }
      if (pick.outside?.includes(planned)) s.outside = true
      return s
    })
  })
}

/** Moves a session (by planned day) to another day; a session already there swaps onto its old day. */
export function moveSession(pick: PlanPick, sessions: Session[], planned: string, to: string) {
  const a = sessions.find((s) => s.planned === planned)
  if (!a || a.date === to) return
  const b = sessions.find((s) => s.date === to)
  const m = { ...pick.moved }
  const put = (s: Session, d: string) =>
    d === s.planned ? delete m[s.planned] : (m[s.planned] = d)
  if (b) put(b, a.date)
  put(a, to)
  pick.moved = m
}

/** Marks a session (by planned day) as ridden outside, or clears the mark. */
export function toggleOutside(pick: PlanPick, planned: string) {
  const o = new Set(pick.outside)
  if (!o.delete(planned)) o.add(planned)
  pick.outside = [...o]
}

/** Done when a ride that day was this workout, or any ride long enough; otherwise by the date. */
export function sessionState(
  s: Session,
  info: { name: string; secs: number },
  rides: RideLite[],
  today: string,
): SessionState {
  const done = rides.some(
    (r) =>
      dayKey(r.date) === s.date &&
      (r.plan === info.name || r.secs >= info.secs * CFG.trainingPlan.doneFrac),
  )
  if (done) return 'done'
  if (s.outside) return 'outside'
  return s.date === today ? 'today' : s.date < today ? 'missed' : 'upcoming'
}

const infoCache = new Map<string, { name: string; secs: number; tss: number }>()
/** A workout's name, length and TSS at full effort. */
export function workoutInfo(id: string) {
  let i = infoCache.get(id)
  if (!i) {
    const raw = planById(id)
    const s = raw ? planStats(parsePlan(raw).blocks) : { total: 0, tss: 0 }
    i = { name: raw?.name ?? id, secs: s.total, tss: Math.round(s.tss) }
    infoCache.set(id, i)
  }
  return i
}

/**
 * How the rider's plan went: sessions ridden (inside or out) of those scheduled, and whether its weeks are over and at least
 * `CFG.trainingPlan.gradFrac` of them were ridden (the Plan Graduate badge). Null with no plan.
 */
export function planDone(
  pick: PlanPick | undefined,
  tp: TrainingPlan | undefined,
  rides: RideLite[],
  now = Date.now(),
) {
  if (!pick || !tp) return null
  const today = dayKey(now)
  const ss = schedule(tp, pick)
  const done = ss.filter((s) =>
    ['done', 'outside'].includes(sessionState(s, workoutInfo(s.workout), rides, today)),
  ).length
  const need = Math.ceil(ss.length * CFG.trainingPlan.gradFrac)
  return { done, need, graduated: !!ss.length && ss[ss.length - 1].date < today && done >= need }
}
