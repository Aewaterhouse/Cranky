import { CFG } from '../config'
import { h } from './dom'

const H = CFG.road.handicap
export const pct = (x: number) => `${Math.round(x * 100)}%`

/** A handicap effort share `by` steps on, kept on the step and in range. */
export const nextShare = (x: number, by: number) =>
  Math.min(H.max, Math.max(H.min, +(Math.round(x / H.step + by) * H.step).toFixed(2)))

/** A compact − 85% + stepper; `set` gets the next share. `dim` marks a rider on the room's share. */
export function shareStep(x: number, set: (x: number) => void, dim = false) {
  const btn = (by: number, label: string) =>
    h(
      'button',
      { class: 'ghost', 'aria-label': label, onclick: () => set(nextShare(x, by)) },
      by < 0 ? '−' : '+',
    )
  return h(
    'span',
    { class: `share-step${dim ? ' dim' : ''}` },
    btn(-1, 'Easier'),
    h('b', {}, pct(x)),
    btn(1, 'Harder'),
  )
}
