import { TRAINING_PLANS } from '../content'
import type { Profile } from '../core/curve'
import { dayKey } from '../core/day'
import { saveProfile } from '../core/profile'
import { perWeek, WEEKDAYS } from '../core/trainingPlan'
import { h } from './dom'

const MON_FIRST = [1, 2, 3, 4, 5, 6, 0]
const DEFAULT_DAYS = [2, 4, 6]

/** Choose a plan, a start day and riding weekdays. */
export function picker(p: Profile, redraw: () => void) {
  let id = TRAINING_PLANS[0].id
  const days = new Set(DEFAULT_DAYS)
  const date = h('input', { type: 'date', value: dayKey(Date.now()), 'aria-label': 'Start date' })
  const go = h('button', { class: 'primary' }, 'Start plan')
  const hint = h('p', { class: 'dim' })
  const cards = h('div', { class: 'pl-cards' })
  const dayBtns = h('div', { class: 'pl-days' })
  const paint = () => {
    const tp = TRAINING_PLANS.find((x) => x.id === id)!
    const need = perWeek(tp)
    cards.replaceChildren(
      ...TRAINING_PLANS.map((x) =>
        h(
          'button',
          { class: `pl-card${x.id === id ? ' on' : ''}`, onclick: () => ((id = x.id), paint()) },
          h('span', { class: 'big-emoji' }, x.emoji),
          h(
            'span',
            {},
            h('b', {}, x.name),
            h('small', {}, `${x.weeks.length} weeks · ${perWeek(x)} rides a week`),
            h('span', { class: 'dim' }, x.blurb),
          ),
        ),
      ),
    )
    dayBtns.replaceChildren(
      ...MON_FIRST.map((d) =>
        h(
          'button',
          {
            class: days.has(d) ? 'on' : '',
            'aria-pressed': String(days.has(d)),
            onclick: () => (days.has(d) ? days.delete(d) : days.add(d), paint()),
          },
          WEEKDAYS[d],
        ),
      ),
    )
    hint.textContent = `Pick at least ${need} days.`
    go.disabled = days.size < need || !date.value
  }
  date.oninput = paint
  go.onclick = () => {
    p.plan = { id, start: date.value, days: [...days].sort() }
    saveProfile(p)
    redraw()
  }
  paint()
  return h(
    'div',
    {},
    cards,
    h(
      'section',
      { class: 'panel' },
      h('h2', { class: 'label' }, 'When do you ride?'),
      dayBtns,
      hint,
      h('label', { class: 'pl-start' }, 'Start on ', date),
      go,
    ),
  )
}
