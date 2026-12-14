import * as THREE from 'three'
import type { Look } from '../../core/body'
import { clamp } from '../math'
import { makeRider } from '../riders'
import { VIS } from '../params'
import { canvasTex } from '../util'
import { FarRiders } from './farRiders'
import { bendLean, levelPhase, newRoadPose, poseWants, type RoadPose } from './riderPose'
import { newPose, type Pose, type RoadPath } from './roadPath'

const COLOURS = ['#e94f37', '#3f88c5', '#44bba4', '#f6ae2d', '#9b5de5', '#f15bb5']
/** A reported position this far from where we drew the rider is a jump, not drift. */
const SNAP_M = 60
/** The id of the ghost of my own best effort (core/ghost.ts); a mate's is `ghost:<their id>`. */
const GHOST_ME = 'ghost:me'
const P = VIS.route.feel.rider
/** Name tags are sized for the bus roof; on the road riders are nearer the camera. */
const TAG_SCALE = 0.55

/** One rider on the road, as every road game reports it. */
export interface RoadRider {
  id: string
  name: string
  /** Metres along the route. */
  d: number
  /** Metres right of the centreline (negative is left). */
  offset: number
  /** m/s */
  speed: number
  cadence: number
  look?: Look
  /** Watts now; left out, the rider is taken to be pedalling. */
  power?: number
  /** Power as a share of the rider's FTP, for getting out of the saddle on hard efforts. */
  effort?: number
  /** Arms up: over the top or at the finish. */
  cheer?: boolean
  /** A best effort ridden again: drawn see-through. */
  ghost?: boolean
}

const WHITE = new THREE.Color('#ffffff')
/** Makes a figure see-through and pale. Its materials are copied first: riders share some. */
function ghostify(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const one = (src: THREE.Material) => {
      const c = src.clone() as THREE.MeshLambertMaterial
      c.transparent = true
      c.opacity = VIS.route.ghost.opacity
      c.depthWrite = false
      c.color?.lerp(WHITE, VIS.route.ghost.pale)
      return c
    }
    m.material = Array.isArray(m.material) ? m.material.map(one) : one(m.material)
    m.castShadow = false
  })
}

/** A faint disc with a bright band round its edge, `width` of its radius wide: tinted to make my rider's ring. */
const ringTex = (width: number, fill: number) =>
  canvasTex(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
    const mid = 1 - width / 2
    g.addColorStop(0, `rgba(255,255,255,${fill / 2})`)
    g.addColorStop(Math.max(0, mid - width / 2), `rgba(255,255,255,${fill})`)
    g.addColorStop(mid, 'rgba(255,255,255,1)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    x.fillStyle = g
    x.fillRect(0, 0, 128, 128)
  })

/** My rider's ring on the road (`VIS.route.meRing`), lying flat; its texture is redrawn when its look changes. */
function meRing() {
  const mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false })
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -2
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat)
  mesh.renderOrder = 1
  let drawn = ''
  return Object.assign(mesh, {
    /** Puts the ring under a rider at `at`, facing `yaw`, on a road of `grade` and `bank`, at time `t` (s). */
    place(at: THREE.Vector3, yaw: number, grade: number, bank: number, t: number) {
      const R = VIS.route.meRing
      if (`${R.width} ${R.fill}` !== drawn) {
        drawn = `${R.width} ${R.fill}`
        mat.map?.dispose()
        mat.map = ringTex(R.width, R.fill)
        mat.needsUpdate = true
      }
      mat.color.set(R.colour)
      mat.opacity =
        R.opacity * (1 - R.pulse * (0.5 + 0.5 * Math.sin((t * Math.PI * 2) / R.periodS)))
      mesh.scale.set(R.across, 1, R.along)
      mesh.position.copy(at)
      mesh.position.y += R.lift
      mesh.rotation.set(Math.atan(grade), yaw, -bank, 'YXZ')
    },
  })
}

interface Entry {
  id: string
  look?: Look
  r: ReturnType<typeof makeRider>
  d: number
  /** The last reported distance, and how far off it we still are. */
  told: number
  err: number
  phase: number
  /** Metres right of the centreline as drawn, eased towards the reported offset. */
  off?: number
  seen: boolean
  ghost?: boolean
  colour: THREE.Color
  /** Drawn as a full figure (else by `FarRiders`), and how near that makes it for the swap, m. */
  full: boolean
  gap: number
  /** What the rider is heading for (0 or 1 each) and where the pose has eased to. */
  want: RoadPose
  now: RoadPose
}

/** Rider figures placed on the road. Positions arrive a few times a second and are smoothed in between. */
export class RoadRiders {
  group = new THREE.Group()
  /** The riders drawn as full figures this frame. */
  readonly near: THREE.Object3D[] = []
  private far = new FarRiders()
  private others: Entry[] = []
  /** Where "me" was drawn last frame. */
  readonly me = newPose()
  meD = 0
  meOffset = 0
  meSpeed = 0
  /** How far "me" leans into the bend (positive right) and is tucked (0..1), for the camera. */
  meLean = 0
  meTuck = 0
  private map = new Map<string, Entry>()
  private list: Entry[] = []
  private pose: Pose = newPose()
  private ring = meRing()
  private t = 0

  /**
   * Subtracted from every reported offset. A baked pack's path is already the riding line, so the usual lane
   * (`VIS.route.lane`) is zero there and only the spread around it shows.
   */
  laneZero = 0
  /** A baked pack's [least, most] offset at `d` that keeps a rider on the road. */
  room?: (d: number) => [number, number]

  constructor(private path: RoadPath) {
    this.group.add(this.far.group, this.ring)
  }

  /** `ring` marks my rider on the road (group rides and races); `noTags` hides everyone's name tag (races). */
  update(
    riders: RoadRider[],
    me: string,
    dt: number,
    o: { ring?: boolean; noTags?: boolean } = {},
  ) {
    this.t += dt
    this.ring.visible = false
    for (let i = 0; i < this.list.length; i++) this.list[i].seen = false
    const mine = riders.find((r) => r.id === me)
    for (let i = 0; i < riders.length; i++) {
      const s = riders[i]
      let e = this.map.get(s.id)
      if (!e) {
        const colour = COLOURS[this.map.size % COLOURS.length]
        const r = makeRider(colour, s.id === GHOST_ME ? me : s.id.replace('ghost:', ''), true)
        e = {
          id: s.id,
          r,
          d: s.d,
          told: s.d,
          err: 0,
          phase: this.map.size,
          ghost: s.ghost,
        } as Entry
        e.colour = new THREE.Color(colour)
        e.full = true
        e.want = newRoadPose()
        e.now = newRoadPose()
        r.tag.scale.multiplyScalar(TAG_SCALE)
        r.label(s.name, null, 'riding')
        if (s.ghost) ghostify(r.root)
        this.group.add(r.root)
        this.map.set(s.id, e)
        this.list.push(e)
      }
      e.seen = true
      e.r.tag.visible = s.id !== me && !o.noTags
      // Lane changes (the server shuffles a bunch two abreast) slide across rather than jump.
      const lane = s.offset - this.laneZero
      e.off = e.off === undefined ? lane : e.off + (lane - e.off) * clamp(dt * 2)
      // Dead reckoning at the reported speed; each new report's error is paid off smoothly.
      if (s.d !== e.told) {
        e.told = s.d
        e.err = s.d - e.d
      }
      const fix = e.err * (Math.abs(e.err) > SNAP_M ? 1 : clamp(dt * 3))
      e.err -= fix
      e.d += s.speed * dt + fix
      const p = this.path.poseAt(e.d, this.pose)
      const { r, want, now } = e
      poseWants({ ...s, grade: p.grade }, want, want)
      const k = clamp(dt * P.ease)
      now.stand += (want.stand - now.stand) * k
      now.tuck += (want.tuck - now.tuck) * k
      now.cheer += (want.cheer - now.cheer) * k
      // Coasting: the cranks stop and settle level. Otherwise they turn at the cadence.
      if (want.coast) e.phase += (levelPhase(e.phase) - e.phase) * clamp(dt * P.levelRate)
      else e.phase += (s.cadence / 60) * Math.PI * 2 * dt
      // My own ghost has my body (not my hat: a ghost's parts are made see-through once, when it appears).
      const look = s.id === GHOST_ME ? { body: mine?.look?.body } : s.look
      if (e.look !== look) r.setLook((e.look = look))
      const room = this.room?.(e.d)
      const off = room ? Math.min(room[1], Math.max(room[0], e.off)) : e.off
      r.root.position.set(p.x + p.rx * off, p.y - off * Math.sin(p.bank), p.z + p.rz * off)
      const lean = bendLean(s.speed, p.curv)
      const yaw = Math.atan2(-p.fx, -p.fz)
      r.root.rotation.set(Math.atan(p.grade), yaw, -lean - p.bank, 'YXZ')
      if (s.id === me) {
        this.ring.visible = !!o.ring
        if (o.ring) this.ring.place(r.root.position, yaw, p.grade, p.bank, this.t)
        Object.assign(this.me, p)
        this.meD = e.d
        this.meOffset = off
        this.meSpeed = s.speed
        this.meLean = lean
        this.meTuck = now.tuck
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]
      if (e.seen) continue
      this.group.remove(e.r.root)
      this.map.delete(e.id)
      this.list.splice(i, 1)
    }
    this.lod(me)
  }

  /**
   * Picks the riders nearest "me" to draw in full (with hysteresis, see `VIS.route.riderLod`) and poses them;
   * the rest go to the cheap instanced riders. Me and ghosts are always full.
   */
  private lod(me: string) {
    const L = VIS.route.riderLod
    const at = this.map.get(me)?.r.root.position
    const o = this.others
    o.length = 0
    for (const e of this.list) {
      if (e.id === me || e.ghost || !at) e.full = true
      else {
        e.gap = e.r.root.position.distanceTo(at) - (e.full ? L.holdM : 0)
        o.push(e)
      }
    }
    o.sort((a, b) => a.gap - b.gap)
    for (let i = 0; i < o.length; i++) o[i].full = i < L.full && o[i].gap < L.nearM
    this.near.length = 0
    this.far.begin()
    for (const e of this.list) {
      e.r.root.visible = e.full
      if (!e.full) {
        this.far.add(e.r.root, e.colour)
        continue
      }
      e.r.pose('ride', e.phase, 0, e.now)
      e.r.bike.roll(e.d)
      this.near.push(e.r.root)
    }
    this.far.end()
  }
}
