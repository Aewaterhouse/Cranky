import { api } from '../core/api'
import { ZONE_NAMES } from '../core/riderMetrics'
import { dateStr } from './historyDetail'
import type { RideRow } from './historyList'
import { h } from './dom'
import { ZONE_COLOURS } from './planGraph'

export function zoneBar(zones: number[]) {
  const total = zones.reduce((a, b) => a + b, 0)
  if (!total) return h('p', { class: 'dim' }, 'No rides yet.')
  return h(
    'div',
    { class: 'zones' },
    h(
      'div',
      { class: 'zbar' },
      ...zones.map((z, i) =>
        h('i', {
          style: `flex:${z};background:${ZONE_COLOURS[i]}`,
          title: `Z${i + 1} ${ZONE_NAMES[i]}`,
        }),
      ),
    ),
    h(
      'ul',
      { class: 'zlegend' },
      ...zones.map((z, i) =>
        h(
          'li',
          { class: z ? '' : 'none' },
          h('i', { style: `background:${ZONE_COLOURS[i]}` }),
          h('b', {}, `Z${i + 1}`),
          h('span', {}, ZONE_NAMES[i]),
          h('em', {}, `${Math.round((z / total) * 100)}%`),
        ),
      ),
    ),
  )
}

/** The latest real rides, named; a click opens the ride. Test rides count nowhere, so they are left out here. */
export function history(open: (n: number) => void) {
  const box = h('div', { class: 'hist' }, h('p', { class: 'dim' }, 'Loading…'))
  api<RideRow[]>('/api/rides').then(
    (all) => {
      const rows = all.filter((r) => !r.test).slice(0, 10)
      if (!rows.length)
        return box.replaceChildren(
          h(
            'p',
            { class: 'dim' },
            all.length ? "Test rides don't count. They're in History." : 'No rides yet.',
          ),
        )
      box.replaceChildren(
        h(
          'div',
          { class: 'hrow head' },
          ...['Date', 'Ride', 'Time', 'Avg W', 'TSS'].map((x, i) =>
            h('span', i === 1 ? { class: 'name' } : {}, x),
          ),
        ),
        ...rows.map((r) =>
          h(
            'button',
            { class: 'hrow', onclick: () => open(r.id) },
            h('span', { class: 'when' }, dateStr(r.date).replace(/ \d{4}$/, '')),
            h('span', { class: 'name' }, r.plan ?? 'Ride'),
            h('span', {}, r.secs == null ? '–' : `${Math.round(r.secs / 60)} min`),
            h('span', {}, r.avgPower == null ? '–' : `${Math.round(r.avgPower)} W`),
            h('span', {}, r.tss == null ? '–' : String(Math.round(r.tss))),
          ),
        ),
      )
    },
    () => box.replaceChildren(h('p', { class: 'dim' }, "Couldn't reach the server.")),
  )
  return box
}
