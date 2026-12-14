import { CFG } from '../config'
import { clockwise, type Route } from '../core/route'
import { loadRoute } from '../core/routeLibrary'
import type { RoadLobby } from '../net/protocol'
import { h, seg } from './dom'

/** Which way round a route is ridden and where it finishes (a pack 2.5 name; null is the start line). */
export interface Way {
  rev: boolean
  finish: string | null
}
type Dir = 'cw' | 'ccw'
const DIRS: [Dir, string][] = [
  ['cw', 'Clockwise'],
  ['ccw', 'Anticlockwise'],
]
const names = (r: Route) => (r.finishes ?? []).map((f) => f.name)

/**
 * The road lobby's Layout, Finish and Direction rows, each shown only when the route has a choice: another layout
 * of the same map (config), a pack's named finish lines, and either way round a baked loop (clockwise read off the
 * route's own shape).
 */
export function roadWays(pick: (w: Way & { route?: string }) => void) {
  let l: RoadLobby | undefined
  let host = false
  let loaded = ''
  let two = false
  let cwFwd = false
  let fins = { fwd: [] as string[], rev: [] as string[] }
  const finSlot = h('span', {})
  const dirSlot = h('span', {})
  const layoutSlot = h('span', {})
  const layoutRow = h('div', { class: 'bot-row' }, h('span', {}, 'Layout'), layoutSlot)
  const finRow = h('div', { class: 'bot-row' }, h('span', {}, 'Finish'), finSlot)
  const dirRow = h('div', { class: 'bot-row' }, h('span', {}, 'Direction'), dirSlot)
  const send = (w: Partial<Way> & { route?: string }) =>
    l && pick({ rev: !!l.rev, finish: l.finish ?? null, ...w })

  const paint = () => {
    if (!l) return
    const route = l.route
    const layouts = CFG.road.layouts.find((g) => g.some(([id]) => id === route))
    layoutRow.hidden = !layouts
    layoutSlot.replaceChildren(
      !layouts
        ? ''
        : host
          ? seg(layouts, route, (id) => send({ route: id, finish: null }), 'diff')
          : h('b', {}, layouts.find(([id]) => id === route)![1]),
    )
    const list = fins[l.rev ? 'rev' : 'fwd']
    const fin = l.finish ?? list[0]
    finRow.hidden = list.length < 2
    finSlot.replaceChildren(
      host
        ? seg(
            list.map((n): [string, string] => [n, n]),
            fin,
            (finish) => send({ finish }),
            'diff',
          )
        : h('b', {}, fin ?? ''),
    )
    const dir: Dir = cwFwd !== !!l.rev ? 'cw' : 'ccw'
    dirRow.hidden = !two
    dirSlot.replaceChildren(
      host
        ? seg(DIRS, dir, (d) => send({ rev: (d === 'cw') !== cwFwd }), 'diff')
        : h('b', {}, DIRS.find((x) => x[0] === dir)![1]),
    )
  }

  const update = (m: RoadLobby, isHost: boolean) => {
    l = m
    host = isHost
    if (loaded !== m.route) {
      const id = (loaded = m.route)
      two = false
      fins = { fwd: [], rev: [] }
      void Promise.all([loadRoute(id), loadRoute(id, true)])
        .then(([f, r]) => {
          if (loaded !== id) return
          two = !!f.baked && !!f.loop
          cwFwd = clockwise(f)
          fins = { fwd: names(f), rev: two ? names(r) : [] }
          paint()
        })
        .catch(() => {})
    }
    paint()
  }
  return Object.assign(h('div', { class: 'road-ways' }, layoutRow, finRow, dirRow), { update })
}
