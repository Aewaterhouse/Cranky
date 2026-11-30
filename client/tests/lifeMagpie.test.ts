import { describe, expect, it } from 'vitest'
import { Life } from '../src/scene/route/life'
import type { Herd } from '../src/scene/route/lifePlan'
import { FUN } from '../src/scene/route/funVis'
import { VIS } from '../src/scene/params'
import { newPose } from '../src/scene/route/roadPath'
import { funWorld } from './funWorld'

/** Swoops on `laps` of a `km` loop (or one long road) with a magpie waiting in every chunk. */
function swoops(km: number, ridden: number) {
  const w = funWorld(km, 50, () => 'g')
  const chunk = VIS.route.chunk
  const plan = {
    chunk: (k: number): Herd[] => {
      const d = k * chunk + chunk / 2
      const p = w.path.poseAt(d, newPose())
      return [{ id: k, kind: 'magpie', d, side: 1, x: p.x, z: p.z, n: 1, seed: k, rank: 0 }]
    },
  }
  const life = new Life(plan, w.path, () => 50)
  const me = newPose()
  let n = 0
  let was = false
  for (let s = 0, t = 0; s < ridden; s += 2, t += 0.2) {
    const d = s % (w.path.length - 50)
    w.path.poseAt(d, me)
    life.update(0.2, t, d, me, 'high')
    const now = life.event === 'magpie'
    if (now && !was) n++
    was = now
  }
  return n
}

describe('magpies', () => {
  const [lo, hi] = FUN.life.magpieRideM
  it('swoop only every 5 to 10 km ridden, however many trees they wait in', () => {
    const n = swoops(20, 40_000)
    expect(n).toBeGreaterThanOrEqual(Math.floor(40_000 / hi))
    expect(n).toBeLessThanOrEqual(Math.ceil(40_000 / lo))
  })
  it('keep the gap across laps of a short circuit', () => {
    const n = swoops(1, 30_000)
    expect(n).toBeGreaterThanOrEqual(Math.floor(30_000 / hi))
    expect(n).toBeLessThanOrEqual(Math.ceil(30_000 / lo))
  })
})
