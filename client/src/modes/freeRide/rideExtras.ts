import { CFG } from '../../config'
import { holdEfforts, rideBests, saveEfforts } from '../../core/efforts'
import { ghostD, type GhostSpec } from '../../core/ghost'
import { totalMass } from '../../core/physics'
import type { RideRecorder } from '../../core/ride'
import type { Route } from '../../core/route'
import { baseRoute } from '../../core/segments'
import { rideMarks, SegWarnings } from '../../core/segWarn'
import { VIS } from '../../scene/params'
import type { RoadRider } from '../../scene/route/roadRiders'
import { SFX } from '../../ui/audio'
import { makeGhosts, stepGhosts } from './ghosts'
import { speak } from './quips'
import { segmentRun } from './segmentRun'

/**
 * The reasons-to-come-back side of a ride, wired to the toasts, the sound and storage: segments are timed and
 * saved as they are finished (so a crash keeps them), the route and results go on the ride's record, and
 * `ghosts` (best efforts picked on the setup screen) ride again. Ghosts are only ever drawn and listed, as are
 * the `mates` made up by the `?ghosts=N` dev aid.
 */
export function rideExtras(
  route: Route,
  rider: { id: string; kg: number; ftp: number },
  rec: RideRecorder,
  view: { toast(text: string, secs?: number): void },
  o: { me: RoadRider; group: boolean; ghosts?: GhostSpec[]; mates?: number },
) {
  const ghosts = o.ghosts ?? []
  const mates = makeGhosts(o.me, rider.ftp, o.mates ?? 0)
  const base = baseRoute(route)
  // Efforts wait on this device until the rider keeps the ride on the results screen.
  if (!rec.sim) holdEfforts(rec.startedAt)
  let quiet = false
  const segs = segmentRun(
    route,
    rider,
    rideBests(rider.id, base.id),
    (text, level) => {
      if (quiet) return
      view.toast(text, level ? CFG.hud.toastBigS : undefined)
      if (level) (level > 1 ? SFX.MEGA : SFX.GREAT)()
      if (level) speak(text)
    },
    // A test ride (simulator) times segments for the toasts but keeps no efforts.
    (e) => rec.sim || void saveEfforts(rider.id, [{ ...e, rideDate: rec.startedAt }]),
  )
  const warnings = new SegWarnings(rideMarks(route))
  let was = { dist: 0, el: 0 }
  const G = VIS.route.ghost
  const riders = ghosts.map((g, i): RoadRider => ({
    id: g.id,
    name: g.name,
    d: 0,
    offset: VIS.route.lane + G.lanes[i % G.lanes.length],
    speed: 0,
    cadence: 0,
    ghost: true,
  }))
  return {
    /** Segment results so far. */
    results: segs.results,
    /**
     * Every tick: the segment panel's state, the whole-route splits, the heads-up for the next sprint or KOM
     * (`speed` in m/s, for its countdown) and the riders that are not really there (ghosts and dev mates). `fast` is the dev speed-up, so the scene carries a ghost on at the right pace.
     * `race`: segments are still timed and saved but never announced (no panel, heads-up, toast or voice).
     */
    tick(
      dist: number,
      el: number,
      power: number,
      { paused = false, fast = 1, dt = 0, speed = 0, race = false } = {},
    ) {
      quiet = race
      // In a group ride a jump up the road is a late join or a rejoin, not riding.
      const jumped = o.group && dist - was.dist > CFG.segments.jumpM
      const out = segs.tick(dist, el, power, Math.max(0, el - was.el), jumped)
      riders.forEach((r, i) => {
        const d = ghostD(ghosts[i], base.distance, route.distance, el)
        r.speed = el > was.el ? ((d - r.d) / (el - was.el)) * fast : 0
        r.cadence = r.speed > 0 ? CFG.segments.ghostCadence : 0
        r.d = d
      })
      was = { dist, el }
      stepGhosts(mates, route, totalMass(rider.kg), paused, fast, dt)
      const warn = warnings.step(dist, paused ? 0 : speed)
      return {
        whole: out.whole,
        ...(race ? {} : { seg: out.seg, board: out.board, warn }),
        riders: [...mates.map((g) => ({ ...g.rider, wkg: g.watts / rider.kg })), ...riders],
      }
    },
    /** At the end: what was ridden goes on the record for the results, history and exports. */
    finish(dist: number) {
      rec.segments = segs.results
      rec.route = {
        id: base.id,
        name: base.name,
        laps: route.lapOf ? route.laps : undefined,
        ...(route.rev ? { rev: true } : {}),
        done: dist >= route.distance,
      }
    },
  }
}
