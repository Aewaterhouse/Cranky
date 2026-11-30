import { describe, expect, it } from 'vitest'
import { TRAFFIC, type Herd } from '../src/scene/route/lifePlan'
import { PackLifePlan, anchorXZ, oncomingLane } from '../src/scene/pack/packLife'
import type { Pack } from '../src/scene/pack/load'
import { FUN } from '../src/scene/route/funVis'
import { VIS } from '../src/scene/params'
import { baked, readPack } from './readPack'

const P = VIS.route.pack.life
const L = FUN.life
const ids = baked.map((r) => r.id)
const closedOf = (pack: Pack) => pack.route.loop && pack.route.length_m < VIS.route.pack.closedLoopM

/** Every herd of a pack's plan, start to finish. */
function herds(id: string, pack: Pack, o: { bush: boolean; traffic: boolean }, when?: Date) {
  const plan = new PackLifePlan(id, pack.profile, pack.anchors, o, when)
  const out: Herd[] = []
  for (let k = 0; k * VIS.route.chunk < pack.route.length_m; k++) out.push(...plan.chunk(k))
  return out
}

/** Where an oncoming car at `d` sits: metres right of the centreline, the road's width there, and its gap to us. */
function oncoming(pack: Pack, d: number) {
  const { profile } = pack
  const c = profile.sample(d, 'forward')
  const me = profile.rideSample(d, 'forward')
  const car = oncomingLane(profile)(d)
  // The forward rider's right is (cos h, sin h) in x, z.
  const right = (car.x - c.x) * Math.cos(c.heading) + (car.z - c.z) * Math.sin(c.heading)
  return { right, width: c.widthRight, gap: Math.hypot(car.x - me.x, car.z - me.z), flags: c.flags }
}

describe('life on baked routes', () => {
  it.each(ids)(
    '%s: birds and beasts stand only on anchors, within their clear radius',
    async (id) => {
      const pack = await readPack(id)
      const spots = pack.anchors.map((a) => [...anchorXZ(a, pack.profile), a.clear_radius_m])
      const seen = new Set<string>()
      for (const bush of [true, false])
        for (const h of herds(id, pack, { bush, traffic: !closedOf(pack) })) {
          if (h.kind === 'magpie' || TRAFFIC.includes(h.kind)) continue
          seen.add(h.kind)
          const on = spots.find(([x, z]) => Math.hypot(x - h.x, z - h.z) < 0.01)
          expect(on, `${h.kind} at ${h.d}`).toBeDefined()
          expect(h.r!).toBeLessThanOrEqual(on![2])
        }
      for (const k of ['ibis', 'turkey', 'lorikeets']) expect(seen.has(k), k).toBe(true)
    },
  )

  it.each(ids)(
    '%s: oncoming traffic keeps right of centre, inside the road, clear of us',
    async (id) => {
      const pack = await readPack(id)
      // Everywhere but one-way stretches, where no car drives.
      for (let d = 0; d <= pack.profile.length; d += 1) {
        const o = oncoming(pack, d)
        if (o.flags & 32) continue
        expect(o.right, `at ${d}`).toBeGreaterThan(0)
        expect(o.right, `at ${d}`).toBeLessThanOrEqual(o.width + 0.01)
        expect(o.gap, `at ${d}`).toBeGreaterThanOrEqual(P.passM)
      }
      // And each planned car's whole drive, from first seen to gone behind, misses every one-way stretch.
      for (const h of herds(id, pack, { bush: true, traffic: true }))
        if (TRAFFIC.includes(h.kind))
          for (let d = h.d - L.trafficSee - L.trafficGone; d <= h.d + L.towGap; d += 1) {
            const o = oncoming(pack, d)
            expect(o.flags & 32, `${h.kind} from ${h.d}, at ${d}`).toBe(0)
            expect(o.gap, `${h.kind} from ${h.d}, at ${d}`).toBeGreaterThanOrEqual(P.passM)
          }
    },
  )

  it.each(ids)('%s: magpies are rare and never close together, even in spring', async (id) => {
    const pack = await readPack(id)
    const len = pack.route.length_m
    for (const when of [new Date(2026, 9, 1), new Date(2026, 5, 1)]) {
      const ds = herds(id, pack, { bush: true, traffic: true }, when)
        .filter((h) => h.kind === 'magpie')
        .map((h) => h.d)
      expect(ds.length).toBeLessThanOrEqual(Math.max(1, Math.round(len / P.magpieEveryM)))
      for (let i = 1; i < ds.length; i++)
        expect(ds[i] - ds[i - 1]).toBeGreaterThanOrEqual(P.magpieGapM)
      if (pack.route.loop && ds.length > 1)
        expect(len - (ds.at(-1)! - ds[0])).toBeGreaterThanOrEqual(P.magpieGapM)
    }
  })

  it.each(ids)(
    '%s: at most one rude ute a ride, the same every time, none on a closed circuit',
    async (id) => {
      const pack = await readPack(id)
      const flips = (seed: string, traffic: boolean) =>
        herds(seed, pack, { bush: true, traffic }).filter((h) => h.flip)
      let some = 0
      for (let i = 0; i < 12; i++) {
        const f = flips(`${id}-${i}`, true)
        expect(f.length).toBeLessThanOrEqual(1)
        if (f.length) expect(f[0].kind).toBe('ute')
        expect(flips(`${id}-${i}`, true).map((h) => h.d)).toEqual(f.map((h) => h.d))
        expect(flips(`${id}-${i}`, false)).toHaveLength(0)
        some += f.length
      }
      expect(some).toBeGreaterThan(0)
    },
  )
})
