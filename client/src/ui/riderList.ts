import { gapText, secsText, type RiderRow } from '../core/hud'
import { h } from './dom'

/** Sets an element's text only when it changed, so a list redrawn several times a second costs next to nothing. */
const put = (e: Element, text: string) => {
  if (e.textContent !== text) e.textContent = text
}

/**
 * Riders nearby: name, W/kg and the gap to me. Hidden while there are no rows. Any mode can feed it. Race rows
 * (`raceRows`) add the place, "s.t." for my group, and a bot's name in the bot colour. Rows are kept and their
 * text updated in place.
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
      while (el.children.length > rows.length) el.lastElementChild!.remove()
      rows.forEach((r, i) => {
        const row =
          el.children[i] ??
          el.appendChild(
            h(
              'div',
              {},
              h('span', { class: 'rp' }),
              h('span', { class: 'rn' }),
              h('span', { class: 'rw' }),
              h('span', { class: 'rg' }),
            ),
          )
        row.className = `rrow ${r.me ? 'me' : r.gapM >= 0 ? 'ahead' : 'behind'}${r.ghost ? ' ghost' : ''}${r.bot ? ' bot' : ''}${r.count ? ' grp' : ''}`
        const [p, n, w, g] = row.children as unknown as HTMLElement[]
        p.hidden = !race
        put(p, String(r.place ?? ''))
        put(n, `${r.ghost ? '◌ ' : ''}${r.name}`)
        n.title = r.ghost ? 'Ghost: a best effort ridden again' : r.bot ? 'Bot' : ''
        put(w, r.wkg == null || r.count ? '' : r.wkg.toFixed(1))
        put(
          g,
          r.me ? '' : r.same ? 's.t.' : r.gapS != null ? secsText(r.gapS) : gapText(r.gapM, speed),
        )
      })
    },
  }
}
