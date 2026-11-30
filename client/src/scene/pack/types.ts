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

export type Direction = 'forward' | 'reverse'

export interface Segment {
  id: string
  name: string
  direction: Direction
  start_m: number
  end_m: number
  kind: 'climb' | 'sprint' | 'other'
}

export interface RouteJson {
  schema_version: string
  id: string
  name: string
  description: string
  length_m: number
  loop: boolean
  origin_mga56: [number, number, number]
  profile: { file: string; spacing_m: number; count: number; columns: string[] }
  segments: Segment[]
  start_finish: Record<Direction, { start_m: number; finish_m: number }>
  climbs_published: unknown[]
  attribution: { source: string; licence: string; url: string; notice?: string }[]
  build: { commit: string; date: string; inputs: Record<string, string> }
  view?: { far_m: number; fog_near_m: number; fog_far_m: number } // 2.1, packs with a vista
  ride?: { file: string; columns: string[] } // 2.2, the riding line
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
