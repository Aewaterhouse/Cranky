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
 * Where oncoming traffic drives at forward metres `d`: the middle of the oncoming lane, halfway between the
 * centreline and the reverse riders' line (oncoming cyclists keep to that line, by the far kerb).
 */
export const oncomingLane = (profile: Profile) => (d: number) => {
  const c = profile.sample(d, 'forward')
  const r = profile.rideSample(profile.length - d, 'reverse')
  return { x: (c.x + r.x) / 2, y: c.y, z: (c.z + r.z) / 2 }
}

/**
 * The wildlife and traffic of a baked route, a chunk at a time from the route's seed (everyone meets the same
 * birds). Everything that stands still stands on an anchor and spreads no wider than its clear radius; traffic
 * keeps to the far lane. Brisbane life: lots of birds (ibis and lorikeets in the suburbs, cockatoos and galahs in
 * the bush), a brush turkey, roos only in the bush, a magpie now and then (at least one spot; Life spaces swoops 5 to 10 km apart), no cars on a closed circuit or where
 * they would pass too close, and at most one ute with a rude driver.
 */
export class PackLifePlan {
  private cache = new Map<number, Herd[]>()
  private byChunk = new Map<number, Anchor[]>()
  private seed: number
  private lane: (d: number) => { x: number; z: number }
  /** Chunks with a magpie, and the one with the rude ute (-1 none). */
  readonly magpies = new Set<number>()
  readonly flipK: number = -1

  constructor(
    id: string,
    private profile: Profile,
    anchors: Anchor[],
    private o: { bush: boolean; traffic: boolean; tas?: boolean },
    when = new Date(),
  ) {
    const P = R.pack.life
    this.seed = seedOf(id) ^ 0x2b1d
    this.lane = oncomingLane(profile)
    for (const a of anchors) {
      if (a.kind === 'sky' || a.kind === 'water') continue
      const k = Math.floor(a.d / R.chunk)
      const list = this.byChunk.get(k) ?? []
      list.push(a)
      this.byChunk.set(k, list)
    }
    const rand = rng(this.seed ^ 0x5a5a)
    const ks: number[] = []
    for (let k = 0; k * R.chunk < profile.length; k++) {
      const mid = k * R.chunk + R.chunk / 2
      if (mid > L.endClear && mid < profile.length - L.endClear) ks.push(k)
    }
    // Magpies: rare and spaced out, a few more in spring but never past the cap (round the lap on a loop too).
    const spring = L.springMonths.includes(when.getMonth())
    const chance = (R.chunk / P.magpieEveryM) * (spring ? P.springMagpies : 1)
    const cap = Math.max(1, Math.round(profile.length / P.magpieEveryM))
    let first = -1
    let last = -1
    for (const k of ks) {
      if (rand() >= chance || this.magpies.size >= cap) continue
      if (last >= 0 && (k - last) * R.chunk < P.magpieGapM) continue
      if (profile.loop && first >= 0 && profile.length - (k - first) * R.chunk < P.magpieGapM)
        continue
      this.magpies.add(k)
      if (first < 0) first = k
      last = k
    }
    // Every course has a magpie somewhere (Life spaces the swoops by distance ridden).
    if (!this.magpies.size && ks.length) this.magpies.add(ks[Math.floor(rand() * ks.length)])
    if (o.traffic && rand() < P.flipChance) {
      const mid = (k: number) => k * R.chunk + R.chunk / 2
      const can = ks.filter((k) => !this.magpies.has(k) && this.drivable(mid(k)))
      if (can.length) this.flipK = can[Math.floor(rand() * can.length)]
    }
  }

  /**
   * True when a car seen at `d` can drive all the way past the rider in the middle of its own lane: not one-way,
   * never too close to us (`passM`) or to the oncoming cyclists' line (`cyclistM`). Narrow roads get no cars.
   */
  drivable(d: number) {
    const { passM, cyclistM } = R.pack.life
    const p = this.profile
    for (let x = d - L.trafficSee - L.trafficGone; x < d + L.towGap + 5; x += 1) {
      const c = p.sample(x, 'forward')
      if (c.flags & 32) return false
      const car = this.lane(x)
      // a reverse path round a roundabout's far side would put the lane over the island
      if (Math.hypot(car.x - c.x, car.z - c.z) > c.widthRight) return false
      if ((car.x - c.x) * Math.cos(c.heading) + (car.z - c.z) * Math.sin(c.heading) <= 0)
        return false
      const me = p.rideSample(x, 'forward')
      const them = p.rideSample(p.length - x, 'reverse')
      if (Math.hypot(car.x - me.x, car.z - me.z) < passM) return false
      if (Math.hypot(car.x - them.x, car.z - them.z) < cyclistM) return false
    }
    return true
  }

  chunk(k: number): Herd[] {
    let list = this.cache.get(k)
    if (!list) this.cache.set(k, (list = this.plan(k)))
    return list
  }

  /** Where the first herd (of `kind`, if given) starts after `d` metres, for the harness. */
  next(d: number, kind?: string): Herd | undefined {
    for (let k = Math.max(0, Math.floor(d / R.chunk)); k * R.chunk < this.profile.length; k++)
      for (const h of this.chunk(k)) if (h.d > d && (!kind || h.kind === kind)) return h
    return undefined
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
      const h: Herd = {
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
      }
      out.push(h)
      return h
    }
    const spots = this.byChunk.get(k) ?? []
    // Birds most chunks (now and then a roo or a turkey), on an anchor, no wider than its clear radius.
    if (spots.length && rand() < P.flockChance) {
      const a = spots[Math.floor(rand() * spots.length)]
      const w = this.o.tas ? P.tas : this.o.bush ? P.bush : P.suburb
      const kind = weighted(Object.keys(w) as LifeKind[], (q) => w[q], rand())!
      const [x, z] = anchorXZ(a, this.profile)
      const r = Math.min(L.kinds[kind].r, a.clear_radius_m)
      const h = add(kind, a.d, a.side === 'left' ? -1 : 1, x, z, r)
      if (kind === 'roos') h.n = 1
    }
    const mid = d0 + R.chunk / 2
    const s = this.profile.sample(mid, 'forward')
    const [ut, uk] = [rand(), rand()]
    if (this.magpies.has(k)) add('magpie', mid, 1, s.x, s.z)
    else if (k === this.flipK) Object.assign(add('ute', mid, 1, s.x, s.z), { flip: true, rank: 0 })
    else if (this.o.traffic && ut < P.trafficChance && this.drivable(mid))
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
