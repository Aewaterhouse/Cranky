import type { Direction, RouteJson } from './types'
import { PATHS_COLUMNS, PROFILE_COLUMNS, RIDE_COLUMNS } from './types'

const NCOL = PROFILE_COLUMNS.length
const NRIDE = RIDE_COLUMNS.length
const NPATH = PATHS_COLUMNS.length
const TAU = Math.PI * 2

export interface Sample {
  x: number
  y: number
  z: number
  grade: number
  heading: number
  bank: number
  widthLeft: number
  widthRight: number
  flags: number
  // riding line (2.2): metres left of this rider's own direction; 0 is the centreline
  offset: number
}

function lerpAngle(a: number, b: number, t: number): number {
  const delta = ((((b - a) % TAU) + TAU + Math.PI) % TAU) - Math.PI
  return (((a + delta * t) % TAU) + TAU) % TAU
}

// The sampled road line. Distances are in the rider's direction; see docs/contract.md.
export class Profile {
  readonly length: number
  readonly loop: boolean
  readonly count: number
  private readonly rows: Float32Array
  private readonly spacing: number
  private readonly ride: Float32Array | null = null
  private readonly paths: Float32Array | null = null

  // `ride` is ride.bin when route.json lists it (2.2), `paths` paths.bin (2.4). Riders take
  // the paths when there are any, else the riding line, else the centreline.
  constructor(
    route: RouteJson,
    buffer: ArrayBuffer,
    ride: ArrayBuffer | null = null,
    paths: ArrayBuffer | null = null,
  ) {
    const columns = route.profile.columns.join(',')
    if (columns !== PROFILE_COLUMNS.join(',')) throw new Error(`profile columns ${columns}`)
    this.rows = new Float32Array(buffer)
    if (this.rows.length !== route.profile.count * NCOL) throw new Error('profile.bin size')
    this.count = route.profile.count
    this.spacing = route.profile.spacing_m
    this.length = route.length_m
    this.loop = route.loop
    if (ride && route.ride) {
      const rideColumns = route.ride.columns.join(',')
      if (rideColumns !== RIDE_COLUMNS.join(',')) throw new Error(`ride columns ${rideColumns}`)
      this.ride = new Float32Array(ride)
      if (this.ride.length !== this.count * NRIDE) throw new Error('ride.bin size')
    }
    if (paths && route.paths) {
      const pathColumns = route.paths.columns.join(',')
      if (pathColumns !== PATHS_COLUMNS.join(',')) throw new Error(`paths columns ${pathColumns}`)
      this.paths = new Float32Array(paths)
      if (this.paths.length !== this.count * NPATH) throw new Error('paths.bin size')
    }
  }

  /** True when riders follow paths.bin (2.4), which may leave the road's row. */
  get pathed(): boolean {
    return this.paths !== null
  }

  // Clamp, or wrap for loops, a distance in either direction.
  wrap(dist: number): number {
    if (this.loop) return ((dist % this.length) + this.length) % this.length
    return Math.min(Math.max(dist, 0), this.length)
  }

  private col(i: number, c: number): number {
    return this.rows[i * NCOL + c]
  }

  // Row i and the share t of the way to row i + 1 for forward distance d.
  private row(d: number): [number, number] {
    let i = Math.min(Math.floor(d / this.spacing), this.count - 2)
    while (i > 0 && this.col(i, 0) > d) i--
    while (i < this.count - 2 && this.col(i + 1, 0) < d) i++
    const d0 = this.col(i, 0)
    return [i, Math.min(Math.max((d - d0) / (this.col(i + 1, 0) - d0), 0), 1)]
  }

  // Forward distance d to a sample, interpolating between rows. `rideCol` picks the riding
  // line column (0 forward rider, 1 reverse rider); here the offset is left of forward.
  private forward(d: number, rideCol: number): Sample {
    const [i, t] = this.row(d)
    const lerp = (c: number) => this.col(i, c) + (this.col(i + 1, c) - this.col(i, c)) * t
    const r = this.ride
    const offset = r
      ? r[i * NRIDE + rideCol] + (r[(i + 1) * NRIDE + rideCol] - r[i * NRIDE + rideCol]) * t
      : 0
    return {
      x: lerp(1),
      y: lerp(2),
      z: lerp(3),
      grade: lerp(4),
      heading: lerpAngle(this.col(i, 5), this.col(i + 1, 5), t),
      bank: lerp(6),
      widthLeft: lerp(7),
      widthRight: lerp(8),
      flags: this.col(t < 0.5 ? i : i + 1, 9),
      offset,
    }
  }

  // Sample at distance `dist` ridden in `dir`. Reverse maps to d = length − r.
  sample(dist: number, dir: Direction): Sample {
    const r = this.wrap(dist)
    if (dir === 'forward') return this.forward(r, 0)
    const s = this.forward(this.length - r, 1)
    return {
      ...s,
      grade: -s.grade,
      heading: (s.heading + Math.PI) % TAU,
      bank: -s.bank,
      widthLeft: s.widthRight,
      widthRight: s.widthLeft,
      offset: -s.offset,
    }
  }

  // Where a rider rides at `dist` in `dir`: on that direction's riding path (2.4), which
  // may leave the centreline (round the far side of a roundabout's island), else the
  // sample moved sideways onto the riding line. Grade and widths stay the profile's.
  rideSample(dist: number, dir: Direction): Sample {
    const s = this.sample(dist, dir)
    const p = this.paths
    if (p) {
      const r = this.wrap(dist)
      const [i, t] = this.row(dir === 'forward' ? r : this.length - r)
      const c0 = dir === 'forward' ? 0 : 4
      const lerp = (c: number) => p[i * NPATH + c] + (p[(i + 1) * NPATH + c] - p[i * NPATH + c]) * t
      const h = lerpAngle(p[i * NPATH + c0 + 3], p[(i + 1) * NPATH + c0 + 3], t)
      return { ...s, x: lerp(c0), y: lerp(c0 + 1), z: lerp(c0 + 2), heading: h }
    }
    // heading 0 = north (−z), clockwise, so the rider's left is (−cos h, −sin h) in x, z
    return {
      ...s,
      x: s.x - Math.cos(s.heading) * s.offset,
      z: s.z - Math.sin(s.heading) * s.offset,
    }
  }

  // The same road from the other end: its forward is this one's reverse (the world of a reversed ride).
  flipped(): Profile {
    const f = Object.create(this) as Profile
    const other = (dir: Direction): Direction => (dir === 'forward' ? 'reverse' : 'forward')
    f.sample = (dist, dir) => this.sample(dist, other(dir))
    f.rideSample = (dist, dir) => this.rideSample(dist, other(dir))
    return f
  }

  // Centreline points for overlays, every `step` rows.
  points(step = 1): number[] {
    const out: number[] = []
    for (let i = 0; i < this.count; i += step)
      out.push(this.col(i, 1), this.col(i, 2), this.col(i, 3))
    return out
  }
}
