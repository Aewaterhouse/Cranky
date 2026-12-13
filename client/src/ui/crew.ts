import { api } from '../core/api'
import type { CrewRider } from '../core/crewCurve'
import { nonRising, type Profile } from '../core/curve'
import { ROUTE_INDEX } from '../core/routeLibrary'
import { featuredRoute } from '../core/weekly'
import { h, seg } from './dom'
import { ladderTab } from './ladder'
import { routeBoards } from './leaderboards'
import { crewBoard } from './riderCrew'

type Part = 'ladder' | 'power' | 'routes'
let part: Part = 'ladder'

function powerBoard(me: string) {
  const el = h('div', {}, h('p', { class: 'dim' }, 'Fetching the board…'))
  api<CrewRider[]>('/api/crew/curves').then(
    (raw) =>
      el.replaceChildren(
        crewBoard(
          raw.map((m) => ({ ...m, best: nonRising(m.best) })),
          me,
        ),
      ),
    () => el.replaceChildren(h('p', { class: 'dim' }, 'Could not reach the server.')),
  )
  return el
}

/** Crew tab: the season ladder, the power board and the route boards. */
export function crewTab(p: Profile) {
  const body = h('div', {})
  const draw = () =>
    body.replaceChildren(
      part === 'ladder'
        ? ladderTab()
        : part === 'power'
          ? powerBoard(p.id)
          : routeBoards(p.id, featuredRoute(ROUTE_INDEX)?.id),
    )
  draw()
  return h(
    'div',
    { class: 'crew-tab' },
    h('h1', {}, 'Crew'),
    seg<Part>(
      [
        ['ladder', 'Season ladder'],
        ['power', 'Power'],
        ['routes', 'Routes'],
      ],
      part,
      (v) => ((part = v), draw()),
      'crew-parts',
    ),
    body,
  )
}
