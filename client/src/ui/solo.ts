import { blockTarget, planTotal } from '../core/plan'
import { repeats } from '../core/repeats'
import type { Profile } from '../core/curve'
import type { Block, Plan } from '../types'
import { fmt, h } from './dom'
import { planFor, type HomeActions } from './home'
import { planGraph } from './planGraph'
import { repStepper } from './repStepper'
import { mainWatts, minsLabel, planPicker, tagEls } from './planPicker'
import { needTrainer } from './trainer'
import { icuTodayRow } from './icuToday'
import { fatigueWatts } from '../modes/drill/fatigueTest'

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const same = (a: Block, b: Block) => JSON.stringify(a) === JSON.stringify(b)

function blockWatts(b: Block, ftp: number) {
  if (b.type === 'sprint') return 'all out'
  if (b.type === 'free') return 'free ride'
  const at = b.type === 'ramp' ? [0, b.dur] : b.type === 'over-under' ? [0, b.step!] : [0]
  const w = at.map((s) => Math.round(blockTarget(b, 'hard', s)! * ftp))
  return w[1] && w[1] !== w[0] ? `${w[0]}–${w[1]} W` : `${w[0]} W`
}

function blockList(plan: Plan, ftp: number) {
  const row = (b: Block) =>
    h(
      'li',
      { class: `blk ${b.type}` },
      h('span', {}, b.label ?? cap(b.type)),
      h('span', { class: 'bd' }, fmt(b.dur)),
      h('span', { class: 'bw' }, blockWatts(b, ftp)),
    )
  return h(
    'ol',
    { class: 'blocks' },
    ...repeats(plan.blocks, same).flatMap((g) =>
      g.rep > 1
        ? [h('li', { class: 'rep' }, `${g.rep} ×`), ...g.items.map((b) => row(b))]
        : g.items.map(row),
    ),
  )
}

/**
 * The FTP and fatigue tests, one line folded so the workouts lead. Open until the rider has set an FTP.
 * The fatigue test rides the same watts every run, set by the first real one.
 */
function testsCard(p: Profile, act: HomeActions) {
  const fw = p.fatigueTest?.w ?? fatigueWatts(planFor('fatigue-test'), p.ftp)
  const tests: [string, string, string][] = [
    ['ftp-ramp-test', 'Ramp test', 'About 25 min'],
    ['ftp-20min-test', '20 minute test', 'About 70 min'],
    ['fatigue-test', 'Fatigue test', `10 min at ${fw} W. Chest strap on.`],
  ]
  return h(
    'details',
    { class: 'panel ftp-card', open: !(p.ftpHistory?.length > 0) },
    h('summary', { class: 'label' }, `Tests · FTP ${p.ftp} W`),
    h(
      'div',
      { class: 'ftp-opts' },
      ...tests.map(([id, name, what]) =>
        h(
          'div',
          { class: 'ftp-opt' },
          h('b', {}, name),
          h('span', { class: 'dim' }, what),
          h('button', { onclick: needTrainer(() => act.drill(planFor(id))) }, 'Start'),
        ),
      ),
    ),
  )
}

/** Solo workout setup: pick a plan, see what you are in for, go. */
export function soloSetup(p: Profile, act: HomeActions, back: () => void) {
  let id = 'ss-15'
  const summary = h('section', { class: 'panel summary' })
  const startLabel = h('span', { class: 'sb-what' })
  const watts = h('b', {})
  const paint = () => {
    const plan = planFor(id)
    watts.textContent = mainWatts(plan, 'hard', p.ftp)
    startLabel.replaceChildren(h('b', {}, plan.name), ` · ${minsLabel(plan.blocks)}`)
    summary.replaceChildren(
      h('h2', { class: 'label' }, 'Your ride'),
      h(
        'div',
        { class: 'sum-top' },
        h(
          'div',
          { class: 'sum-name' },
          h('h3', {}, plan.name),
          repStepper(id, (i) => ((id = i), paint())),
        ),
        h('div', { class: 'tags' }, ...tagEls(plan)),
      ),
      planGraph(plan.blocks),
      h(
        'div',
        { class: 'sum-stats' },
        h('div', {}, h('b', {}, fmt(planTotal(plan.blocks))), h('span', {}, 'total time')),
        h('div', {}, watts, h('span', {}, `main block at ${p.ftp} W FTP`)),
      ),
      blockList(plan, p.ftp),
    )
  }
  const picker = planPicker({
    plan: id,
    mineFtp: p.ftp,
    onChange: (i) => ((id = i), paint()),
  })
  paint()
  return h(
    'div',
    { class: 'solo-setup' },
    h('button', { class: 'back', onclick: back }, '← Back'),
    h('h1', {}, 'Solo workout'),
    icuTodayRow(p, (plan) => needTrainer(() => act.drill(plan))()),
    testsCard(p, act),
    h('div', { class: 'setup-cols' }, h('div', {}, picker), h('aside', {}, summary)),
    h(
      'div',
      { class: 'startbar' },
      startLabel,
      h(
        'button',
        {
          class: 'primary go',
          onclick: needTrainer(() => act.drill(planFor(id))),
        },
        'Start',
      ),
    ),
  )
}
