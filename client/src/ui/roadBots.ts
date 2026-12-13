import { CFG } from '../config'
import type { BotAgg, BotGrade, BotKind, RoadLobby } from '../net/protocol'
import { h, seg } from './dom'

const GRADES: [BotGrade, string][] = [
  ['E', 'Easy'],
  ['D', 'Beginner'],
  ['C', 'Club'],
  ['B', 'Strong'],
  ['A', 'Racer'],
]
const AGGS: [BotAgg, string][] = [
  ['calm', 'Calm'],
  ['balanced', 'Balanced'],
  ['aggressive', 'Aggressive'],
  ['chaos', 'Chaos'],
]
const KINDS: Record<BotKind, string> = {
  sprinter: 'Sprinter',
  puncher: 'Puncher',
  allrounder: 'All-rounder',
  rouleur: 'Rouleur',
  climber: 'Climber',
  domestique: 'Domestique',
}

/** The road lobby's bots: how many, how strong, how keen to attack, and who they are (no watts). */
export function roadBots(send: (n: number, grade?: BotGrade, agg?: BotAgg) => void) {
  let n = 0
  const count = h('b', {}, '0')
  const btn = (d: number, label: string) =>
    h(
      'button',
      {
        class: 'ghost',
        'aria-label': label,
        onclick: () => send(Math.max(0, Math.min(CFG.road.seats - 1, n + d))),
      },
      d < 0 ? '−' : '+',
    )
  const countRow = h(
    'div',
    { class: 'bot-row' },
    h('span', {}, 'Bots'),
    btn(-1, 'One bot fewer'),
    count,
    btn(1, 'One more bot'),
  )
  const grade = seg<BotGrade>(
    GRADES.map(([g, name]): [BotGrade, Node] => [g, h('span', {}, name, h('small', {}, g))]),
    'C',
    (g) => send(n, g),
    'diff grade',
  )
  const agg = seg<BotAgg>(AGGS, 'balanced', (a) => send(n, undefined, a), 'diff agg')
  const opts = h('div', { class: 'bot-opts' }, grade, agg)
  const note = h('small', { class: 'dim' })
  const list = h('div', { class: 'bot-list' })
  const el = h('div', { class: 'road-bots' }, countRow, opts, note, list)

  const update = (m: RoadLobby, isHost: boolean) => {
    const bots = m.riders.filter((r) => r.bot)
    n = bots.length
    count.textContent = String(n)
    grade.set(m.grade ?? 'C')
    agg.set(m.agg ?? 'balanced')
    grade.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('sugg', b.dataset.v === m.suggest)
    })
    countRow.hidden = opts.hidden = !isHost
    const name = (g?: BotGrade) => GRADES.find((x) => x[0] === g)?.[1] ?? ''
    const keen = AGGS.find((x) => x[0] === m.agg)?.[1] ?? ''
    note.textContent = isHost ? '' : n ? `${n} bots · ${name(m.grade)} · ${keen}` : ''
    list.replaceChildren(
      ...bots.map((r) =>
        h(
          'div',
          { class: 'bot-line', title: r.line ?? '' },
          h('b', {}, r.name),
          r.nick ? h('span', {}, `“${r.nick}”`) : '',
          h('small', {}, r.kind ? KINDS[r.kind] : ''),
        ),
      ),
    )
  }
  return Object.assign(el, { update })
}
