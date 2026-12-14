import type { Profile } from '../core/curve'
import { CFG } from '../config'
import {
  clockwise,
  lapsDefault,
  lapsMax,
  parseGpx,
  routeSeconds,
  routeStats,
  withLaps,
  type Route,
} from '../core/route'
import { PACK_CREDITS, ROUTE_INDEX, loadRoute } from '../core/routeLibrary'
import { myRoutes, removeMyRoute, saveMyRoute } from '../core/routeStore'
import { h } from './dom'
import { ghostPick } from './ghostPick'
import { openLeaderboards } from './leaderboards'
import type { HomeActions } from './home'
import { toast } from './toast'
import { offlineTag, routePicker } from './routePicker'
import { needTrainer } from './trainer'
import { UNIT } from './units'
import '../passport.css'

const km = (m: number) => UNIT.dist(m, m < 10000 ? 1 : 0)

const hm = (s: number) =>
  `${Math.floor(s / 3600)}:${String(Math.round((s % 3600) / 60) % 60).padStart(2, '0')}`

function routeCard(p: Profile, r: Route, selected: boolean, pick: () => void, del?: () => void) {
  const s = routeStats(r)
  return h(
    'div',
    { class: `route-card${selected ? ' on' : ''}`, onclick: pick },
    h('b', {}, r.name),
    h(
      'span',
      { class: 'dim' },
      `${km(r.distance)} · ${UNIT.climb(r.ascent)} up · avg ${s.avgGrade}%`,
    ),
    h(
      'span',
      { class: 'dim' },
      `About ${hm(routeSeconds(r, p.ftp * CFG.freeRide.ftpFrac, p.weightKg))} h at ${Math.round(CFG.freeRide.ftpFrac * 100)}% FTP`,
    ),
    del
      ? h(
          'button',
          {
            class: 'ghost del',
            title: 'Delete this route',
            onclick: (e: Event) => (e.stopPropagation(), del()),
          },
          'Delete',
        )
      : '',
  )
}

/** Free ride setup: pick a route (or import a GPX), then go. */
/** `start` picks a bundled route as it opens (home's route of the week). */
export function freeRideSetup(
  p: Profile,
  act: HomeActions,
  back: () => void,
  start?: { id: string; name: string },
) {
  let sel: Route | undefined = myRoutes()[0]
  const list = h('div', { class: 'route-grid' })
  const pickBundled = async (r: { id: string; name: string }) => {
    try {
      sel = await loadRoute(r.id)
      laps = lapsDefault(sel)
      paint()
    } catch (e) {
      toast(`Could not load ${r.name}: ${(e as Error).message}`)
    }
  }
  const lib = routePicker(p, () => sel?.id, pickBundled)
  const startLabel = h('span', { class: 'sb-what' })
  const ghosts = ghostPick(p.id)
  let laps = 1
  const lapsBox = h('span', { class: 'laps' })
  const turn = async () => {
    if (!sel) return
    sel = await loadRoute(sel.id, !sel.rev)
    paint()
  }
  const lapsFor = (r: Route) => {
    const step = (by: number) => () => {
      laps = Math.max(1, Math.min(lapsMax(r), laps + by))
      paint()
    }
    lapsBox.replaceChildren(
      h('button', { class: 'ghost', title: 'One lap fewer', onclick: step(-1) }, '−'),
      h('b', {}, `${laps} ${laps === 1 ? 'lap' : 'laps'}`),
      h('button', { class: 'ghost', title: 'One lap more', onclick: step(1) }, '+'),
      h('span', { class: 'dim' }, km(r.distance * laps)),
      // A baked loop rides either way round: the button names the way and turns it round.
      r.baked
        ? h(
            'button',
            { class: 'ghost', title: 'Ride it the other way round', onclick: turn },
            `${clockwise(r) ? '↻ Clockwise' : '↺ Anticlockwise'}`,
          )
        : '',
    )
  }
  const go = h(
    'button',
    {
      class: 'primary go',
      onclick: needTrainer(async () => {
        const r = sel && (sel.loop ? withLaps(sel, laps) : sel)
        if (r) act.freeRide(r, await ghosts.specs())
      }),
    },
    'Start',
  )
  const bundled = () => !!sel && ROUTE_INDEX.some((r) => r.id === sel!.id)
  const group = h(
    'button',
    {
      class: 'go',
      onclick: needTrainer(() => sel && act.groupRide(sel.id, sel.loop ? laps : 1)),
    },
    'Group ride',
  )
  const paint = () => {
    const mine = myRoutes()
    if (!sel) sel = mine[0]
    lib.paint()
    list.replaceChildren(
      ...(mine.length
        ? mine.map((r) =>
            routeCard(
              p,
              r,
              r.id === sel?.id,
              () => ((sel = r), paint()),
              () => (removeMyRoute(r.id), r.id === sel?.id && (sel = undefined), paint()),
            ),
          )
        : []),
    )
    const card = ROUTE_INDEX.find((r) => r.id === sel?.id)
    startLabel.replaceChildren(
      sel ? h('b', {}, sel.name) : 'Pick a route',
      card ? offlineTag(card, paint) : '',
    )
    ghosts.set(sel)
    lapsBox.hidden = !sel?.loop
    if (sel?.loop) lapsFor(sel)
    go.disabled = !sel
    group.disabled = !bundled()
    group.title =
      bundled() || !sel ? 'Ride this route with the crew' : 'Group rides use the bundled routes'
  }
  const file = h('input', {
    type: 'file',
    accept: '.gpx,application/gpx+xml,text/xml',
    hidden: true,
    onchange: async () => {
      const f = file.files?.[0]
      if (!f) return
      try {
        const r = parseGpx(await f.text(), `my-${Date.now().toString(36)}`)
        if (!saveMyRoute(r)) throw new Error('This browser has no room left to store that route')
        sel = r
        paint()
      } catch (e) {
        toast((e as Error).message)
      }
      file.value = ''
    },
  })
  paint()
  if (start) void pickBundled(start)
  return h(
    'div',
    { class: 'solo-setup' },
    h('button', { class: 'back', onclick: back }, '← Back'),
    h('h1', {}, 'Free ride'),
    h(
      'section',
      { class: 'panel' },
      h(
        'div',
        { class: 'routes-head' },
        h('h2', { class: 'label' }, 'Routes'),
        h(
          'button',
          { class: 'ghost lb-open', onclick: () => openLeaderboards(p.id, sel?.id) },
          '🏆 Leaderboards',
        ),
      ),
      lib.el,
    ),
    h(
      'section',
      { class: 'panel' },
      h('h2', { class: 'label' }, 'My routes'),
      list,
      h('button', { onclick: () => file.click() }, 'Import GPX'),
      file,
    ),
    h(
      'p',
      { class: 'dim credit' },
      'Route data © OpenStreetMap contributors (ODbL); elevation from NASA SRTM',
    ),
    packCredits(),
    h('div', { class: 'startbar' }, startLabel, lapsBox, ghosts.el, group, go),
  )
}

/** The baked routes' data credits, each source once: required by their licences (ODbL, CC BY-SA, CC BY). */
function packCredits() {
  const seen = new Map<string, (typeof PACK_CREDITS)[string][number]>()
  for (const list of Object.values(PACK_CREDITS)) for (const a of list) seen.set(a.source, a)
  if (!seen.size) return ''
  return h(
    'details',
    { class: 'dim credit' },
    h('summary', {}, 'Data credits for the detailed routes'),
    ...[...seen.values()].map((a) =>
      h(
        'p',
        {},
        h('a', { href: a.url, target: '_blank', rel: 'noopener' }, a.source),
        ` (${a.licence})`,
        a.notice ? h('span', { class: 'credit-note' }, ` ${a.notice}`) : '',
      ),
    ),
  )
}
