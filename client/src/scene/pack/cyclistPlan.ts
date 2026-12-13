import { VIS } from '../params'
import { seedOf } from '../route/oddPlan'
import { rng } from '../route/scatter'
import type { Profile } from './profile'
import type { Direction } from './types'

const R = VIS.route
/** Keep this far (m) in from the edge of the road. */
const EDGE = 0.4

/**
 * Other people out on their bikes, scenery only. `oncoming` ride the reverse riding line towards us, `slow` ride
 * ahead our way a little further left so we pass on their right, `fast` come past us on our right.
 */
export type CyclistKind = 'oncoming' | 'slow' | 'fast'

export interface Bunch {
  kind: CyclistKind
  /** Forward metres where they show up: set off once the rider is within `seeM` of here. */
  d: number
  n: number
  /** m/s on the flat; oncoming and fast riders slow on climbs. */
  speed: number
  /** First jersey; the rest of the bunch take the next ones. */
  colour: number
}

export const dirOf = (k: CyclistKind): Direction => (k === 'oncoming' ? 'reverse' : 'forward')

/** Whether the road between forward metres `from` and `to` is two-way all along. */
export function twoWay(profile: Profile, from: number, to: number, step = 20) {
  for (let d = from; d <= to; d += step) if (profile.sample(d, 'forward').flags & 32) return false
  return true
}

/**
 * Who rides where on a baked route, a chunk at a time from the route's seed. A few bunches per km, fewer on narrow
 * roads; nobody comes the other way on a one-way stretch or a closed circuit (a crit track).
 */
export class CyclistPlan {
  private cache = new Map<number, Bunch[]>()
  private seed: number

  constructor(
    id: string,
    private profile: Profile,
    private closed: boolean,
  ) {
    this.seed = seedOf(id) ^ 0x51c3
  }

  chunk(k: number): Bunch[] {
    let list = this.cache.get(k)
    if (!list) this.cache.set(k, (list = this.plan(k)))
    return list
  }

  private plan(k: number): Bunch[] {
    const C = R.pack.riders
    const out: Bunch[] = []
    const d0 = k * R.chunk
    if (k < 0 || d0 >= this.profile.length) return out
    const rand = rng(this.seed + k * 7919)
    const mid = Math.min(d0 + R.chunk / 2, this.profile.length)
    const s = this.profile.sample(mid, 'forward')
    const km = (R.chunk / 1000) * (s.widthLeft + s.widthRight < C.narrowM ? C.narrow : 1)
    for (const kind of ['oncoming', 'slow', 'fast'] as const) {
      const [u, ub, un, uv, uc] = [rand(), rand(), rand(), rand(), rand()]
      if (kind === 'oncoming' && (this.closed || s.flags & 32)) continue
      if (u >= C.perKm[kind] * km) continue
      const bunch = kind === 'oncoming' && ub < C.bunch
      out.push({
        kind,
        d: Math.min(d0 + un * R.chunk, this.profile.length),
        n: bunch ? 2 + Math.floor(rand() * (C.bunchMax - 1)) : 1,
        speed: C.ms[kind][0] + uv * (C.ms[kind][1] - C.ms[kind][0]),
        colour: Math.floor(uc * C.colours.length),
      })
    }
    return out
  }
}

/** Member `i` of a bunch whose leader is at `lead` metres in its own direction: [metres, metres further left]. */
export function memberAt(kind: CyclistKind, i: number, lead: number): [number, number] {
  const C = R.pack.riders
  if (kind === 'slow') return [lead, C.slowLeft]
  if (kind === 'fast') return [lead, -C.fastRight]
  // In pairs: the second of each pair rides on the first's right.
  return [lead - Math.floor(i / 2) * C.gap, -(i % 2) * C.abreast]
}

/** Where a cyclist is at `dist` in `dir`, `left` metres left of that direction's riding line, kept on the road. */
export function placeAt(profile: Profile, dist: number, dir: Direction, left: number) {
  if (profile.pathed) {
    // paths are where riders go, round islands too: never clamped to the row's widths
    const p = profile.rideSample(dist, dir)
    p.x -= Math.cos(p.heading) * left
    p.z -= Math.sin(p.heading) * left
    return p
  }
  const s = profile.sample(dist, dir)
  const off = Math.max(-(s.widthRight - EDGE), Math.min(s.offset + left, s.widthLeft - EDGE))
  s.x -= Math.cos(s.heading) * off
  s.z -= Math.sin(s.heading) * off
  return s
}
