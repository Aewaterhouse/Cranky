import { planById } from '../content'
import { repRange, repSet, withReps } from '../core/plan'
import { h } from './dom'

/** `− 3× +` for a workout with one repeat set, calling `onChange` with the new plan id; empty otherwise. */
export function repStepper(id: string, onChange: (id: string) => void) {
  const base = planById(id.split('@')[0])
  const r = base && repRange(base)
  const cur = planById(id)
  const n = cur && repSet(cur)?.rep
  if (!base || !r || !n) return ''
  const step = (d: number, t: string, label: string) =>
    h(
      'button',
      {
        class: 'rep-btn',
        'aria-label': label,
        disabled: n + d < r[0] || n + d > r[1],
        onclick: () => onChange(withReps(base, n + d).id),
      },
      t,
    )
  return h(
    'span',
    { class: 'reps' },
    step(-1, '−', 'Fewer reps'),
    h('b', {}, `${n}×`),
    step(1, '+', 'More reps'),
  )
}
