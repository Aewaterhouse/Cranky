import { VIS } from '../params'
import { FUN } from '../route/funVis'
import type { Herd, LifeKind } from '../route/lifePlan'
import { seedOf, weighted } from '../route/oddPlan'
import { rng } from '../route/scatter'
import type { Profile } from './profile'
import type { Anchor } from './types'

const R = VIS.route
const L = FUN.life

/** Where an anchor stands in pack metres: `offset_m` from the centreline, to its side. */
export function anchorXZ(a: Anchor, profile: Profile): [number, number] {
  const s = profile.sample(a.d, 'forward')
  const left = a.side === 'left' ? a.offset_m : -a.offset_m
  return [s.x - Math.cos(s.heading) * left, s.z - Math.sin(s.heading) * left]
}

/**
 * The wildlife and traffic of a baked route, a chunk at a time from the route's seed (everyone meets the same
 * birds). Everything that stands still stands on an anchor and spreads no wider than its clear radius; traffic
 * keeps to the road. Brisbane life: cockatoos and galahs often, roos only in the bush, magpies in spring, and no
 * cars on a closed circuit or a one-way stretch.
 */
export class PackLifePlan {
  private cache = new Map<number, Herd[]>()
  private byChunk = new Map<number, Anchor[]>()
  private seed: number
  private magpies: number

  constructor(
    id: string,
    private profile: Profile,
    anchors: Anchor[],
    private o: { bush: boolean; traffic: boolean },
    when = new Date(),
  ) {
    this.seed = seedOf(id) ^ 0x2b1d
    for (const a of anchors) {
      if (a.kind === 'sky' || a.kind === 'water') continue
      const k = Math.floor(a.d / R.chunk)
      const list = this.byChunk.get(k) ?? []
      list.push(a)
      this.byChunk.set(k, list)
    }
    const spring = L.springMonths.includes(when.getMonth())
    this.magpies = L.magpieChance * (spring ? L.springMagpies : 1)
  }

  chunk(k: number): Herd[] {
    let list = this.cache.get(k)
    if (!list) this.cache.set(k, (list = this.plan(k)))
    return list
  }

  private plan(k: number): Herd[] {
    const P = R.pack.life
    const out: Herd[] = []
    const d0 = k * R.chunk
    if (k < 0 || d0 >= this.profile.length) return out
    const rand = rng(this.seed + k * 7919)
    const add = (kind: LifeKind, d: number, side: -1 | 1, x: number, z: number, r?: number) => {
      const def = L.kinds[kind]
      const n = def.min + Math.floor(rand() * (def.max - def.min + 1))
      out.push({
        id: k * 4 + out.length,
        kind,
        d,
        side,
        x,
        z,
        n,
        seed: rand() * 1e6,
        rank: rand(),
        r,
      })
    }
    const spots = this.byChunk.get(k) ?? []
    // Birds most chunks, on an anchor, no wider than its clear radius.
    if (spots.length && rand() < P.flockChance) {
      const a = spots[Math.floor(rand() * spots.length)]
      const kinds: LifeKind[] = this.o.bush
        ? ['cockatoos', 'galahs', 'roos']
        : ['cockatoos', 'galahs']
      const kind = weighted(kinds, (q) => (q === 'roos' ? P.roosW : L.kinds[q].w), rand())!
      const [x, z] = anchorXZ(a, this.profile)
      add(kind, a.d, a.side === 'left' ? -1 : 1, x, z, Math.min(L.kinds[kind].r, a.clear_radius_m))
      if (kind === 'roos') out[out.length - 1].n = 1
    }
    const mid = d0 + R.chunk / 2
    if (mid < L.endClear || mid > this.profile.length - L.endClear) return out
    const s = this.profile.sample(mid, 'forward')
    const [um, ut, uk] = [rand(), rand(), rand()]
    if (um < this.magpies) add('magpie', mid, 1, s.x, s.z)
    else if (this.o.traffic && !(s.flags & 32) && ut < P.trafficChance)
      add(
        weighted(['ute', 'caravan'] as LifeKind[], (q) => L.kinds[q].w, uk)!,
        mid,
        1,
        s.x,
        s.z,
      )
    return out
  }
}
