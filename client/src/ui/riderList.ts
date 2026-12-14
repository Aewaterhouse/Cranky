import { gapText, secsText, type RiderRow } from '../core/hud'
import { h } from './dom'

/**
 * Riders nearby: name, W/kg and the gap to me. Hidden while there are no rows. Any mode can feed it. Race rows
 * (`raceRows`) add the place, "s.t." for my group, and a bot's name in the bot colour.
 */
export function riderList() {
  const el = h('div', { class: 'glass rlist' })
  el.hidden = true
  return {
    el,
    /** `speed` is mine in m/s, for turning gaps in metres into time. */
    set(rows: RiderRow[], speed: number) {
      const race = rows.some((r) => r.place)
      el.hidden = !rows.length
      el.classList.toggle('race', race)
      el.replaceChildren(
        ...rows.map((r) =>
          h(
            'div',
            {
              class: `rrow ${r.me ? 'me' : r.gapM >= 0 ? 'ahead' : 'behind'}${r.ghost ? ' ghost' : ''}${r.bot ? ' bot' : ''}${r.count ? ' grp' : ''}`,
            },
            race ? h('span', { class: 'rp' }, String(r.place)) : '',
            h(
              'span',
              {
                class: 'rn',
                title: r.ghost ? 'Ghost: a best effort ridden again' : r.bot ? 'Bot' : '',
              },
              r.ghost ? '◌ ' : '',
              r.name,
            ),
            h('span', { class: 'rw' }, r.wkg == null || r.count ? '' : r.wkg.toFixed(1)),
            h(
              'span',
              { class: 'rg' },
              r.me
                ? ''
                : r.same
                  ? 's.t.'
                  : r.gapS != null
                    ? secsText(r.gapS)
                    : gapText(r.gapM, speed),
            ),
          ),
        ),
      )
    },
  }
}
