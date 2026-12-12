import { api } from '../core/api'
import type { Profile } from '../core/curve'
import { dayKey } from '../core/day'
import { importWorkout } from '../core/workoutImport'
import type { Plan } from '../types'
import { h } from './dom'
import { minsLabel } from './planPicker'

interface IcuWorkout {
  id: number
  date: string
  name: string
  zwo: string
}

/** Today's planned ride on intervals.icu as a Plan, or null (not connected, nothing today, or unreadable). */
export async function icuToday(ftp: number, now = Date.now()): Promise<Plan | null> {
  const r = await api<{ workouts: IcuWorkout[] }>('/api/intervals/planned').catch(() => null)
  const w = r?.workouts.find((x) => x.date === dayKey(now))
  if (!w) return null
  try {
    return { ...importWorkout(w.name, w.zwo, ftp), id: `icu-${w.id}`, name: w.name }
  } catch {
    return null
  }
}

/** "intervals.icu · name · 60 min · Ride it", or nothing when there's no planned ride today. */
export function icuTodayRow(p: Profile, ride: (plan: Plan) => void) {
  const row = h('div', { class: 'panel icu-today', hidden: true })
  void icuToday(p.ftp).then((plan) => {
    if (!plan) return
    row.replaceChildren(
      h('span', {}, h('small', { class: 'dim' }, 'intervals.icu'), ' · ', h('b', {}, plan.name)),
      h('small', { class: 'dim' }, minsLabel(plan.blocks)),
      h('button', { class: 'primary', onclick: () => ride(plan) }, 'Ride it'),
    )
    row.hidden = false
  })
  return row
}
