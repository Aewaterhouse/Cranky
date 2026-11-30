import type * as THREE from 'three'
import type { Route } from '../../core/route'
import type { Place } from '../../core/soundMix'
import type { PerfMon } from '../perfMon'
import type { PlayerCam } from '../playerCam'
import type { Quality } from '../quality'
import type { CamShot } from './camShots'
import type { Ground } from './heightField'
import type { RoadRiders } from './roadRiders'
import type { RoadState } from './routeWorld'

/** What a ride, the TV view and the podium need of a road world, built at run time or from a baked pack. */
export interface RoadScene {
  state: RoadState
  shot?: CamShot
  onShotEnd?: () => void
  perf?: PerfMon
  readonly quality: Quality
  readonly renderer: THREE.WebGLRenderer
  readonly cam: PlayerCam
  readonly field: Ground
  readonly riders: RoadRiders
  moodName: string
  near(): string | undefined
  place(coastM: number): Place
  party(at?: { x: number; y: number; z: number }): void
  show(o: THREE.Object3D): void
  cycleView(): ReturnType<PlayerCam['cycle']>
  snapshot(): string
  dispose(): void
}

/** The road world for a route: the baked pack's when it has one, else the one built as the rider goes. */
export async function openWorld(
  host: HTMLElement,
  route: Route,
  names: string[] = [],
): Promise<RoadScene> {
  if (route.baked) return (await import('../pack/packWorld')).PackWorld.open(host, route)
  return new (await import('./routeWorld')).RouteWorld(host, route, names)
}
