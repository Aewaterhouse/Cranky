import type { Profile } from '../core/curve'
import { CFG } from '../config'
import {
  ROUTE_INDEX,
  loadRoute,
  difficulty,
  estimateSeconds,
  lengthClass,
  type RouteSummary,
} from '../core/routeLibrary'
import { keepShell, offlineCapable, offlineRoutes } from '../core/offline'
import { featuredRoute } from '../core/weekly'
import { h, seg } from './dom'
import { svgEl } from './svg'
import { UNIT } from './units'

const LENGTHS = { all: 'Any length', short: 'Short', medium: 'Medium', long: 'Long' }

const hm = (s: number) =>
  `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60) % 60).padStart(2, '0')}`

export function miniProfile(pts: number[]) {
  const lo = Math.min(...pts)
  const span = Math.max(1, Math.max(...pts) - lo)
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
function offlineTag(r: RouteSummary, repaint: () => void) {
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

function card(
  p: Profile,
  r: RouteSummary,
  on: boolean,
  pick: () => void,
  feat: boolean,
  repaint: () => void,
) {
  const power = p.ftp * CFG.freeRide.ftpFrac
  const d = difficulty(r.gainM, r.avgGrade)
  return h(
    'div',
    { class: `route-card${on ? ' on' : ''}${feat ? ' feat' : ''}`, onclick: pick },
    feat ? h('span', { class: 'feat-tag' }, 'Route of the week') : '',
    h('b', {}, r.name),
    h('span', { class: 'dim' }, r.region),
    miniProfile(r.profile),
    h(
      'span',
      { class: 'dim' },
      `${UNIT.dist(r.km * 1000, r.km < 10 ? 1 : 0)}${r.loop ? ' lap' : ''} · ${UNIT.climb(r.gainM)} up${r.loop ? '' : ` · avg ${r.avgGrade}%`}`,
    ),
    h(
      'span',
      { class: 'dim', title: 'Difficulty from climb and steepness' },
      `${'●'.repeat(d)}${'○'.repeat(5 - d)}`,
    ),
    h(
      'span',
      { class: 'dim' },
      `About ${hm(estimateSeconds(r.km, r.gainM, power, p.weightKg))} h at ${Math.round(CFG.freeRide.ftpFrac * 100)}% FTP`,
    ),
    offlineTag(r, repaint),
  )
}

/** Bundled route cards with state and length filters. `pick` lazy-loads the chosen pack. */
export function routePicker(
  p: Profile,
  selected: () => string | undefined,
  pick: (r: RouteSummary) => void,
) {
  let state = 'all'
  let len = 'all'
  const list = h('div', {})
  const feat = featuredRoute(ROUTE_INDEX)?.id
  const paint = () => {
    const shown = ROUTE_INDEX.filter(
      (r) =>
        (state === 'all' || r.region === state) && (len === 'all' || lengthClass(r.km) === len),
    )
    // The crew's own recordings first, then the routes drawn from map data.
    const section = (title: string, note: string, rs: RouteSummary[]) =>
      rs.length
        ? [
            h('h3', { class: 'route-sec' }, title, h('span', { class: 'dim' }, note)),
            h(
              'div',
              { class: 'route-grid' },
              ...rs.map((r) =>
                card(p, r, r.id === selected(), () => pick(r), r.id === feat, paint),
              ),
            ),
          ]
        : []
    // Finished routes first; the older runtime-built worlds wait under "More routes (rough)".
    const rough = shown.filter((r) => !r.baked)
    const more = h(
      'details',
      { class: 'route-more' },
      h('summary', { class: 'route-sec' }, 'More routes (rough)'),
      ...section(
        'Real rides',
        "Cut from the crew's own recordings",
        rough.filter((r) => r.real),
      ),
      ...section(
        'Classic climbs and roads',
        'Built from map data',
        rough.filter((r) => !r.real),
      ),
    ) as HTMLDetailsElement
    more.open = rough.some((r) => r.id === selected()) || !shown.some((r) => r.baked)
    list.replaceChildren(
      ...(shown.length
        ? [
            ...section(
              'Routes',
              'Built in full detail, street by street',
              shown.filter((r) => r.baked),
            ),
            ...(rough.length ? [more] : []),
          ]
        : [
            h(
              'p',
              { class: 'dim' },
              ROUTE_INDEX.length ? 'No routes match those filters.' : 'No bundled routes yet.',
            ),
          ]),
    )
  }
  const states = [...new Set(ROUTE_INDEX.map((r) => r.region))].sort()
  paint()
  const filters = ROUTE_INDEX.length
    ? [
        seg<string>(
          [['all', 'All states'], ...states.map((s): [string, string] => [s, s])],
          state,
          (v) => ((state = v), paint()),
        ),
        seg<string>(Object.entries(LENGTHS), len, (v) => ((len = v), paint())),
      ]
    : []
  return { el: h('div', {}, ...filters, list), paint }
}
