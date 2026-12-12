import { badges, prTimeline, type Badge } from '../core/badges'
import type { Profile } from '../core/curve'
import { fmtDur } from '../core/powerCurve'
import { h } from './dom'

const day = (iso: string) =>
  new Date(iso).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' })

/** Milestone badges: earned ones in colour with their date, the rest dimmed with what they take. `only` narrows the list. */
export function badgeGrid(p: Profile, title = 'Badges', only: (b: Badge) => boolean = () => true) {
  const all = badges(p).filter(only)
  return h(
    'section',
    { class: 'panel' },
    h(
      'h2',
      { class: 'label' },
      `${title} (${all.filter((b) => b.earned).length} of ${all.length})`,
    ),
    h(
      'div',
      { class: 'badges' },
      ...all.map((b) =>
        h(
          'div',
          { class: `badge ${b.rank}${b.earned ? ' got' : ''}`, title: b.desc },
          h('i', { class: 'medal' }, b.mark),
          h(
            'div',
            {},
            h('b', {}, b.name),
            h('small', {}, b.earned ? (b.date ? `Earned ${day(b.date)}` : 'Earned') : b.desc),
            // How far along a locked badge is, so there is always a next thing within reach.
            !b.earned && b.progress
              ? h(
                  'span',
                  { class: 'badge-prog' },
                  h('i', {
                    style: `width:${Math.min(100, (b.progress[0] / b.progress[1]) * 100)}%`,
                  }),
                  h(
                    'small',
                    {},
                    `${Math.round(b.progress[0]).toLocaleString()} / ${b.progress[1].toLocaleString()}`,
                  ),
                )
              : '',
          ),
        ),
      ),
    ),
  )
}

/** The days power bests were set, newest first: one line a day, with its biggest jump. */
export function prTimelinePanel(p: Profile) {
  const days: ReturnType<typeof prTimeline>[] = []
  for (const e of prTimeline(p)) {
    const last = days[days.length - 1]
    if (last && last[0].date.slice(0, 10) === e.date.slice(0, 10)) last.push(e)
    else days.push([e])
  }
  const row = (es: (typeof days)[number]) => {
    const ups = es.filter((e) => e.prev != null)
    const top = ups.sort((a, b) => b.w - b.prev! - (a.w - a.prev!))[0]
    const n = es.length
    return h(
      'li',
      {},
      h('time', {}, day(es[0].date)),
      h(
        'span',
        {},
        h(
          'b',
          {},
          ups.length ? `${n} new best${n > 1 ? 's' : ''}` : `First bests at ${n} durations`,
        ),
        h(
          'small',
          {},
          top
            ? ` biggest ${fmtDur(top.d)} +${top.w - top.prev!} W (${top.w} W)`
            : ' ' + es.map((x) => `${fmtDur(x.d)} ${x.w} W`).join(' · '),
        ),
      ),
    )
  }
  if (!days.length) return ''
  return h(
    'section',
    { class: 'panel' },
    h('h2', { class: 'label' }, 'New bests by day'),
    h('ol', { class: 'timeline' }, ...days.slice(0, 10).map(row)),
  )
}
