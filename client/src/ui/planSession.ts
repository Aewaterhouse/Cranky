import type { Profile } from '../core/curve'
import { saveProfile } from '../core/profile'
import {
  addDays,
  monday,
  moveSession,
  toggleOutside,
  workoutInfo,
  type Session,
  type SessionState,
} from '../core/trainingPlan'
import { h } from './dom'
import { modal } from './toast'

/** What the calendar's sessions need: the plan's sessions, its first and last day, and how to redraw. */
export interface CalCtx {
  p: Profile
  sessions: Session[]
  first: string
  last: string
  today: string
  go: (workout: string) => void
  redraw: () => void
}

export const dayLabel = (d: string) =>
  new Date(`${d}T12:00`).toLocaleDateString('en-AU', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
export const sub = (id: string) => {
  const i = workoutInfo(id)
  return `${Math.round(i.secs / 60)} min · ${i.tss} TSS`
}

const save = (c: CalCtx) => (saveProfile(c.p), c.redraw())

/** Makes a calendar day take a dragged session. */
export function dropTarget(c: CalCtx, cell: HTMLElement, date: string) {
  cell.ondragover = (e) => (e.preventDefault(), cell.classList.add('drop'))
  cell.ondragleave = () => cell.classList.remove('drop')
  cell.ondrop = (e) => {
    e.preventDefault()
    const planned = e.dataTransfer?.getData('text/plain')
    if (!planned) return
    moveSession(c.p.plan!, c.sessions, planned, date)
    save(c)
  }
}

/** Lets a session be dragged to another day (desktop). */
export function draggable(cell: HTMLElement, s: Session) {
  cell.draggable = true
  cell.ondragstart = (e) => e.dataTransfer?.setData('text/plain', s.planned)
}

/** Tapping a session: ride it, move it to another day, or mark it ridden outside. */
export function sessionSheet(c: CalCtx, s: Session, st: SessionState) {
  const body = h('div', { class: 'pl-sheet' })
  const close = modal(workoutInfo(s.workout).name, body)
  const act = (fn: () => void) => () => (fn(), close(), save(c))
  const days = () => {
    const m = monday(s.date)
    const ds = Array.from({ length: 14 }, (_, i) => addDays(m, i)).filter(
      (d) => d >= c.first && d <= c.last,
    )
    body.replaceChildren(
      h(
        'div',
        { class: 'pl-move' },
        ...ds.map((d) => {
          const there = c.sessions.find((x) => x.date === d && x !== s)
          return h(
            'button',
            {
              class: d === s.date ? 'on' : '',
              disabled: d === s.date,
              onclick: act(() => moveSession(c.p.plan!, c.sessions, s.planned, d)),
            },
            h('b', {}, dayLabel(d)),
            there ? h('small', { class: 'dim' }, `⇄ ${workoutInfo(there.workout).name}`) : '',
          )
        }),
      ),
    )
  }
  body.replaceChildren(
    h('p', { class: 'dim' }, `${dayLabel(s.date)} · ${sub(s.workout)}`),
    h(
      'div',
      { class: 'row' },
      h('button', { class: 'primary', onclick: () => (close(), c.go(s.workout)) }, 'Ride it'),
      st === 'done' ? '' : h('button', { onclick: days }, 'Move to…'),
      st === 'done' || s.date > c.today
        ? ''
        : h(
            'button',
            { onclick: act(() => toggleOutside(c.p.plan!, s.planned)) },
            s.outside ? 'Undo rode outside' : 'Rode outside',
          ),
    ),
  )
}
