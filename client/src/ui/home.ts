import { setBack } from './back'
import type { GhostSpec } from '../core/ghost'
import { CFG } from '../config'
import { PLANS } from '../content'
import { api } from '../core/api'
import { parsePlan } from '../core/plan'
import { clearSnap, loadSnap, rememberedBus, soloKey, type SoloSnap } from '../core/snapshot'
import type { Profile } from '../core/curve'
import type { Route } from '../core/route'
import type { Plan } from '../types'
import type { RoadGame } from '../net/protocol'
import { avatar, fmt, h } from './dom'
import { toast } from './toast'
import { freeRideSetup } from './freeRideSetup'
import { weekCard } from './weekCard'
import { crewFeed } from './crewFeed'
import { comingUp } from './comingUp'
import { GAMES } from '../modes/crew/games'
import type { Game } from '../net/protocol'
import { hello, mode } from './homeCards'
import { soloSetup } from './solo'
import { planScreen, todayCard } from './planCalendar'
import { icuTodayRow } from './icuToday'
import { needTrainer } from './trainer'
import type { Riding } from '../core/presence'
import { ridingNow } from './ridingNow'

export interface HomeActions {
  drill(plan: Plan): void
  /** `ghosts` are the best efforts picked to ride along. */
  freeRide(route: Route, ghosts?: GhostSpec[]): void
  /** Make a group-ride room on a bundled route. Joining one by code is `join`. */
  groupRide(route: string, laps: number, game?: RoadGame): void
  resume(snap: SoloSnap): void
  /** Opens a new crew room, set to `game` if given (Zombie Bus otherwise). */
  create(game?: Game): void
  join(code: string): void
  watch(code: string): void
  logout(): void
}
interface Room {
  code: string
  /** `road` is a group ride on a route; `plan` is then the route's name. */
  kind?: 'bus' | 'road'
  game?: string | null
  state: string
  plan: string
  host: string | null
  riders: string[]
}

const POLL_MS = 3000

export const planFor = (id: string): Plan => parsePlan(PLANS.find((p) => p.id === id)!)

const what = (r: Room) =>
  r.kind !== 'road' ? 'bus' : r.game && r.game !== 'ride' ? 'race' : 'group ride'

function rejoinCard(r: Room, join: (code: string) => void) {
  return h(
    'section',
    { class: 'resume' },
    h('span', { class: 'big-emoji' }, r.kind === 'road' ? '🚴' : '🚌'),
    h('span', {}, h('b', {}, `Rejoin ${what(r)} ${r.code}`), h('small', {}, r.plan)),
    h('button', { class: 'primary', onclick: needTrainer(() => join(r.code)) }, 'Rejoin'),
  )
}

function busCard(r: Room, act: HomeActions) {
  const { join, watch } = act
  const road = r.kind === 'road'
  const full = r.riders.length >= (road ? CFG.road.seats : 6)
  const running = r.state === 'running'
  return h(
    'article',
    { class: 'bus-card' },
    h(
      'header',
      {},
      h('h3', {}, `${r.host ?? 'Someone'}’s ${what(r)}`),
      h(
        'span',
        { class: `state${running ? ' run' : ''}` },
        running ? 'On the road' : road ? 'Gathering' : 'Boarding',
      ),
    ),
    h('p', { class: 'plan' }, r.plan, h('span', { class: 'code-tag' }, r.code)),
    h(
      'div',
      { class: 'aboard' },
      ...r.riders.map((n) => avatar(n, 'sm')),
      h(
        'span',
        { class: 'dim' },
        road ? `${r.riders.length} riding` : `${r.riders.length}/6 on board`,
      ),
    ),
    h(
      'div',
      { class: 'card-btns' },
      full
        ? ''
        : h(
            'button',
            { class: 'primary', onclick: needTrainer(() => join(r.code)) },
            running ? 'Jump on' : 'Join',
          ),
      h(
        'button',
        {
          class: full ? 'primary' : 'ghost',
          title: 'Watch on this screen',
          onclick: () => watch(r.code),
        },
        full ? 'Full · Watch' : '🖥️ Watch',
      ),
    ),
  )
}

/** Card offering to carry on a solo ride that a refresh or crash cut short. */
function resumeCard(p: Profile, act: HomeActions) {
  const snap = loadSnap<SoloSnap>(soloKey(p.id))
  if (!snap) return h('div')
  const card = h('section', { class: 'resume' })
  const discard = () => (clearSnap(soloKey(p.id)), card.remove())
  card.append(
    h('span', { class: 'big-emoji' }, '⏪'),
    h(
      'span',
      {},
      h('b', {}, 'Resume your workout?'),
      h('small', {}, `${snap.plan.name}, ${fmt(snap.el)} in`),
    ),
    h('button', { class: 'primary', onclick: needTrainer(() => act.resume(snap)) }, 'Resume'),
    h('button', { onclick: discard }, 'Discard'),
  )
  return card
}

export function rideTab(p: Profile, act: HomeActions) {
  const list = h('div', { class: 'buses' })
  const now = h('div', { class: 'riding-now' })
  const rejoin = h('div')
  // A mate's ride that is still boarding goes to the very top, loud, so nobody scrolls past it.
  const boarding = h('div')
  let seen = ''
  const render = (rooms: Room[] | null, riding: Riding[] = []) => {
    const key = JSON.stringify([rooms, riding])
    if (key === seen) return
    seen = key
    const mine = rooms?.find((r) => r.code === rememberedBus(p.id))
    rejoin.replaceChildren(mine ? rejoinCard(mine, act.join) : '')
    const open = rooms?.find((r) => r !== mine && r.state === 'lobby' && r.host !== p.name)
    boarding.replaceChildren(
      open
        ? h(
            'button',
            { class: 'boarding', onclick: needTrainer(() => act.join(open.code)) },
            h('span', { class: 'big-emoji' }, '🟢'),
            h(
              'span',
              {},
              h('b', {}, `${open.host ?? 'Someone'}'s ${open.plan} is boarding`),
              h('small', {}, `${open.riders.join(', ')} · code ${open.code}`),
            ),
            h('span', { class: 'arrow' }, 'Join →'),
          )
        : '',
    )
    // A rider on a live crew ride can be watched from their row.
    const live = new Set(rooms?.map((r) => r.code))
    now.replaceChildren(...ridingNow(riding, (c) => live.has(c), act.watch))
    if (!rooms) return list.replaceChildren(h('p', { class: 'dim' }, 'Looking for buses…'))
    list.replaceChildren(
      ...(rooms.length || riding.length
        ? rooms.map((r) => busCard(r, act))
        : [
            h(
              'div',
              { class: 'empty' },
              h('span', { class: 'big-emoji' }, '🛣️'),
              h('b', {}, 'Nobody is riding yet'),
            ),
          ]),
    )
  }
  const poll = async () => {
    const [rooms, riding] = await Promise.all([
      api<Room[]>('/api/rooms').catch(() => []),
      api<Riding[]>('/api/presence').catch(() => []),
    ])
    if (!list.isConnected) return clearInterval(timer)
    render(
      rooms,
      riding.filter((r) => r.id !== p.id),
    )
  }
  const timer = setInterval(poll, POLL_MS)
  render(null)
  poll()

  const code = h('input', {
    placeholder: 'ABCD',
    maxLength: 4,
    'aria-label': 'Bus code',
    value:
      new URLSearchParams(location.search).get('join') ??
      sessionStorage.getItem('zombiebus.code') ??
      '',
  })
  const tvBtn = h(
    'button',
    {
      type: 'button',
      class: 'ghost tv-btn',
      title: 'Show a crew ride on the telly: type its code first',
      disabled: code.value.trim().length !== 4,
    },
    '🖥️ Watch on TV',
  )
  code.addEventListener('input', () => (tvBtn.disabled = code.value.trim().length !== 4))
  const withCode = (go: (c: string) => void) => (e: Event) => {
    e.preventDefault()
    const c = code.value.trim().toUpperCase()
    if (c.length === 4) go(c)
    else code.focus()
  }
  tvBtn.onclick = withCode(act.watch)
  // Check the code before asking for a trainer, so a typo is caught straight away and the letters stay put.
  const joinCode = withCode((c) =>
    api(`/api/rooms/${c}`).then(
      () => needTrainer(() => act.join(c))(),
      () => (toast(`No ride with the code ${c}. Check the letters?`, 'bad'), code.select()),
    ),
  )
  const goWorkout = (id: string) => needTrainer(() => act.drill(planFor(id)))()
  const today = h('div')
  const home = () => (
    setBack(null),
    today.replaceChildren(
      icuTodayRow(p, (plan) => needTrainer(() => act.drill(plan))()),
      p.plan
        ? todayCard(p, goWorkout, openPlan)
        : hello(p, () => open(freeRideSetup(p, act, home, CFG.firstRoute))),
    ),
    wrap.replaceChildren(main)
  )
  /** A screen inside the Ride tab; Back (or its own back button) returns to the tab. */
  const open = (el: HTMLElement) => (wrap.replaceChildren(el), setBack(home))
  const openPlan = () => open(planScreen(p, goWorkout, home))
  const main = h(
    'div',
    { class: 'ride' },
    resumeCard(p, act),
    boarding,
    rejoin,
    today,
    weekCard(p, (r) => open(freeRideSetup(p, act, home, r))),
    h(
      'section',
      { class: 'hero' },
      h('h2', { class: 'label' }, 'Pick a ride'),
      h(
        'div',
        { class: 'home-games home-modes' },
        mode('mountain', 'Free ride', 'Any route, your pace', () =>
          open(freeRideSetup(p, act, home)),
        ),
        mode('flag', 'Race', 'Crit against the crew', () =>
          needTrainer(() => act.groupRide(CFG.road.race.route, CFG.road.critLaps, 'race'))(),
        ),
        mode('bolt', 'Solo workout', 'Intervals and tests', () => open(soloSetup(p, act, home))),
        mode('calendar', 'Training plan', 'Week by week', openPlan),
      ),
      h('h2', { class: 'label' }, 'Crew games'),
      h(
        'div',
        { class: 'home-games' },
        ...(
          [
            ['bus', 'bus', 'Hold the bus together'],
            ['watch', 'tv', 'Ride along to a video'],
          ] as const
        ).map(([g, ico, meta]) =>
          mode(ico, GAMES[g].name, meta, () => needTrainer(() => act.create(g))(), `game-${g}`),
        ),
      ),
      h(
        'div',
        { class: 'hero-grid' },
        h('div', {}, h('h2', { class: 'label' }, 'Riding now'), now, list),
        h(
          'div',
          { class: 'start' },
          h(
            'form',
            { class: 'by-code', onsubmit: joinCode },
            h('span', {}, 'Code'),
            code,
            h('button', {}, 'Join'),
            tvBtn,
          ),
        ),
      ),
    ),
    // The crew's plans and rides sit under the games, so the games stay near the top.
    comingUp(p.id),
    crewFeed(p.id),
  )
  const wrap = h('div', {}, main)
  home()
  return wrap
}
