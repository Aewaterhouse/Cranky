import { TRAINING_PLANS } from '../content'
import { api } from '../core/api'
import type { Profile } from '../core/curve'
import { dayKey } from '../core/day'
import { saveProfile } from '../core/profile'
import {
  addDays,
  firstMonday,
  schedule,
  sessionState,
  workoutInfo,
  type RideLite,
  type Session,
  type SessionState,
} from '../core/trainingPlan'
import { h } from './dom'
import { dayLabel, draggable, dropTarget, sessionSheet, sub, type CalCtx } from './planSession'
import { picker } from './planStart'
import { modal } from './toast'

/** Opens a workout (by id) in the solo player. */
type Go = (workout: string) => void
const STATE: Record<SessionState, string> = {
  done: '✓ Done',
  outside: 'Rode outside',
  missed: 'Missed',
  today: 'Today',
  upcoming: '',
}

/** Rides to match sessions against: the server's history, or this device's when offline. */
const loadRides = (p: Profile): Promise<RideLite[]> =>
  api<RideLite[]>('/api/rides').then(
    (rs) => rs.filter((r) => !r.test),
    () => p.rides,
  )

/** The rider's plan and its sessions, or null when they are on none. */
function active(p: Profile) {
  const tp = p.plan && TRAINING_PLANS.find((x) => x.id === p.plan!.id)
  return tp ? { tp, sessions: schedule(tp, p.plan!) } : null
}

/** "Today's workout" on the Ride tab: today's session, or the next one, with a Start button. */
export function todayCard(p: Profile, go: Go, open: () => void) {
  const card = h('section', { class: 'panel today-plan' })
  const a = active(p)
  if (!a) return card
  const paint = (rides: RideLite[]) => {
    const today = dayKey(Date.now())
    const s = a.sessions.find((x) => x.date >= today)
    const st = s && sessionState(s, workoutInfo(s.workout), rides, today)
    const done = a.sessions.filter(
      (x) => sessionState(x, workoutInfo(x.workout), rides, today) === 'done',
    )
    card.replaceChildren(
      h('h2', { class: 'label' }, `${a.tp.emoji} ${a.tp.name}`),
      h(
        'div',
        { class: 'tp-row' },
        s
          ? h(
              'span',
              {},
              h(
                'small',
                { class: 'dim' },
                s.date === today ? 'Today’s workout' : `Rest day. Next up, ${dayLabel(s.date)}`,
              ),
              h('b', {}, workoutInfo(s.workout).name),
              h('small', { class: 'dim' }, sub(s.workout)),
            )
          : h(
              'span',
              {},
              h('b', {}, 'Plan finished!'),
              `${done.length} of ${a.sessions.length} sessions done.`,
            ),
        h('button', { class: 'ghost', onclick: open }, '📅 Calendar'),
        !s
          ? ''
          : st === 'done' || st === 'outside'
            ? h('span', { class: 'tp-done' }, st === 'done' ? '✓ Done. Nice work.' : 'Rode outside')
            : h(
                'button',
                { class: 'primary', onclick: () => go(s.workout) },
                s.date === today ? 'Start' : 'Ride it now',
              ),
      ),
    )
  }
  paint([])
  loadRides(p).then(paint)
  return card
}

function sessionCell(c: CalCtx, s: Session | undefined, date: string, st: SessionState | 'rest') {
  const kids = [h('small', {}, dayLabel(date))]
  const cell = !s
    ? h('div', { class: 'pl-day rest' }, ...kids, h('span', {}, '–'))
    : h(
        'button',
        { class: `pl-day ${st}`, onclick: () => sessionSheet(c, s, st as SessionState) },
        ...kids,
        h('b', {}, workoutInfo(s.workout).name),
        h('span', { class: 'dim' }, sub(s.workout)),
        h('em', {}, STATE[st as SessionState] ?? ''),
      )
  if (s && st !== 'done') draggable(cell, s)
  if (date >= c.first && date <= c.last) dropTarget(c, cell, date)
  if (date === c.today) cell.classList.add('is-today')
  return cell
}

/** The calendar: every plan week as a row of seven days, Monday first; tap or drag a session to move it. */
function calendar(p: Profile, go: Go, redraw: () => void) {
  const a = active(p)!
  const pick = p.plan!
  const first = firstMonday(a.tp, pick)
  const root = h('div', { class: 'plan-cal' })
  const paint = (rides: RideLite[]) => {
    const today = dayKey(Date.now())
    const c: CalCtx = {
      p,
      sessions: a.sessions,
      first,
      last: addDays(first, a.tp.weeks.length * 7 - 1),
      today,
      go,
      // Keep the rider's place after a move or a mark.
      redraw: () => {
        const y = scrollY
        redraw()
        scrollTo(0, y)
      },
    }
    const state = new Map(
      a.sessions.map((s) => [s.date, sessionState(s, workoutInfo(s.workout), rides, today)]),
    )
    const count = (k: SessionState) => [...state.values()].filter((v) => v === k).length
    const nowWeek = Math.floor(
      (Date.parse(`${today}T12:00`) - Date.parse(`${first}T12:00`)) / 864e5 / 7,
    )
    const days = (w: number) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d))
    // "2/3 ✓" per week: sessions done (or ridden outside) of those planned.
    const tally = (w: number) => {
      const mine = days(w).filter((d) => state.has(d))
      const done = mine.filter((d) => ['done', 'outside'].includes(state.get(d)!)).length
      return `${done}/${mine.length}${done === mine.length && mine.length ? ' ✓' : ''}`
    }
    const out = count('outside')
    root.replaceChildren(
      h(
        'p',
        { class: 'lede' },
        nowWeek < 0
          ? `Starts ${dayLabel(a.sessions[0]?.planned ?? first)}.`
          : nowWeek >= a.tp.weeks.length
            ? 'Plan finished.'
            : `Week ${nowWeek + 1} of ${a.tp.weeks.length}.`,
        ` ${count('done')} done,${out ? ` ${out} outside,` : ''} ${count('missed')} missed, ${count('upcoming') + count('today')} to go.`,
      ),
      ...a.tp.weeks.map((_, w) =>
        h(
          'section',
          { class: `panel pl-week${w === nowWeek ? ' now' : ''}` },
          h(
            'h2',
            { class: 'label' },
            w === nowWeek ? `Week ${w + 1} · this week` : `Week ${w + 1}`,
            h('span', { class: 'pl-tally' }, tally(w)),
          ),
          h(
            'div',
            { class: 'pl-grid' },
            ...days(w).map((d) => {
              const s = a.sessions.find((x) => x.date === d)
              return sessionCell(c, s, d, s ? state.get(d)! : 'rest')
            }),
          ),
        ),
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            onclick: () => (
              (p.plan = { ...pick, start: today, moved: {}, outside: [] }),
              saveProfile(p),
              redraw()
            ),
          },
          'Restart from today',
        ),
        h('button', { class: 'ghost danger', onclick: () => leave(p, redraw) }, 'Leave plan'),
      ),
    )
  }
  paint([])
  loadRides(p).then(paint)
  return root
}

function leave(p: Profile, redraw: () => void) {
  const close = modal(
    'Leave this plan?',
    h('p', {}, 'Your rides stay in your history.'),
    h(
      'div',
      { class: 'row' },
      h('button', { onclick: () => close() }, 'Stay on it'),
      h(
        'button',
        { class: 'primary', onclick: () => (delete p.plan, saveProfile(p), close(), redraw()) },
        'Leave plan',
      ),
    ),
  )
}

/** The Training plan screen: the picker, or the calendar of the plan the rider is on. */
export function planScreen(p: Profile, go: Go, back: () => void) {
  const body = h('div')
  const redraw = () => {
    const a = active(p)
    scrollTo(0, 0)
    body.replaceChildren(
      h('h1', {}, a ? `${a.tp.emoji} ${a.tp.name}` : 'Training plans'),
      a ? calendar(p, go, redraw) : picker(p, redraw),
    )
  }
  redraw()
  return h(
    'div',
    { class: 'plan-screen' },
    h('button', { class: 'back', onclick: back }, '← Back'),
    body,
  )
}
