import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import type { HoleUniforms } from './holes'
import { holeUniforms, patchHoles } from './holes'
import type { TileEntry, TileIndex } from './types'

export interface StreamOptions {
  radius: Record<number, [number, number]>
  maxConcurrent: number
  maxHoles: number
  anisotropy?: number // for textured tiles (the city map); the renderer's maximum
}

interface Slot {
  entry: TileEntry | null // null for far.glb
  bounds: [number, number, number, number] | null
  url: string
  object?: THREE.Object3D
  holes: HoleUniforms
  state: 'idle' | 'loading' | 'ready' | 'failed'
  /** Land cover letter for the sounds of the place: f trees, u buildings, g otherwise. */
  cover?: string
}

export function makeLoader(): GLTFLoader {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
}

function rectDistance(b: [number, number, number, number], x: number, z: number): number {
  const dx = Math.max(b[0] - x, 0, x - b[2])
  const dz = Math.max(b[1] - z, 0, z - b[3])
  return Math.hypot(dx, dz)
}

function overlaps(a: number[], b: number[]): boolean {
  return a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
}

function contains(outer: number[], inner: number[]): boolean {
  return (
    outer[0] <= inner[0] && outer[1] <= inner[1] && outer[2] >= inner[2] && outer[3] >= inner[3]
  )
}

// Holes that touch share an edge, and the coarse ground leaks through that edge as a
// hairline (one pixel wide, so metres wide far away). Each hole is pushed SEAM_PAD_M into
// any loaded neighbour that covers its whole side, so seams overlap; outer edges stay exact.
const SEAM_PAD_M = 2
// How far past its bounds a tile's content may reach.
const HOLE_REACH_M = 50

function grow(r: number[], m: number): number[] {
  return [r[0] - m, r[1] - m, r[2] + m, r[3] + m]
}

function padSeams(rects: number[][]): number[][] {
  return rects.map((r) => {
    const out = [...r]
    for (const o of rects) {
      if (o === r) continue
      const spansZ = o[1] <= r[1] && o[3] >= r[3]
      const spansX = o[0] <= r[0] && o[2] >= r[2]
      if (spansZ && o[2] === r[0]) out[0] = r[0] - SEAM_PAD_M
      if (spansZ && o[0] === r[2]) out[2] = r[2] + SEAM_PAD_M
      if (spansX && o[3] === r[1]) out[1] = r[1] - SEAM_PAD_M
      if (spansX && o[1] === r[3]) out[3] = r[3] + SEAM_PAD_M
    }
    return out
  })
}

const ray = new THREE.Raycaster()
const DOWN = new THREE.Vector3(0, -1, 0)
const from = new THREE.Vector3()
const hits: THREE.Intersection[] = []

// Loads tiles near the rider and drops far ones. far.glb is always loaded.
export class TileStreamer {
  readonly group = new THREE.Group()
  private readonly slots: Slot[]
  private readonly far: Slot
  private loading = 0
  private wanted = new Set<Slot>()
  private waiters: (() => void)[] = []
  private lastPos: [number, number] | null = null
  private readonly opts: StreamOptions
  private readonly loader: GLTFLoader
  // Unlit materials (palette_unlit crowns) ignore the lights, so moods tint them through `tint`.
  private readonly unlit = new Set<THREE.MeshBasicMaterial>()
  private readonly unlitTint = new THREE.Color(1, 1, 1)

  constructor(base: string, index: TileIndex, opts: StreamOptions, loader = makeLoader()) {
    this.opts = opts
    this.loader = loader
    const holes = () => holeUniforms(opts.maxHoles)
    this.far = {
      entry: null,
      bounds: null,
      url: base + index.far.file,
      holes: holes(),
      state: 'idle',
    }
    this.slots = index.tiles.map((entry) => ({
      entry,
      bounds: entry.bounds,
      url: `${base}tiles/${entry.file}`,
      holes: holes(),
      state: 'idle',
    }))
    this.group.name = 'pack'
  }

  /** Multiplies every unlit material's own colour by `c` (white is as built). */
  tint(c: THREE.Color): void {
    if (c.equals(this.unlitTint)) return
    this.unlitTint.copy(c)
    for (const m of this.unlit) m.color.copy(m.userData.base as THREE.Color).multiply(c)
  }

  /** Shrinks the LOD 0 radii on a slow device (quality levels below low). */
  nearScale = 1

  // Call whenever the rider moves.
  update(x: number, z: number): void {
    this.lastPos = [x, z]
    this.wanted = new Set([this.far])
    for (const slot of this.slots) {
      const [l, u] = this.opts.radius[slot.entry!.lod] ?? [0, 0]
      const k = slot.entry!.lod === 0 ? this.nearScale : 1
      const [load, unload] = [l * k, u * k]
      const dist = rectDistance(slot.bounds!, x, z)
      if (dist <= load) this.wanted.add(slot)
      else if (dist > unload && slot.state === 'ready') this.unload(slot)
    }
    const queue = [...this.wanted]
      .filter((s) => s.state === 'idle')
      .sort((a, b) => this.priority(a, x, z) - this.priority(b, x, z))
    for (const slot of queue) {
      if (this.loading >= this.opts.maxConcurrent) break
      void this.load(slot)
    }
    this.notify()
  }

  // Finer tiles first, nearest first.
  private priority(slot: Slot, x: number, z: number): number {
    if (!slot.entry) return -1
    return slot.entry.lod * 1e6 + rectDistance(slot.bounds!, x, z)
  }

  private async load(slot: Slot): Promise<void> {
    slot.state = 'loading'
    this.loading++
    let gltf: GLTF | null = null
    try {
      gltf = await this.loader.loadAsync(slot.url)
    } catch (err) {
      console.error(`tile ${slot.url} failed to load`, err)
    }
    this.loading--
    if (!gltf) {
      slot.state = 'failed'
      return this.next()
    }
    slot.object = gltf.scene
    const count = { trees: 0, buildings: 0 }
    slot.object.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const group = o.name in count ? o.name : o.parent?.name
      if (group === 'trees' || group === 'buildings')
        count[group] += (mesh as THREE.InstancedMesh).isInstancedMesh
          ? (mesh as THREE.InstancedMesh).count
          : 1
      // The finest tiles take the riders' shadows.
      mesh.receiveShadow = slot.entry?.lod === 0
      const material = mesh.material as THREE.MeshStandardMaterial
      patchHoles(material, slot.holes, this.opts.maxHoles)
      // the city map is seen at grazing angles: anisotropic filtering keeps it crisp
      if (material.map) material.map.anisotropy = this.opts.anisotropy ?? 1
      const basic = mesh.material as THREE.MeshBasicMaterial
      if (basic.isMeshBasicMaterial) {
        basic.userData.base = basic.color.clone()
        basic.color.multiply(this.unlitTint)
        this.unlit.add(basic)
      }
    })
    slot.cover = count.trees > count.buildings * 3 ? 'f' : count.buildings > 0 ? 'u' : 'g'
    slot.state = 'ready'
    this.group.add(slot.object)
    this.refreshHoles()
    this.next()
  }

  // Start queued loads from the last rider position, then wake any waiters.
  private next(): void {
    if (this.lastPos) this.update(...this.lastPos)
    else this.notify()
  }

  private unload(slot: Slot): void {
    slot.object?.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.geometry.dispose()
      ;(mesh.material as THREE.MeshStandardMaterial).map?.dispose()
      ;(mesh.material as THREE.Material).dispose()
      this.unlit.delete(mesh.material as THREE.MeshBasicMaterial)
    })
    if (slot.object) this.group.remove(slot.object)
    slot.object = undefined
    slot.state = 'idle'
    this.refreshHoles()
  }

  // Each tile hides the ground covered by loaded finer tiles. Coarse holes go first and
  // finer holes already inside one are skipped, which keeps the far ring under maxHoles.
  private refreshHoles(): void {
    const ready = this.slots
      .filter((s) => s.state === 'ready')
      .sort((a, b) => b.entry!.lod - a.entry!.lod)
    for (const target of [this.far, ...this.slots]) {
      if (target.state !== 'ready') continue
      const lod = target.entry?.lod ?? Infinity
      const rects: number[][] = []
      for (const s of ready) {
        if (s.entry!.lod >= lod) continue
        // a tile's content spills a little past its bounds (the coarse road ribbon, tree
        // crowns), so finer tiles just beyond its edge cut holes in it too
        if (target.bounds && !overlaps(grow(target.bounds, HOLE_REACH_M), s.bounds!)) continue
        if (rects.some((r) => contains(r, s.bounds!))) continue
        rects.push(s.bounds!)
      }
      if (rects.length > this.opts.maxHoles)
        console.warn(`${rects.length} holes, limit ${this.opts.maxHoles}`)
      const n = Math.min(rects.length, this.opts.maxHoles)
      const padded = padSeams(rects.slice(0, n))
      for (let i = 0; i < n; i++)
        target.holes.uHoles.value[i].set(padded[i][0], padded[i][1], padded[i][2], padded[i][3])
      target.holes.uHoleCount.value = n
    }
  }

  /** Height of the finest loaded terrain under (x, z), in pack metres (the group sits at the origin). */
  ground(x: number, z: number): number | undefined {
    for (const s of this.slots) {
      const b = s.bounds!
      if (s.state !== 'ready' || x < b[0] || x >= b[2] || z < b[1] || z >= b[3]) continue
      const terrain = s.object!.getObjectByName('terrain')
      if (!terrain) continue
      ray.set(from.set(x, 1e4, z), DOWN)
      hits.length = 0
      ray.intersectObject(terrain, true, hits)
      if (hits.length) return hits[0].point.y
    }
    return undefined
  }

  /** The land cover letter of the finest loaded tile at (x, z). */
  coverAt(x: number, z: number): string {
    for (const s of this.slots) {
      const b = s.bounds!
      if (s.state === 'ready' && x >= b[0] && x < b[2] && z >= b[1] && z < b[3])
        return s.cover ?? 'g'
    }
    return 'g'
  }

  dispose() {
    for (const s of [this.far, ...this.slots]) if (s.state === 'ready') this.unload(s)
  }

  get isSettled(): boolean {
    return (
      this.loading === 0 &&
      [...this.wanted].every((s) => s.state === 'ready' || s.state === 'failed')
    )
  }

  // Resolves once every wanted tile has loaded.
  settled(): Promise<void> {
    if (this.isSettled) return Promise.resolve()
    return new Promise((resolve) => this.waiters.push(resolve))
  }

  private notify(): void {
    if (!this.isSettled) return
    const waiters = this.waiters
    this.waiters = []
    waiters.forEach((w) => w())
  }

  stats(): { tiles: number; triangles: number; drawCalls: number } {
    const ready = this.slots.filter((s) => s.state === 'ready')
    return {
      tiles: ready.length,
      triangles: ready.reduce((n, s) => n + s.entry!.triangles, 0),
      drawCalls: ready.reduce((n, s) => n + s.entry!.draw_calls, 0),
    }
  }
}
