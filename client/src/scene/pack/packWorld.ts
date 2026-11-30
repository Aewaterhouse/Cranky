import * as THREE from 'three'
import type { Route } from '../../core/route'
import type { Place } from '../../core/soundMix'
import { CAM } from '../camVis'
import { MoodBlend } from '../moods'
import { VIS } from '../params'
import type { PerfMon } from '../perfMon'
import { PlayerCam } from '../playerCam'
import { LEVELS, Quality, startLevel } from '../quality'
import { Sky } from '../sky'
import type { CamShot } from '../route/camShots'
import { Confetti } from '../route/confetti'
import type { Ground } from '../route/heightField'
import { Life } from '../route/life'
import { seedOf } from '../route/oddPlan'
import { Rain } from '../route/rain'
import { newPose, RoadPath } from '../route/roadPath'
import { RoadRiders } from '../route/roadRiders'
import type { RoadScene } from '../route/roadScene'
import { RouteCam } from '../route/routeCam'
import { pickMood } from '../route/routeMoods'
import type { RoadState } from '../route/routeWorld'
import { aimSun, setUpSun } from '../route/sun'
import { PackFun } from './packFun'
import { PackLifePlan } from './packLife'
import { loadPack, type Pack } from './load'
import { TileStreamer } from './tiles'

const R = VIS.route
const P = R.pack
/** Riding-line samples for the scene's road path, metres apart. */
const LINE_M = 2
/** Cells of the nearest-road height lookup, metres. */
const CELL_M = 25

/**
 * The road world of a baked route pack (cranky-routes): tiles stream in around the rider with the coarser
 * ground cut away under finer tiles, riders and the chase camera follow the pack's riding line, and the app adds
 * the sky, weather, life and the odd joke on the pack's anchors. Pack metres throughout: x east, y up, z south.
 */
export class PackWorld implements RoadScene {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera: THREE.PerspectiveCamera
  state: RoadState = { me: '', riders: [] }
  shot?: CamShot
  onShotEnd?: () => void
  perf?: PerfMon
  quality: Quality
  readonly field: Ground
  readonly riders: RoadRiders
  readonly tiles: TileStreamer
  cam: PlayerCam
  moodName = 'pack'
  sky = new Sky(true)
  private mood = new MoodBlend()
  private rig = new RouteCam()
  private rain = new Rain()
  private confetti = new Confetti()
  private life: Life
  private fun: PackFun
  private key = new THREE.DirectionalLight('#fff', 1)
  private hemi = new THREE.HemisphereLight('#fff', '#443', 1)
  private fog: THREE.Fog
  private focus = newPose()
  private frame = { at: new THREE.Vector3(), right: new THREE.Vector3(), back: new THREE.Vector3() }
  private limits: { near: number; far: number; ground: (x: number, z: number) => number }
  private view: { far: number; near: number; fog: number }
  private seed: number
  private hour = 12
  private hourAt = -Infinity
  private t = 0
  private last = performance.now()
  private raf = 0

  /** Loads the pack's small files, then builds the world; tiles keep streaming in after. */
  static async open(host: HTMLElement, route: Route) {
    return new PackWorld(host, route, await loadPack(route.baked!.url))
  }

  constructor(
    private host: HTMLElement,
    route: Route,
    readonly pack: Pack,
  ) {
    const smooth = R.antialias > 0 && LEVELS.indexOf(startLevel()) >= LEVELS.indexOf('medium')
    this.renderer = new THREE.WebGLRenderer({ antialias: smooth, logarithmicDepthBuffer: true })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    host.prepend(this.renderer.domElement)
    this.cam = new PlayerCam(this.renderer.domElement)
    const v = pack.route.view
    this.view = {
      far: v?.far_m ?? P.farM,
      near: v?.fog_near_m ?? P.fogNearM,
      fog: v?.fog_far_m ?? P.fogFarM,
    }
    this.camera = new THREE.PerspectiveCamera(R.fov, 1, P.near, this.view.far)
    this.fog = new THREE.Fog('#fff', this.view.near, this.view.fog)
    this.seed = seedOf(route.id)
    const path = new RoadPath(route, undefined, ridingLine(pack, route.distance))
    const nearY = roadHeights(path)
    this.tiles = new TileStreamer(pack.base, pack.index, {
      radius: P.radius,
      maxConcurrent: P.maxConcurrent,
      maxHoles: P.maxHoles,
      anisotropy: this.renderer.capabilities.getMaxAnisotropy(),
    })
    const ground = (x: number, z: number) => this.tiles.ground(x, z) ?? nearY(x, z)
    this.field = { path, ground }
    this.limits = { near: CAM.nearRider, far: CAM.farRider, ground }
    this.riders = new RoadRiders(path)
    this.riders.laneZero = R.lane
    this.rig.loop = !!route.loop
    const closed = !!route.loop && route.distance < P.closedLoopM
    const bush = /coot-tha|mount|hill/.test(route.id)
    const plan = new PackLifePlan(route.id, pack.profile, pack.anchors, { bush, traffic: !closed })
    this.life = new Life(plan, path, ground)
    this.fun = new PackFun(route.id, pack, bush)
    path.poseAt(0, this.riders.me)
    const k = setUpSun(this.key)
    this.scene.fog = this.fog
    this.scene.add(
      this.tiles.group,
      this.riders.group,
      this.life.group,
      this.fun.group,
      this.confetti.mesh,
      this.sky.group,
      this.rain.lines,
      k,
      k.target,
      this.hemi,
      this.camera,
    )
    addEventListener('resize', this.resize)
    this.quality = new Quality(this.renderer, () => this.resize())
    this.resize()
    this.loop()
  }

  private resize = () => {
    const { clientWidth: w, clientHeight: h } = this.host
    this.renderer.setSize(w, h)
    this.camera.aspect = w / Math.max(1, h)
    this.camera.setViewOffset(w, h, 0, h * R.viewShift, w, h)
    this.camera.updateProjectionMatrix()
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop)
    const now = performance.now()
    if (document.hidden && now - this.last < R.hiddenFrameMs) return
    const real = (now - this.last) / 1000
    this.perf?.frame(real)
    const dt = Math.min(0.1, real)
    this.last = now
    this.quality.frame(real)
    this.t += dt
    this.step(dt)
    this.renderer.render(this.scene, this.camera)
  }

  private step(dt: number) {
    if (this.t - this.hourAt > 60) {
      const now = new Date()
      this.hour = now.getHours() + now.getMinutes() / 60
      this.hourAt = this.t
    }
    const day = Math.floor(Date.now() / 86400000)
    const picked = pickMood(this.hour, this.riders.me.y, this.t, this.seed, day)
    const mood = picked === 'route' ? 'pack' : picked
    this.moodName = picked
    this.life.dusk = mood === 'routeDawn' || mood === 'routeDusk'
    const env = this.mood.update(dt, mood)
    // Moods shorten the pack's fog by as much as they shorten midday's.
    const thick = Math.min(1, env.fogFar / VIS.moods.pack.fogFar)
    this.fog.color.copy(env.fog)
    this.fog.far = this.view.fog * thick
    this.fog.near = this.view.near * thick
    this.hemi.color.copy(env.hemi)
    this.hemi.groundColor.copy(env.ground)
    this.hemi.intensity = env.hemiI
    this.key.color.copy(env.light)
    this.key.intensity = env.sunI * VIS.sun
    this.key.castShadow = VIS.shadow > 0

    this.riders.update(this.state.riders, this.state.me, dt)
    const shot = this.shot
    const d = shot?.d ?? this.riders.meD
    const me = shot ? this.field.path.poseAt(d, this.focus) : this.riders.me
    this.tiles.update(me.x, me.z)
    this.life.update(dt, this.t, d, me, this.quality.level)
    if (!shot) {
      this.rig.update(this.camera, this.field, this.riders, dt, this.t, 0, 0, 0)
      const f = this.frame
      const p = this.riders.me
      f.at.copy(this.rig.subject)
      f.right.set(p.rx, 0, p.rz).normalize()
      f.back.set(-p.fx, 0, -p.fz).normalize()
      this.cam.apply(this.camera, dt, f, this.rig.look, this.limits, CAM.route, 1.1)
    } else if (shot.update(this.camera, this.field, this.riders, 0, 0, 0)) {
      this.shot = undefined
      this.onShotEnd?.()
    }
    this.sky.update(env, this.t, this.camera.position)
    this.rain.update(mood === 'routeShower', this.camera.position, this.t, dt)
    this.confetti.update(dt)
    aimSun(this.key, env, me.x, me.y, me.z)
  }

  /** The animal or traffic the rider is passing right now, for the commentator. */
  near(): string | undefined {
    return this.life.event
  }

  /** The ground the rider is passing, for the sounds of the place, from what the nearest tile holds. */
  place(): Place {
    const { x, y, z } = this.riders.me
    return { cover: this.tiles.coverAt(x, z), y, coast: false }
  }

  party({ x, y, z }: { x: number; y: number; z: number } = this.riders.me) {
    this.confetti.burst(x, y, z)
  }

  show(o: THREE.Object3D) {
    this.scene.add(o)
  }

  cycleView = () => this.cam.cycle()

  /** PNG of the current view once the tiles around the camera are in. */
  snapshot(): string {
    this.step(0)
    this.renderer.render(this.scene, this.camera)
    return this.renderer.domElement.toDataURL('image/png')
  }

  /** Resolves once every tile wanted around the rider has loaded (dev pages and screenshots). */
  settled = () => this.tiles.settled()

  dispose() {
    cancelAnimationFrame(this.raf)
    removeEventListener('resize', this.resize)
    this.tiles.dispose()
    this.life.dispose()
    this.fun.dispose()
    this.rain.dispose()
    this.confetti.dispose()
    this.cam.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }
}

/** The forward riding line, evenly spaced over the app's lap (which matches the pack's length). */
function ridingLine(pack: Pack, length: number) {
  const n = Math.max(2, Math.round(length / LINE_M))
  const space = length / n
  const line = {
    x: new Float64Array(n + 1),
    y: new Float64Array(n + 1),
    z: new Float64Array(n + 1),
    space,
  }
  for (let i = 0; i <= n; i++) {
    const s = pack.profile.rideSample(Math.min(i * space, pack.profile.length), 'forward')
    line.x[i] = s.x
    line.y[i] = s.y
    line.z[i] = s.z
  }
  return line
}

/** Height of the nearest point of the road line, for where no tile is loaded yet. */
function roadHeights(path: RoadPath) {
  const cells = new Map<string, number[]>()
  for (let i = 0; i < path.n; i++) {
    const key = `${Math.floor(path.x[i] / CELL_M)},${Math.floor(path.z[i] / CELL_M)}`
    const list = cells.get(key) ?? []
    list.push(i)
    cells.set(key, list)
  }
  return (x: number, z: number) => {
    const cx = Math.floor(x / CELL_M)
    const cz = Math.floor(z / CELL_M)
    let best = Infinity
    let y = path.y[0]
    for (let r = 1; r < 40 && best === Infinity; r *= 2)
      for (let a = cx - r; a <= cx + r; a++)
        for (let b = cz - r; b <= cz + r; b++)
          for (const i of cells.get(`${a},${b}`) ?? []) {
            const m = (path.x[i] - x) ** 2 + (path.z[i] - z) ** 2
            if (m < best) [best, y] = [m, path.y[i]]
          }
    return y
  }
}
