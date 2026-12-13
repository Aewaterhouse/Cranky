import type { RoadPath } from '../route/roadPath'
import type { Pack } from './load'
import { VIS } from '../params'

/** Riding-line samples for the scene's road path, metres apart. */
const LINE_M = 2
/** Cells of the nearest-road height lookup, metres. */
const CELL_M = 25

export /** The forward riding line, evenly spaced over the app's lap (which matches the pack's length). */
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

/**
 * How far (m) a rider may sit right of the forward riding path at `d` and stay on the road: [least, most]. A
 * racing line can run near a kerb, so the bunch's spread is kept inside the widths. Where the path leaves its row
 * (round an island) there is no limit.
 */
export function roadRoom(pack: Pack) {
  const p = pack.profile
  const edge = VIS.route.pack.edgeM
  return (d: number): [number, number] => {
    const c = p.sample(d, 'forward')
    const r = p.rideSample(d, 'forward')
    const right = (r.x - c.x) * Math.cos(c.heading) + (r.z - c.z) * Math.sin(c.heading)
    if (right > c.widthRight || -right > c.widthLeft) return [-Infinity, Infinity]
    return [Math.min(0, edge - c.widthLeft - right), Math.max(0, c.widthRight - edge - right)]
  }
}

/** Height of the nearest point of the road line, for where no tile is loaded yet. */
export function roadHeights(path: RoadPath) {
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
