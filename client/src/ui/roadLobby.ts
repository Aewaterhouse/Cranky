import '../road.css'
import { CFG } from '../config'
import type { Profile } from '../core/curve'
import type { DraftLevel } from '../core/physics'
import { RACE_ROUTES, ROUTE_INDEX } from '../core/routeLibrary'
import type { BotAgg, BotGrade, RoadGame, RoadLobby, RoadStyle } from '../net/protocol'
import { avatar, h, seg } from './dom'
import { roadBots } from './roadBots'
import { pct, shareStep } from './roadShare'
import { roadWays, type Way } from './roadWays'
import { toast } from './toast'
import { trainerCheck } from './trainer'

export interface RoadLobbyCtx {
  profile: () => Profile
  status: HTMLElement
  setup(
    route: string,
    laps: number,
    style: RoadStyle,
    together: boolean,
    draft: DraftLevel,
    game: RoadGame,
    way: Way,
  ): void
  bots(n: number, grade?: BotGrade, agg?: BotAgg): void
  /** Handicap: the room's effort share (`id` null) or one rider's (`share` null: back to the room's). */
  share(id: string | null, share: number | null): void
  start(): void
  leave(): void
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast('Link copied. Send it to the crew.', 'good')
  } catch {
    toast(text, 'info')
  }
}

/** The road games the host can pick, with a rule where it is not obvious. */
const GAMES: [RoadGame, string, string][] = [
  ['ride', 'Ride', ''],
  ['race', 'Race', ''],
  ['points', 'Points race', 'Sprint every lap: 5, 3, 2, 1 points, double on the last.'],
  ['crit', 'Crit', 'A prime around halfway.'],
  ['handicap', 'Handicap', 'Slowest off first.'],
]

/** Group-ride lobby, built once and patched in place: who is in, the route, and the host's choices. */
export function roadLobbyView(c: RoadLobbyCtx) {
  let l: RoadLobby | undefined
  const send = (
    over: Partial<Pick<RoadLobby, 'route' | 'laps' | 'together' | 'draft' | 'game'> & Way>,
  ) => {
    if (!l) return
    const next = { ...l, ...over }
    // The game sets the style: Ride is social (kept together), every other game is a race.
    if (over.game) next.style = over.game === 'ride' ? 'social' : 'race'
    // Races default to realistic drafting, rides to strong; the host can still pick either.
    if (over.game && !over.draft) next.draft = over.game === 'ride' ? 'strong' : 'realistic'
    const together = over.game ? next.style === 'social' : next.together
    c.setup(
      next.route,
      next.laps,
      next.style,
      together,
      next.draft ?? 'strong',
      next.game ?? 'ride',
      { rev: !!next.rev, finish: next.finish ?? null },
    )
  }
  const riders = h('div', { class: 'road-riders' })
  const code = h('div', { class: 'code-letters' })
  const routeSel = h('select', {
    onchange: () => send({ route: routeSel.value, laps: 1, rev: false, finish: null }),
  })
  // A race lists only race courses; a ride lists every route.
  const listRoutes = (race: boolean) => {
    if (routeSel.dataset.race === String(race)) return
    routeSel.dataset.race = String(race)
    routeSel.replaceChildren(
      ...(race ? RACE_ROUTES : ROUTE_INDEX).map((r) =>
        h('option', { value: r.id }, `${r.name} · ${r.km.toFixed(1)} km · ${r.gainM} m up`),
      ),
    )
  }
  const routeText = h('b', {})
  const lapN = h('b', {})
  const step = (by: number, label: string) =>
    h(
      'button',
      {
        class: 'ghost',
        'aria-label': label,
        onclick: () => l && send({ laps: Math.max(1, Math.min(CFG.road.lapsMax, l.laps + by)) }),
      },
      by < 0 ? '−' : '+',
    )
  const lapRow = h(
    'div',
    { class: 'bot-row' },
    h('span', {}, 'Laps'),
    step(-1, 'One lap fewer'),
    lapN,
    step(1, 'One lap more'),
  )
  const total = h('span', { class: 'dim' })
  const gameSeg = seg<RoadGame>(
    GAMES.map(([id, name]): [RoadGame, string] => [id, name]),
    'ride',
    // A race moves off a route that is not a race course, to the Race card's. A crit or points race wants laps: a loop gets at least `critLaps`.
    (game) => {
      if (!l) return
      const moved = game !== 'ride' && !RACE_ROUTES.some((r) => r.id === l?.route)
      const route = moved ? CFG.road.race.route : l.route
      const laps = moved ? 1 : l.laps
      const loop = ROUTE_INDEX.find((r) => r.id === route)?.loop
      const crit = (game === 'crit' || game === 'points') && loop && laps < CFG.road.critLaps
      send({ game, route, laps: crit ? CFG.road.critLaps : laps })
    },
    'diff',
  )
  const gameNote = h('span', { class: 'dim' })
  const shareSlot = h('span', {})
  const shareRow = h('div', { class: 'bot-row share-row' }, h('span', {}, 'Effort'), shareSlot)
  const keep = h('input', { type: 'checkbox', onchange: () => send({ together: keep.checked }) })
  const keepRow = h('label', { class: 'bot-row' }, keep, h('span', {}, 'Keep together'))
  const draftSeg = seg<DraftLevel>(
    [
      ['off', 'Off'],
      ['realistic', 'Realistic'],
      ['strong', 'Strong'],
    ],
    'strong',
    (draft) => send({ draft }),
    'diff',
  )
  const draftNote = h('span', { class: 'dim' })
  const bots = roadBots(c.bots)
  const ways = roadWays(send)
  const startSlot = h('div', { class: 'start-slot' })
  const title = h('span', {}, 'Group ride')
  const gameRow = h('div', { class: 'bot-row' }, h('span', {}, 'Game'), gameSeg)
  const hostOnly = [routeSel, lapRow, gameRow]

  const update = (m: RoadLobby) => {
    l = m
    const me = c.profile()
    const isHost = m.host === me.id
    const host = m.riders.find((r) => r.id === m.host)?.name ?? 'the host'
    const card = ROUTE_INDEX.find((r) => r.id === m.route)
    const hcap = m.game === 'handicap'
    const room = m.share ?? CFG.road.handicap.share
    // Handicap: the host steps each human's effort share; landing on the room's clears the override.
    const share = (r: RoadLobby['riders'][number]) =>
      !hcap
        ? ''
        : isHost
          ? shareStep(r.share ?? room, (x) => c.share(r.id, x === room ? null : x), r.share == null)
          : h('em', { class: 'share-tag' }, pct(r.share ?? room))
    bots.update(m, isHost)
    ways.update(m, isHost)
    riders.replaceChildren(
      ...m.riders
        .filter((r) => !r.bot)
        .map((r) =>
          h(
            'div',
            { class: `road-rider${r.connected ? '' : ' away'}${r.id === me.id ? ' me' : ''}` },
            avatar(r.name, 'lg'),
            h(
              'div',
              {},
              h(
                'b',
                {},
                r.name,
                r.sim ? h('em', { class: 'test-tag' }, 'sim') : '',
                r.id === m.host ? h('span', { class: 'driver' }, 'Host') : '',
              ),
              h(
                'small',
                {},
                `${r.ftp} W FTP · ${(r.ftp / r.kg).toFixed(1)} W/kg${r.connected ? '' : ' · away'}`,
              ),
            ),
            share(r),
          ),
        ),
    )
    if (code.dataset.code !== m.code) {
      code.dataset.code = m.code
      code.replaceChildren(...[...m.code].map((ch) => h('span', {}, ch)))
    }
    listRoutes((m.game ?? 'ride') !== 'ride')
    routeSel.value = m.route
    routeText.textContent = card?.name ?? m.route
    lapN.textContent = `${m.laps} ${m.laps === 1 ? 'lap' : 'laps'}`
    total.textContent = ` ${(m.distance / 1000).toFixed(1)} km in all`
    const game = GAMES.find((g) => g[0] === (m.game ?? 'ride')) ?? GAMES[0]
    gameSeg.set(game[0])
    gameNote.textContent = isHost ? game[2] : `${game[1]}. ${game[2]}`
    keepRow.hidden = game[0] !== 'ride'
    shareRow.hidden = !hcap
    shareSlot.replaceChildren(isHost ? shareStep(room, (x) => c.share(null, x)) : pct(room))
    title.textContent = game[0] === 'ride' ? 'Group ride' : game[1]
    const what = game[0] === 'ride' ? 'Ride' : 'Race'
    keep.checked = m.together
    draftSeg.set(m.draft ?? 'strong')
    draftSeg.hidden = !isHost
    draftNote.textContent = isHost
      ? ''
      : (m.draft ?? 'strong').replace(/^./, (c) => c.toUpperCase())
    keep.disabled = !isHost
    for (const el of hostOnly) el.hidden = !isHost
    routeText.hidden = isHost
    lapRow.hidden = !isHost || !card?.loop
    startSlot.replaceChildren(
      isHost
        ? h(
            'button',
            { class: 'primary mega-go', onclick: c.start },
            m.state === 'done' ? `${what} again` : `Start the ${what.toLowerCase()}`,
          )
        : h(
            'div',
            { class: 'waiting' },
            h('i', { class: 'spin' }),
            `Waiting for ${host} to start…`,
          ),
    )
  }

  const el = h(
    'div',
    { class: 'lobby page road-lobby' },
    h('h1', {}, title, ' ', c.status),
    h(
      'div',
      { class: 'lobby-cols' },
      h(
        'div',
        {},
        h('section', { class: 'panel' }, h('h2', { class: 'label' }, 'On the road'), riders, bots),
        h(
          'section',
          { class: 'panel codebox' },
          h('div', {}, h('h2', { class: 'label' }, 'Ride code'), code),
          h(
            'button',
            { class: 'copy', onclick: () => l && copy(`${location.origin}/?join=${l.code}`) },
            'Copy invite link',
          ),
        ),
      ),
      h(
        'div',
        {},
        h(
          'section',
          { class: 'panel road-opts' },
          h('h2', { class: 'label' }, 'The ride'),
          routeSel,
          routeText,
          lapRow,
          ways,
          total,
          gameRow,
          gameNote,
          shareRow,
          keepRow,
          h('div', { class: 'bot-row' }, h('span', {}, 'Drafting'), draftSeg, draftNote),
        ),
        h('section', { class: 'panel' }, h('h2', { class: 'label' }, 'Trainer'), trainerCheck()),
        startSlot,
        h('button', { class: 'ghost leave', onclick: c.leave }, 'Leave the ride'),
      ),
    ),
  )
  return Object.assign(el, { update })
}
