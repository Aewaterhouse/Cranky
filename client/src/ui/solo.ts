import { blockTarget, planTotal } from '../core/plan'
import type { Profile } from '../core/curve'
import type { Block, Plan } from '../types'
import { fmt, h } from './dom'
import { planFor, type HomeActions } from './home'
import { planGraph } from './planGraph'
import { mainWatts, minsLabel, planPicker, tagEls } from './planPicker'
import { needTrainer } from './trainer'
import { icuTodayRow } from './icuToday'
import { fatigueWatts } from '../modes/drill/fatigueTest'

const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
const same = (a: Block, b: Block) => JSON.stringify(a) === JSON.stringify(b)

/** Collapses repeated runs of 1-4 blocks (the flattened sets) into "3 ×" groups. */
function groups(bl: Block[]) {
  const out: { rep: number; blocks: Block[] }[] = []
  for (let i = 0; i < bl.length;) {
    let best = { rep: 1, p: 1 }
    for (let p = 1; p <= 4 && i + 2 * p <= bl.length; p++) {
      let k = 1
      while (
        i + (k + 1) * p <= bl.length &&
        bl.slice(i, i + p).every((b, j) => same(b, bl[i + k * p + j]))
      )
        k++
      if (k > 1 && k * p > best.rep * best.p) best = { rep: k, p }
    }
    out.push({ rep: best.rep, blocks: bl.slice(i, i + best.p) })
    i += best.rep * best.p
  }
  return out
}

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
    ...groups(plan.blocks).flatMap((g) =>
      g.rep > 1
        ? [h('li', { class: 'rep' }, `${g.rep} ×`), ...g.blocks.map((b) => row(b))]
        : g.blocks.map(row),
    ),
  )
}

const FTP_TESTS: [string, string, string][] = [
  ['ftp-ramp-test', 'Ramp test', 'About 25 min'],
  ['ftp-20min-test', '20 minute test', 'About 70 min'],
]

/** Big until you have set an FTP; after that a one-line fold, so the workouts lead. */
function ftpCard(p: Profile, act: HomeActions) {
  const tested = p.ftpHistory?.length > 0
  return h(
    tested ? 'details' : 'section',
    { class: 'panel ftp-card' },
    tested
      ? h('summary', { class: 'label' }, `Test your FTP · now ${p.ftp} W`)
      : h('h2', { class: 'label' }, `Test your FTP · now ${p.ftp} W`),
    h(
      'div',
      { class: 'ftp-opts' },
      ...FTP_TESTS.map(([id, name, what]) =>
        h(
          'div',
          { class: 'ftp-opt' },
          h('b', {}, name),
          h('span', { class: 'dim' }, what),
          h(
            'button',
            { class: 'primary', onclick: needTrainer(() => act.drill(planFor(id))) },
            'Start',
          ),
        ),
      ),
    ),
  )
}

/** The fatigue test: the same watts every run, set by the first real one. */
function fatigueCard(p: Profile, act: HomeActions) {
  const lock = p.fatigueTest
  const w = lock?.w ?? fatigueWatts(planFor('fatigue-test'), p.ftp)
  return h(
    'details',
    { class: 'panel ftp-card' },
    h('summary', { class: 'label' }, `Fatigue test · ${w} W`),
    h(
      'div',
      { class: 'ftp-opts' },
      h(
        'div',
        { class: 'ftp-opt' },
        h('b', {}, 'Submaximal fatigue test'),
        h('span', { class: 'dim' }, '10 min. Chest strap on.'),
        h(
          'button',
          { class: 'primary', onclick: needTrainer(() => act.drill(planFor('fatigue-test'))) },
          'Start',
        ),
      ),
    ),
  )
}

/** Solo workout setup: pick a plan, see what you are in for, go. */
export function soloSetup(p: Profile, act: HomeActions, back: () => void) {
  let id = 'ss-2x15'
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
        h('h3', {}, plan.name),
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
    first: 'workout',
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
    ftpCard(p, act),
    fatigueCard(p, act),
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
