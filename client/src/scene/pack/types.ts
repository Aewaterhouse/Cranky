// Types for pack 2.x. The JSON schema in schema/ is the source of truth.
export const PACK_MAJOR = 2

export const PROFILE_COLUMNS = [
  'd',
  'x',
  'y',
  'z',
  'grade',
  'heading',
  'bank',
  'width_left',
  'width_right',
  'flags',
] as const

// ride.bin (2.2): metres left of the forward direction, for each direction's rider
export const RIDE_COLUMNS = ['offset_fwd', 'offset_rev'] as const

// paths.bin (2.4): each direction's rider position and heading, one row per profile row
export const PATHS_COLUMNS = [
  'fwd_x',
  'fwd_y',
  'fwd_z',
  'fwd_heading',
  'rev_x',
  'rev_y',
  'rev_z',
  'rev_heading',
] as const

export type Direction = 'forward' | 'reverse'

export interface Segment {
  id: string
  name: string
  direction: Direction
  start_m: number
  end_m: number
  kind: 'climb' | 'sprint' | 'other'
}

// 2.5: a named finish line at forward `d_m`, raced in `directions` (a reverse rider crosses it at length − d_m)
export interface Finish {
  name: string
  d_m: number
  directions: Direction[]
}

export interface RouteJson {
  schema_version: string
  id: string
  name: string
  description: string
  length_m: number
  loop: boolean
  origin_mga56: [number, number, number] // legacy: the origin projected into MGA zone 56
  crs?: string // 2.3, e.g. 'EPSG:7855' (MGA zone 55)
  origin?: [number, number, number] // 2.3, pack origin in `crs`
  profile: { file: string; spacing_m: number; count: number; columns: string[] }
  segments: Segment[]
  start_finish: Record<Direction, { start_m: number; finish_m: number }>
  climbs_published: unknown[]
  attribution: { source: string; licence: string; url: string; notice?: string }[]
  build: { commit: string; date: string; inputs: Record<string, string> }
  view?: { far_m: number; fog_near_m: number; fog_far_m: number } // 2.1, packs with a vista
  ride?: { file: string; columns: string[] } // 2.2, the riding line
  paths?: { file: string; columns: string[] } // 2.4, each direction's riding path
  finishes?: Finish[] // 2.5, named race finishes; the first is the main one
}

export interface TileEntry {
  lod: number
  tx: number
  tz: number
  bounds: [number, number, number, number]
  d_range: [number, number]
  file: string
  triangles: number
  draw_calls: number
  bytes: number
}

export interface TileIndex {
  lods: { lod: number; size_m: number }[]
  far: { file: string; triangles: number; draw_calls: number; bytes: number }
  tiles: TileEntry[]
}

export interface Anchor {
  d: number
  side: 'left' | 'right'
  offset_m: number
  ground_y: number
  clear_radius_m: number
  kind: 'verge' | 'footpath' | 'yard' | 'sky' | 'water'
}
