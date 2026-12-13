import type { Profile } from '../core/curve'
import { CFG } from '../config'
import { ROUTE_INDEX, loadRoute, estimateSeconds, type RouteSummary } from '../core/routeLibrary'
import { keepShell, offlineCapable, offlineRoutes } from '../core/offline'
import { featuredRoute } from '../core/weekly'
import { h } from './dom'
import { svgEl } from './svg'
import { UNIT } from './units'

const hm = (s: number) =>
  `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60) % 60).padStart(2, '0')}`

export function miniProfile(pts: number[]) {
  const lo = Math.min(...pts)
  const span = Math.max(40, Math.max(...pts) - lo)
  const xy = pts.map(
    (e, i) =>
      `${((i / Math.max(1, pts.length - 1)) * 100).toFixed(1)},${(28 - ((e - lo) / span) * 26).toFixed(1)}`,
  )
  const svg = svgEl('svg', {
    viewBox: '0 0 100 30',
    preserveAspectRatio: 'none',
    class: 'mini-prof',
  })
  svg.append(
    svgEl('polygon', { points: `0,30 ${xy.join(' ')} 100,30`, class: 'fill' }),
    svgEl('polyline', { points: xy.join(' '), class: 'line' }),
  )
  return svg
}

/** "✓ offline" for a route this device has kept, or the button that keeps it; nothing without a service worker. */
export function offlineTag(r: RouteSummary, repaint: () => void) {
  // Baked packs are tens of MB of tiles; they ride online only for now.
  if (!offlineCapable() || r.baked) return ''
  if (offlineRoutes().includes(r.id))
    return h(
      'span',
      { class: 'off-tag', title: 'Saved on this device: rides with no network' },
      '✓ offline',
    )
  const b: HTMLButtonElement = h(
    'button',
    {
      class: 'ghost off-save',
      title: 'Keep this route and the 3D world on this device, to ride with no network',
      onclick: async (e: Event) => {
        e.stopPropagation()
        b.disabled = true
        b.textContent = 'Saving…'
        try {
          // The pack, the world's code and the app itself, all fetched through the service worker.
          await Promise.all([
            loadRoute(r.id),
            import('../scene/route/routeWorld'),
            import('../scene/route/camShots'),
            import('../scene/route/worldDev'),
            keepShell(),
          ])
        } catch {
          b.textContent = 'Could not save'
        }
        repaint()
      },
    },
    'Save for offline',
  )
  return b
}

/** One route as a row: name and region, the elevation profile, then distance, climb and a rough time. */
function row(p: Profile, r: RouteSummary, on: boolean, feat: boolean, pick: () => void) {
  const pct = Math.round(CFG.freeRide.ftpFrac * 100)
  const stat = (v: string, unit: string, title?: string) =>
    h('span', { class: 'rr-stat', title }, h('b', {}, v), h('small', {}, unit))
  return h(
    'div',
    { class: `route-row${on ? ' on' : ''}`, onclick: pick },
    h(
      'span',
      { class: 'rr-name' },
      h(
        'b',
        {},
        r.name,
        feat ? h('span', { class: 'feat-tag', title: 'Route of the week' }, '★ This week') : '',
      ),
      h('small', {}, r.region),
    ),
    miniProfile(r.profile),
    h(
      'span',
      { class: 'rr-stats' },
      stat(UNIT.dist(r.km * 1000, r.km < 10 ? 1 : 0), r.loop ? 'lap' : 'distance'),
      stat(UNIT.climb(r.gainM), 'climb'),
      stat(
        hm(estimateSeconds(r.km, r.gainM, p.ftp * CFG.freeRide.ftpFrac, p.weightKg)),
        'time',
        `Rough time at ${pct}% FTP`,
      ),
    ),
  )
}

/**
 * The finished (baked) routes as a list, with the rough ones folded under "More routes" and the route of the week on
 * top. `pick` lazy-loads a pack.
 */
export function routePicker(
  p: Profile,
  selected: () => string | undefined,
  pick: (r: RouteSummary) => void,
) {
  const list = h('div', {})
  const rows = (rs: RouteSummary[]) =>
    h(
      'div',
      { class: 'route-list' },
      ...rs.map((r) => row(p, r, r.id === selected(), r === feat, () => pick(r))),
    )
  const feat = featuredRoute(ROUTE_INDEX)
  function paint() {
    const top = [...(feat ? [feat] : []), ...ROUTE_INDEX.filter((r) => r.baked && r !== feat)]
    // The crew's own recordings first, then the routes drawn from map data.
    const rough = ROUTE_INDEX.filter((r) => !r.baked && r !== feat).sort(
      (a, b) => +!!b.real - +!!a.real,
    )
    const more = h(
      'details',
      { class: 'route-more' },
      h('summary', {}, 'More routes'),
      rows(rough),
    ) as HTMLDetailsElement
    more.open = rough.some((r) => r.id === selected()) || !top.length
    list.replaceChildren(
      ...(ROUTE_INDEX.length
        ? [rows(top), rough.length ? more : '']
        : [h('p', { class: 'dim' }, 'No routes yet.')]),
    )
  }
  paint()
  return { el: list, paint }
}
