import * as THREE from 'three'
import { clamp } from '../math'
import { VIS } from '../params'
import type { Level } from '../quality'
import { makeRider } from '../riders'
import { levelPhase, newRoadPose, poseWants, type RoadPose } from '../route/riderPose'
import { CyclistPlan, dirOf, memberAt, placeAt, twoWay, type Bunch } from './cyclistPlan'
import type { Profile } from './profile'

const R = VIS.route
const TAU = Math.PI * 2

interface Fig {
  r: ReturnType<typeof makeRider>
  want: RoadPose
  now: RoadPose
  phase: number
  free: boolean
}

/** A bunch on the road: its leader at forward metres `lead` (counted like the rider's own distance). */
interface Live {
  b: Bunch
  lead: number
  figs: Fig[]
}

/**
 * Other people out on their bikes on a baked route: a small pool of rider figures handed to the bunches of the
 * plan as the rider comes up to them. Scenery only, never in the rider list.
 */
export class Cyclists {
  group = new THREE.Group()
  private plan: CyclistPlan
  private figs: Fig[]
  private live: Live[] = []
  private fired = new Set<Bunch>()

  constructor(
    id: string,
    private profile: Profile,
    closed: boolean,
  ) {
    const C = R.pack.riders
    this.plan = new CyclistPlan(id, profile, closed)
    this.figs = Array.from({ length: C.pool }, (_, i) => {
      const r = makeRider(C.colours[i % C.colours.length], `ride-by-${i}`, true)
      r.tag.visible = r.root.visible = false
      this.group.add(r.root)
      return { r, want: newRoadPose(), now: newRoadPose(), phase: i, free: true }
    })
  }

  /** Metres from `d` ahead to forward metres `at`; on a loop the nearer way round. */
  private ahead(at: number, d: number) {
    const a = at - d
    const L = this.profile.length
    return this.profile.loop ? a - L * Math.round(a / L) : a
  }

  /** Call every frame with the rider's distance `d`. */
  update(dt: number, d: number, level: Level) {
    const C = R.pack.riders
    this.group.visible = !C.hideAt.includes(level)
    if (!this.group.visible) return
    const chunks = Math.ceil(this.profile.length / R.chunk)
    const kc = Math.floor(this.profile.wrap(d) / R.chunk)
    const reach = Math.ceil(C.seeM / R.chunk) + 1
    for (let k = kc - reach; k <= kc + reach; k++)
      for (const b of this.plan.chunk(this.profile.loop ? ((k % chunks) + chunks) % chunks : k)) {
        const a = this.ahead(b.d, d)
        if (Math.abs(a) > C.seeM) this.fired.delete(b)
        else if (a > C.seeM / 2 && !this.fired.has(b)) {
          this.fired.add(b)
          this.setOff(b, d, a)
        }
      }
    for (let j = this.live.length - 1; j >= 0; j--)
      if (!this.move(this.live[j], dt, d)) this.retire(j)
  }

  /** Oncoming bunches start out at `seeM`, slow riders where they are, fast ones behind the camera. */
  private setOff(b: Bunch, d: number, a: number) {
    const C = R.pack.riders
    const lead = b.kind === 'oncoming' ? d + C.seeM : b.kind === 'slow' ? d + a : d - C.goneM
    if (!this.profile.loop && (lead < 0 || lead > this.profile.length)) return
    if (b.kind === 'oncoming' && !twoWay(this.profile, d, lead)) return
    const figs: Fig[] = []
    for (let i = 0; i < this.figs.length && figs.length < b.n; i++) {
      const f = this.figs[(b.colour + i) % this.figs.length]
      if (!f.free) continue
      f.free = false
      f.r.root.visible = true
      figs.push(f)
    }
    if (figs.length) this.live.push({ b, lead, figs })
  }

  private retire(j: number) {
    for (const f of this.live[j].figs) {
      f.free = true
      f.r.root.visible = false
    }
    this.live.splice(j, 1)
  }

  /** Rides a bunch on and poses its riders; false once it has gone by or off the route. */
  private move(l: Live, dt: number, d: number) {
    const C = R.pack.riders
    const P = R.feel.rider
    const L = this.profile.length
    const { kind, speed } = l.b
    const dir = dirOf(kind)
    const back = dir === 'reverse'
    const own = (f: number) => (back ? L - f : f)
    const climb = Math.max(0, this.profile.sample(own(l.lead), dir).grade)
    const v = kind === 'slow' ? speed : speed * Math.max(C.hillMin, 1 - climb * 100 * C.hill)
    l.lead += (back ? -v : v) * dt
    const rel = this.ahead(l.lead, d)
    if (!this.profile.loop && (l.lead < 0 || l.lead > L)) return false
    if (
      back ? rel + (l.figs.length / 2) * C.gap < -C.goneM : rel < -C.goneM || rel > C.seeM + C.goneM
    )
      return false
    const k = clamp(dt * P.ease)
    l.figs.forEach((f, i) => {
      const [m, left] = memberAt(kind, i, own(l.lead))
      const s = placeAt(this.profile, m, dir, left)
      const cadence = s.grade < C.coastGrade ? 0 : C.cadence
      const { want, now } = f
      poseWants({ grade: s.grade, speed: v, cadence }, want, want)
      now.stand += (want.stand - now.stand) * k
      now.tuck += (want.tuck - now.tuck) * k
      if (want.coast) f.phase += (levelPhase(f.phase) - f.phase) * clamp(dt * P.levelRate)
      else f.phase += (cadence / 60) * TAU * dt
      f.r.pose('ride', f.phase, 0, now)
      f.r.bike.roll(m)
      f.r.root.position.set(s.x, s.y, s.z)
      f.r.root.rotation.set(Math.atan(s.grade), -s.heading, -s.bank, 'YXZ')
    })
    return true
  }
}
