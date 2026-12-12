import { isMine, myPlans, PLANS, removeMyPlan, saveMyPlan } from '../content'
import { importWorkout } from '../core/workoutImport'
import { blockTarget, parsePlan, planTotal } from '../core/plan'
import type { Block, Plan, Tier } from '../types'
import { h } from './dom'
import { planGraph, zoneColour } from './planGraph'
import { openBuilder } from './builder'
import { toast } from './toast'

const mid = (b: Block, tier: Tier = 'hard') => blockTarget(b, tier, b.dur / 2)
export const minsLabel = (blocks: Block[]) => `${Math.round(planTotal(blocks) / 60)} min`

/** Tag text → the goal group it names, so a card under that group's heading need not repeat it. */
const TAG_GOAL: Record<string, string> = {
  'sweet spot': 'sweet-spot',
  threshold: 'threshold',
  VO2: 'vo2',
  tempo: 'tempo',
  endurance: 'endurance',
}

export interface TagOpts {
  /** A Zombie Bus ride: sprints are roadblocks and free blocks are servo stops. */
  bus?: boolean
  /** Leave out a tag that only repeats the plan's goal group. */
  inGroup?: boolean
}

/** Small badges derived from the blocks: intensity first, then what is in the plan. */
export function planTags(p: Plan, o: TagOpts = {}): { t: string; c?: string }[] {
  const bl = p.blocks
  const work = bl.filter((b) => mid(b) != null)
  const wsum = work.reduce((s, b) => s + b.dur, 0) || 1
  const avg = work.reduce((s, b) => s + mid(b)! * b.dur, 0) / wsum
  const rb = bl.filter((b) => b.type === 'sprint').length
  // Fourth-power mean (like normalised power) so hard efforts count for more than easy time.
  const np = (work.reduce((s, b) => s + mid(b)! ** 4 * b.dur, 0) / wsum) ** 0.25
  // Sprints carry no target, so the goal sets a floor: all-out work is never easy, recovery never hard.
  const floor = p.goal === 'sprint' || p.goal === 'vo2' ? 0.85 : 0
  const score =
    p.goal === 'recovery' ? Math.min(np, 0.69) : Math.max(np + (rb >= 5 ? 0.1 : 0), floor)
  const level = score < 0.7 ? 'Easy' : score < 0.85 ? 'Moderate' : score < 0.95 ? 'Hard' : 'Brutal'
  const tags: { t: string; c?: string }[] = [{ t: `${level} workout`, c: zoneColour(score + 0.05) }]
  if (rb) tags.push({ t: `${rb} ${o.bus ? 'roadblock' : 'sprint'}${rb > 1 ? 's' : ''}` })
  const has = (lo: number, hi: number, dur: number) =>
    bl.some((b) => {
      const m = mid(b)
      return b.type !== 'over-under' && b.dur >= dur && m != null && m >= lo && m < hi
    })
  if (bl.some((b) => b.type === 'over-under')) tags.push({ t: 'over-unders' })
  if (has(0.84, 0.97, 300)) tags.push({ t: 'sweet spot' })
  if (has(0.97, 1.1, 180)) tags.push({ t: 'threshold' })
  if (has(1.1, 9, 60)) tags.push({ t: 'VO2' })
  if (has(0.75, 0.84, 300)) tags.push({ t: 'tempo' })
  if (avg < 0.7 && score < 0.7 && tags.length === 1) tags.push({ t: 'endurance' })
  if (o.bus && bl.some((b) => b.type === 'free')) tags.push({ t: 'servo stop' })
  return tags.filter((x, i) => !i || !o.inGroup || TAG_GOAL[x.t] !== p.goal)
}

export const tagEls = (p: Plan, o?: TagOpts) =>
  planTags(p, o).map((x, i) =>
    h('span', { class: `tag${i ? '' : ' lvl'}`, style: x.c ? `--c:${x.c}` : undefined }, x.t),
  )

/** Watts for the plan's main effort, e.g. "228–252 W": the target block that weighs most
 *  once its repeats are added up, with hard time counting for more (fourth power, like NP). */
export function mainWatts(p: Plan, tier: Tier, ftp: number) {
  if (p.goal === 'sprint' && p.blocks.some((b) => b.type === 'sprint')) return 'All out'
  const load = new Map<string, { b: Block; w: number }>()
  for (const b of p.blocks.filter((b) => mid(b) != null)) {
    const k = JSON.stringify([b.type, b.pct, b.step])
    const e = load.get(k) ?? { b, w: 0 }
    load.set(k, { b: e.b, w: e.w + mid(b)! ** 4 * b.dur })
  }
  const b = [...load.values()].sort((x, y) => y.w - x.w)[0]?.b
  if (!b) return '–'
  const at = b.type === 'ramp' ? [0, b.dur] : b.type === 'over-under' ? [0, b.step!] : [0]
  const w = at.map((s) => Math.round(blockTarget(b, tier, s)! * ftp))
  return w[1] && w[1] !== w[0] ? `${Math.min(...w)}–${Math.max(...w)} W` : `${w[0]} W`
}

/** Goal groups in display order: [goal, title]. */
const GOALS = [
  ['bus', 'Bus runs'],
  ['sweet-spot', 'Sweet spot'],
  ['threshold', 'Threshold'],
  ['vo2', 'VO2 max'],
  ['sprint', 'Sprint'],
  ['tempo', 'Tempo'],
  ['endurance', 'Endurance'],
  ['recovery', 'Recovery'],
] as const

export interface PickerOpts {
  plan: string
  /** The crew game: Zombie Bus puts bus runs on top, a Watch Party leaves them out. Solo has them last. */
  game?: 'bus' | 'watch'
  /** Show imported workouts and the import button (solo only). Needs the rider's FTP for .erg files. */
  mineFtp?: number
  onChange(plan: string): void
}

/** Plan cards in goal groups, always as written. `set()` moves the selection without firing `onChange`. */
export function planPicker(o: PickerOpts) {
  let { plan } = o
  const cards = new Map<string, HTMLElement>()
  const card = (id: string) => {
    const p = parsePlan(PLANS.find((x) => x.id === id))
    const el = h(
      'button',
      { class: 'plan-card', 'aria-pressed': 'false', onclick: () => pick(id) },
      h('div', { class: 'pg' }, planGraph(p.blocks)),
      h(
        'div',
        { class: 'ttl' },
        h('b', {}, p.name),
        h('span', { class: 'dur' }, minsLabel(p.blocks)),
      ),
      h('p', {}, p.desc ?? ''),
      h('div', { class: 'tags' }, ...tagEls(p, { bus: o.game === 'bus', inGroup: true })),
      h('span', { class: 'tick' }, '✓'),
    )
    cards.set(id, el)
    return el
  }
  const paint = () => {
    for (const [id, el] of cards) {
      el.classList.toggle('on', id === plan)
      el.setAttribute('aria-pressed', String(id === plan))
    }
  }
  const pick = (id: string) => {
    plan = id
    paint()
    o.onChange(id)
  }
  const group = (title: string, ids: string[]) =>
    h(
      'section',
      { class: 'pp-group' },
      h('h3', { class: 'label' }, title),
      h('div', { class: 'pp-grid' }, ...ids.map(card)),
    )
  const ids = PLANS.filter((p) => p.goal !== 'test' && !isMine(p.id)).map((p) => p.id)
  const goalOf = (id: string) =>
    isMine(id) ? 'mine' : (PLANS.find((p) => p.id === id)?.goal ?? 'endurance')
  const order = o.game === 'bus' ? GOALS : o.game ? GOALS.slice(1) : [...GOALS.slice(1), GOALS[0]]
  const groups = new Map(
    order.map(
      ([g, title]) =>
        [
          g,
          group(
            title,
            ids.filter((i) => goalOf(i) === g),
          ),
        ] as const,
    ),
  )
  const shown = (g: string) => (groups.has(g as never) ? g : 'all')
  let filter = shown(goalOf(plan))
  const filterChips = h(
    'div',
    { class: 'chips', role: 'radiogroup', 'aria-label': 'Goal' },
    ...[['all', 'All'] as const, ...order].map(([g, title]) =>
      h(
        'button',
        {
          class: 'chip-sel',
          role: 'radio',
          'data-g': g,
          onclick: () => ((filter = g), showGroups()),
        },
        title,
      ),
    ),
  )
  const showGroups = () => {
    for (const [g, sec] of groups) sec.hidden = filter !== 'all' && filter !== g
    filterChips
      .querySelectorAll('button')
      .forEach((b) => b.classList.toggle('on', b.dataset.g === filter))
  }
  showGroups()
  const mineGrid = h('div', { class: 'pp-grid' })
  const file = h('input', { type: 'file', accept: '.zwo,.erg,.mrc', hidden: true })
  file.addEventListener('change', async () => {
    const f = file.files?.[0]
    file.value = ''
    if (!f) return
    try {
      const p = importWorkout(f.name, await f.text(), o.mineFtp ?? 200)
      saveMyPlan(p)
      fillMine()
      pick(p.id)
      toast(`Imported ${p.name}`, 'good')
    } catch (e) {
      toast((e as Error).message, 'bad')
    }
  })
  const built = (p: Plan) => {
    fillMine()
    pick(p.id)
  }
  const fillMine = () => {
    for (const id of [...cards.keys()].filter(isMine)) cards.delete(id)
    mineGrid.replaceChildren(
      ...myPlans().map((p) => {
        const c = card(p.id)
        const x = h('span', { class: 'pp-del', title: 'Remove', role: 'button' }, '✕')
        x.addEventListener('click', (e) => {
          e.stopPropagation()
          removeMyPlan(p.id)
          fillMine()
          if (plan === p.id) pick(ids[0])
          else paint()
        })
        const ed = h('span', { class: 'pp-del pp-edit', title: 'Edit', role: 'button' }, '✎')
        ed.addEventListener('click', (e) => {
          e.stopPropagation()
          if (p.edit) openBuilder(p, built)
          else toast('Only workouts from the builder can be edited', 'bad')
        })
        c.append(ed, x)
        return c
      }),
      h(
        'button',
        { class: 'plan-card pp-import', onclick: () => openBuilder(null, built) },
        h('b', {}, '+ Build workout'),
      ),
      h(
        'button',
        { class: 'plan-card pp-import', onclick: () => file.click() },
        h('b', {}, '+ Import workout'),
        h('p', {}, '.zwo, .erg or .mrc file'),
      ),
    )
  }
  const mine = h(
    'section',
    { class: 'pp-group' },
    h('h3', { class: 'label' }, 'My workouts'),
    mineGrid,
    file,
  )
  if (o.mineFtp) fillMine()
  const el = h(
    'div',
    { class: 'picker' },
    h('div', { class: 'pp-len' }, h('span', { class: 'label' }, 'Goal'), filterChips),
    ...groups.values(),
    ...(o.mineFtp ? [mine] : []),
  )
  paint()
  return Object.assign(el, {
    set(id: string) {
      if (id === plan) return
      if (filter !== 'all') filter = shown(goalOf(id))
      plan = id
      showGroups()
      paint()
    },
  })
}
