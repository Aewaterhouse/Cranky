import type { RideSummary } from '../core/ride'
import { repeats } from '../core/repeats'
import { fmt, h, pctStr } from './dom'

type Stat = RideSummary['blocks'][number]
const same = (a: Stat, b: Stat) =>
  a.label === b.label && a.type === b.type && a.avgTarget === b.avgTarget

/** One row for a block, or for the same block of every repeat in a set ("Sprint × 8"), totalled. */
function row(bs: Stat[]) {
  const b = bs[0]
  const secs = bs.reduce((t, x) => t + x.secs, 0) || 1
  const avg = (f: (x: Stat) => number) => bs.reduce((t, x) => t + f(x) * x.secs, 0) / secs
  const comp = avg((x) => x.compliance)
  const scored = b.type !== 'sprint' && b.type !== 'free'
  return h(
    'tr',
    {},
    h('td', {}, b.label, bs.length > 1 ? h('small', { class: 'dim' }, ` × ${bs.length}`) : ''),
    h('td', {}, fmt(bs.reduce((t, x) => t + x.secs, 0))),
    h('td', {}, b.avgTarget ? `${b.avgTarget} W` : '–'),
    h('td', {}, `${Math.round(avg((x) => x.avgPower))} W`),
    h(
      'td',
      {},
      scored
        ? h(
            'span',
            { class: `res-comp ${comp >= 0.85 ? 'good' : 'miss'}` },
            h('i', { style: `width:${comp * 100}%` }),
            pctStr(comp),
          )
        : '–',
    ),
    h('td', {}, fmt(bs.reduce((t, x) => t + x.inBandSecs, 0))),
  )
}

/** The per-block table of the results screen: time, target, average, compliance and time in zone. */
export function blocksCard(s: RideSummary) {
  let i = 0
  const rows = repeats(s.blocks, same).flatMap((g) => {
    const at = i
    i += g.rep * g.items.length
    return g.items.map((_, j) =>
      row(Array.from({ length: g.rep }, (_, r) => s.blocks[at + r * g.items.length + j])),
    )
  })
  return h(
    'div',
    { class: 'card' },
    h('h2', {}, 'Blocks'),
    h(
      'table',
      {},
      h(
        'tr',
        {},
        ...['Block', 'Time', 'Target', 'Avg', 'Compliance', 'In zone'].map((x) => h('th', {}, x)),
      ),
      ...rows,
    ),
  )
}
