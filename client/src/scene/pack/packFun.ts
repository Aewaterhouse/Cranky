import * as THREE from 'three'
import { SIGN_LINES, type SignTag } from '../../fun/signLines'
import { hash } from '../math'
import { VIS } from '../params'
import { wrap } from '../route/funSigns'
import { FUN } from '../route/funVis'
import { seedOf } from '../route/oddPlan'
import { addBox, Tris } from '../route/roadGeo'
import { rng } from '../route/scatter'
import { Signs } from '../route/signs'
import type { Pack } from './load'
import { anchorXZ } from './packLife'
import type { Anchor } from './types'

const S = FUN.signs
const col = new THREE.Color()

/** A funny sign on a baked route: where it stands (on an anchor) and what it says. */
export interface PackSign {
  d: number
  x: number
  y: number
  z: number
  face: number
  text: string
  council: boolean
}

/** The kind of road at `d`, for picking a line that fits: a ramp ahead, just over the top, a descent, the end. */
function tagAt(pack: Pack, d: number, bush: boolean): SignTag[] {
  const p = pack.profile
  const g = (a: number, b: number) =>
    (p.sample(b, 'forward').y - p.sample(a, 'forward').y) / (b - a)
  const tags: SignTag[] = []
  if (g(d + 30, d + 230) > 0.06) tags.push('ramp')
  if (g(d - 200, d) > 0.04 && g(d, d + 150) < 0) tags.push('top')
  if (g(d, d + 400) < -0.05) tags.push('descent')
  const left = p.length - d
  if (!p.loop && left > 900 && left < 1100) tags.push('togo')
  tags.push(bush ? 'bush' : 'suburb', 'any')
  return tags
}

/**
 * Where a baked route's few funny signs stand: one every `everyM` or so on a verge anchor, each line said once
 * on the route at most, never in the first or last stretch. Seeded by the route, so everyone reads the same.
 */
export function planPackSigns(id: string, pack: Pack, bush: boolean): PackSign[] {
  const F = VIS.route.pack.fun
  const rand = rng(seedOf(id) ^ 0x51a7)
  const used = new Set<string>()
  const spots = pack.anchors
    .filter((a) => a.kind !== 'sky' && a.kind !== 'water' && a.clear_radius_m >= F.minClearM)
    .sort((a, b) => a.d - b.d)
  const out: PackSign[] = []
  let next = F.firstM + rand() * F.everyM * 0.5
  for (const a of spots) {
    if (a.d < next || a.d > pack.profile.length - F.endM) continue
    const tags = tagAt(pack, a.d, bush)
    const pick = tags
      .map((t) => SIGN_LINES.filter(([text, tag]) => tag === t && !used.has(text)))
      .find((l) => l.length)
    if (!pick) break
    const [text, , style] = pick[Math.floor(rand() * pick.length)]
    used.add(text)
    out.push(place(a, pack, wrap(text), style === 'c'))
    next = a.d + F.everyM * (0.7 + rand() * 0.6)
  }
  return out
}

function place(a: Anchor, pack: Pack, text: string, council: boolean): PackSign {
  const [x, z] = anchorXZ(a, pack.profile)
  const s = pack.profile.sample(a.d, 'forward')
  // Heading 0 is north (−z), clockwise; the board faces back down the road, turned a little towards it.
  const fx = Math.sin(s.heading)
  const fz = -Math.cos(s.heading)
  const side = a.side === 'left' ? -1 : 1
  return { d: a.d, x, y: a.ground_y, z, face: Math.atan2(-fx, -fz) + side * S.turn, text, council }
}

/** The baked route's funny signs as meshes: built once, a handful per route. */
export class PackFun {
  readonly group = new THREE.Group()
  readonly list: PackSign[]
  private signs = new Signs()

  constructor(id: string, pack: Pack, bush: boolean) {
    const F = VIS.route.pack.fun
    this.list = planPackSigns(id, pack, bush)
    for (const f of this.list) {
      const solid = new Tris(f.x, f.y, f.z)
      const n = hash(f.d)
      const [bg, fg] = f.council
        ? n < 0.5
          ? [S.yellow, S.yellowInk]
          : [S.greenBg, S.greenInk]
        : n < 0.65
          ? [S.ply, S.paint]
          : [S.ply2, S.paint2]
      const legs = f.council ? [-F.w * 0.36, F.w * 0.36] : [(n - 0.5) * F.w * 0.4]
      for (const o of legs)
        addBox(
          solid,
          f.x + Math.cos(f.face) * o,
          f.y + F.up / 2 - 0.5,
          f.z - Math.sin(f.face) * o,
          0.07,
          F.up / 2 + 0.5,
          0.07,
          f.face,
          col.set(f.council ? VIS.route.signs.post : S.stake),
        )
      const posts = new THREE.Mesh(
        solid.build(),
        new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
      )
      posts.position.set(f.x, f.y, f.z)
      const board = this.signs.plate(f.text, F.w, F.h, bg, fg, !f.council, 192)
      board.position.set(f.x, f.y + F.up, f.z)
      board.rotation.set(0, f.face, f.council ? 0 : (n - 0.5) * 2 * S.crooked, 'YXZ')
      this.group.add(posts, board)
    }
  }

  dispose() {
    for (const o of this.group.children) {
      const m = o as THREE.Mesh
      if (m.userData.sign) this.signs.release(m)
      else {
        m.geometry.dispose()
        ;(m.material as THREE.Material).dispose()
      }
    }
  }
}
