import * as THREE from 'three'
import { BB } from '../bike'
import { Mesher, box, ico, span } from '../util'

type V3 = [number, number, number]
const SKIN = '#c58c66'
const SHORTS = '#23252c'
const TYRE = '#202024'

const o = new THREE.Object3D()
const tube = (m: Mesher, a: V3, b: V3, col: string, t: number, w = t) => {
  span(o, new THREE.Vector3(...a), new THREE.Vector3(...b))
  const r = o.rotation
  m.add(box(w, t, 1), col, o.position.toArray(), [r.x, r.y, r.z], [1, 1, o.scale.z])
}

/**
 * A rider on a bike in a few dozen triangles, posed mid-stroke, in the same frame as `makeRider` (origin on the
 * road, facing -z). `kit` is white, for the jersey colour: frame, torso and helmet. `rest` is coloured.
 */
function geos() {
  const kit = new Mesher(0.04)
  const bb: V3 = [0, BB.y, -BB.f]
  const seat: V3 = [0, 0.92, 0.3]
  const head: V3 = [0, 0.84, -0.4]
  for (const [a, b] of [
    [bb, seat],
    [bb, head],
    [seat, head],
    [seat, [0, 0.34, 0.55]],
    [head, [0, 0.34, -0.55]],
  ] as [V3, V3][])
    tube(kit, a, b, '#fff', 0.06)
  const hip: V3 = [0, 1.05, 0.3]
  const shoulder: V3 = [0, 1.4, -0.2]
  tube(kit, hip, shoulder, '#fff', 0.24, 0.34)
  kit.add(ico(0.13), '#fff', [0, 1.6, -0.36], [0, 0, 0], [1, 0.7, 1.2])
  const rest = new Mesher(0.04)
  for (const z of [0.55, -0.55])
    rest.add(new THREE.TorusGeometry(0.33, 0.035, 3, 10).rotateY(Math.PI / 2), TYRE, [0, 0.34, z])
  rest.add(ico(0.11), SKIN, [0, 1.53, -0.36])
  for (const s of [-1, 1]) {
    const knee: V3 = [s * 0.13, 0.72, s * 0.08 - 0.1]
    const foot: V3 = [s * 0.11, BB.y + s * 0.12, -BB.f + s * 0.1]
    tube(rest, [s * 0.1, 1.02, 0.3], knee, SHORTS, 0.12)
    tube(rest, knee, foot, SKIN, 0.09)
    tube(rest, [s * 0.17, 1.36, -0.2], [s * 0.19, 0.95, -0.5], SKIN, 0.07)
  }
  return { kit: kit.build(), rest: rest.build() }
}

/** Far-off race riders, every one drawn by two instanced meshes. Call `begin`, `add` each rider, then `end`. */
export class FarRiders {
  readonly group = new THREE.Group()
  private geo = geos()
  private kit = this.make(0, true)
  private rest = this.make(0, false)
  private n = 0

  private make(cap: number, kit: boolean) {
    const m = new THREE.InstancedMesh(
      kit ? this.geo.kit : this.geo.rest,
      new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
      cap,
    )
    // The riders move every frame, so a bounding sphere worked out once would cull them wrongly.
    m.frustumCulled = false
    this.group.add(m)
    return m
  }

  begin() {
    this.n = 0
  }

  /** Draws a rider where `root` (a hidden full figure) is, its matrix already set, in its jersey colour. */
  add(root: THREE.Object3D, colour: THREE.Color) {
    if (this.n === this.kit.instanceMatrix.count) {
      const cap = Math.max(8, this.n * 2)
      for (const m of [this.kit, this.rest]) {
        this.group.remove(m)
        m.dispose()
      }
      this.kit = this.make(cap, true)
      this.rest = this.make(cap, false)
    }
    root.updateMatrix()
    this.kit.setMatrixAt(this.n, root.matrix)
    this.rest.setMatrixAt(this.n, root.matrix)
    this.kit.setColorAt(this.n++, colour)
  }

  end() {
    for (const m of [this.kit, this.rest]) {
      m.count = this.n
      m.instanceMatrix.needsUpdate = true
    }
    if (this.kit.instanceColor) this.kit.instanceColor.needsUpdate = true
  }
}
