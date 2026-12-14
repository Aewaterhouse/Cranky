import { CFG } from '../../config'
import { riders } from '../../core/api'
import { flyStretch } from '../../core/flyover'
import { lapEnd, type Route } from '../../core/route'
import { lessMotion, settings } from '../../core/settings'
import { VIEW_NAMES } from '../../scene/camVis'
import { VIS } from '../../scene/params'
import type { RoadRider } from '../../scene/route/routeWorld'
import type { RoadScene } from '../../scene/route/roadScene'
import { SFX } from '../../ui/audio'
import { camButton } from '../../ui/camButton'
import { photoMode } from '../../ui/photoMode'
import '../../perf.css'
import { perfOverlay } from '../../ui/perfOverlay'
import { rideIntro } from '../../ui/rideIntro'
import { momentFlash } from '../../ui/rideMoment'
import { rideSound } from '../../ui/rideSound'
import { cheering } from './feel'
import type { MomentCard } from './moments'
import type { podiumOf } from './roadLink'
import { Quipper, speak, type QuipState } from './quips'

const F = CFG.freeRide
const M = CFG.moments
/** The race photos offered on the results screen, in race order. */
const SHOTS = ['bunch', 'finale', 'podium'] as const
type Shot = (typeof SHOTS)[number]

/** The crew's names for the road chalk, or none if the server is slow or away. */
const crewNames = () =>
  Promise.race([
    riders().then((list) => list.map((r) => r.name)),
    new Promise<string[]>((ok) => setTimeout(() => ok([]), CFG.intro.crewWaitMs)),
  ]).catch(() => [] as string[])

/**
 * The look-and-listen side of a ride: the 3D world (when the setting and WebGL allow), the ride sounds and the
 * commentator. Nothing here moves the rider or talks to the trainer; the ride loop feeds it every tick.
 */
export function rideWorld(
  route: Route,
  view: { root: HTMLElement; stage: HTMLElement; flat(): void; toast(text: string): void },
  me: RoadRider,
  withIntro = true,
) {
  let world: RoadScene | undefined
  let gone = false
  // Less motion: a steady camera, no flyover, no turn round the rider, no confetti.
  const still = lessMotion()
  let orbit: ((secs: number, onFront: () => void) => void) | undefined
  const stills: Partial<Record<MomentCard['kind'] | 'photo' | Shot, string>> = {}
  const sound = rideSound()
  const quipper = new Quipper()
  const top = route.points.reduce((a, p) => (p.ele > a.ele ? p : a))
  const climbs = top.ele - route.points[0].ele >= F.quips.summitGainM
  const base = route.lapOf ?? route
  // The card is up while the world loads, then captions the flyover; any key or tap ends both.
  let intro = withIntro ? rideIntro(base, () => endIntro()) : undefined
  const endIntro = () => {
    if (world) world.shot = undefined
    intro?.done()
    intro = undefined
    view.root.classList.remove('intro-on')
  }
  if (intro) view.root.append(intro.el)
  view.root.classList.toggle('intro-on', !!intro)
  const cardOnly = () => setTimeout(endIntro, CFG.intro.cardS * 1000)
  if (settings.freeRideView === '3d')
    Promise.all([
      import('../../scene/route/roadScene'),
      import('../../scene/route/camShots'),
      import('../../scene/route/worldDev'),
      crewNames(),
    ])
      .then(async ([m, sp, dev, crew]) => {
        if (gone) return
        VIS.route.feel.cam.calm = settings.calmCamera || still ? 1 : 0
        VIS.route.camDist = CFG.camDist[settings.camDist]
        VIS.route.mood.pick = { clock: 'auto', sunny: 'route', golden: 'routeGolden' }[settings.sky]
        const made = await m.openWorld(view.stage, base, [
          me.name,
          ...crew.filter((n) => n !== me.name),
        ])
        if (gone) return made.dispose()
        world = made
        world.state = { me: me.id, riders: [me] }
        const w = world
        view.root.querySelector('.dock-l')?.append(camButton(cycleView))
        if (new URLSearchParams(location.search).get('perf') === '1')
          view.root.append(perfOverlay(dev.watchPerf(w)).el)
        orbit = (secs, onFront) => (w.shot = new sp.OrbitShot(secs, onFront))
        if (!intro) return
        if (still) return void cardOnly()
        const st = flyStretch(base, sp.hairpinsOf(world))
        world.shot = new sp.FlyShot(st.from, st.to, CFG.intro.secs, () => intro?.fly(st.what))
        world.onShotEnd = endIntro
      })
      .catch((e) => {
        // Say why the ride is flat instead of leaving the rider to guess.
        console.error('3D world failed to load', e)
        view.toast('The 3D view could not load. Refresh to try again.')
        view.flat()
        cardOnly()
      })
  else cardOnly()

  /** Keeps the 3D view as it is now; without one (or if it can't be read) there is simply no photo. */
  function snap(kind: keyof typeof stills) {
    try {
      if (world && !intro) stills[kind] = world.snapshot()
    } catch {
      /* no still: the postcard draws without one */
    }
  }

  function cycleView() {
    if (world) view.toast(`Camera: ${VIEW_NAMES[world.cycleView()]}`)
  }
  return {
    /** The pre-ride card or flyover is still up. */
    get intro() {
      return !!intro
    },
    skipIntro: () => intro && endIntro(),
    /** The next camera view (C or the camera button), with its name in a toast. */
    cycleView,
    /** Where the main climb tops out, when the route has one worth a moment. */
    topD: climbs ? top.d : undefined,
    /** The still for the postcard: a photo-mode frame, else the lookout if there was one, else the finish. */
    get still() {
      return stills.photo ?? stills.summit ?? stills.finish
    },
    /** Photo mode over the paused ride; `leave` carries on riding. */
    photo(leave: () => void) {
      const w = world
      if (!w) return
      photoMode({
        root: view.root,
        orbit: w.cam.orbit,
        postcard: () => {
          stills.photo = w.snapshot()
          view.toast("Saved as this ride's postcard")
        },
        leave,
      })
    },
    /** The race photos taken so far (the 3D view only, no HUD), for the results screen. */
    get photos() {
      return SHOTS.flatMap((k) => stills[k] ?? [])
    },
    /** In a race: the bunch half way, then the run to the line, each taken once as the rider sees it. */
    racePhotos(dist: number, total: number) {
      if (!stills.bunch && dist >= total * M.bunchAt) snap('bunch')
      else if (!stills.finale && total - dist <= M.finaleM) snap('finale')
    },
    /** A summit or the finish: confetti, a turn of the camera, the announcer and the numbers so far. */
    celebrate(card: MomentCard) {
      view.root.append(momentFlash(card))
      speak(card.line)
      ;(card.kind === 'finish' ? SFX.MEGA : SFX.GREAT)()
      if (!world || intro) return
      if (!still) world.party()
      if (settings.calmCamera || still || !orbit) snap(card.kind)
      else orbit(M.orbitS, () => snap(card.kind))
    },
    /** The end of a race: the podium at the finish for a while (a key or a tap skips it), then on. */
    async podium(p: ReturnType<typeof podiumOf>) {
      const w = world
      if (!w || still || !p.top.length) return
      view.root.classList.add('intro-on')
      SFX.MEGA()
      const { startPodium } = await import('../../scene/route/podium')
      await new Promise<void>((done) => {
        const skip = () => shot.skip()
        const photo = setTimeout(() => snap('podium'), M.podiumS * 1000)
        const shot = startPodium(w, lapEnd(route), p.top, p.award, p.title, p.rest, () => {
          clearTimeout(photo)
          removeEventListener('keydown', skip)
          view.root.removeEventListener('pointerdown', skip)
          done()
        })
        addEventListener('keydown', skip)
        view.root.addEventListener('pointerdown', skip)
      })
    },
    /** The sky over the ride, for the wind. */
    get mood() {
      return world?.moodName
    },
    clunk: () => sound?.clunk(),
    /** Whether my rider should be celebrating here (the summit, the finish). */
    cheer: (dist: number) => cheering(dist, route.distance, climbs ? top.d : undefined),
    /**
     * Riders to draw; on a lap ride the world draws one lap, so they wrap round at the lap length. `ring` marks
     * mine on the road and `noTags` hides the name tags (`RoadState`).
     */
    draw(riders: RoadRider[], look: { ring?: boolean; noTags?: boolean } = {}) {
      const lapM = route.lapOf?.distance
      if (!world) return
      world.state.riders = riders.map((r) => (lapM ? { ...r, d: r.d % lapM } : r))
      Object.assign(world.state, look)
    },
    sound(s: { speed: number; coasting: boolean; paused: boolean; headwind: number; ele: number }) {
      sound?.update({
        ...s,
        place: world?.place(CFG.sound.ride.coastM) ?? { cover: 'b', y: s.ele, coast: false },
        mood: world?.moodName ?? 'route',
      })
    },
    /** A remark when one is due: on the HUD's toast, and spoken when the announcer is on. */
    quip(s: Omit<QuipState, 'summit' | 'near' | 'total'>) {
      if (!settings.quips) return
      const text = quipper.next({
        ...s,
        total: route.distance,
        summit: climbs && s.dist >= top.d,
        near: world?.near(),
      })
      if (!text) return
      view.toast(text)
      speak(text)
    },
    dispose() {
      gone = true
      endIntro()
      world?.dispose()
      sound?.stop()
    },
  }
}
