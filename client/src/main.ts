import '@fontsource/bungee/latin-400.css'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-800.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-700-italic.css'
import './style.css'
import { maybeWelcome } from './ui/onboarding'
import { applySettings } from './core/settings'
import './ui.css'
import './screens.css'
import './setup.css'
import './builder.css'
import './plans.css'
import './touch.css'
import { logout, me, type Me } from './core/api'
import type { Profile } from './core/curve'
import type { RideSummary } from './core/ride'
import { flushEfforts } from './core/efforts'
import { startPresence, stopPresence } from './core/presence'
import { ROUTE_INDEX } from './core/routeLibrary'
import { rememberedBus } from './core/snapshot'
import { flushRides, onRideSaved } from './core/rideQueue'
import { loadProfile, syncProfile } from './core/profile'
import { runDrill } from './modes/drill/drill'
import { keepAwake as stayAwake } from './ui/wakeLock'
import { lockZoom } from './ui/noZoom'
import { diagOverlay } from './ui/diag'
import { simNote } from './ui/simNote'
import { runFreeRide } from './modes/freeRide/freeRide'
import { groupRide } from './modes/freeRide/group'
import { crew } from './modes/zombieBus/crew'
import { spectate } from './modes/zombieBus/spectate'
import { showLogin } from './ui/login'
import { setPasswordScreen } from './ui/password'
import { showHome } from './ui/shell'
import { currentTrainer, restoreTrainer } from './ui/trainer'
import { openRiderSettings } from './ui/rider'
import { autoStrava, stravaReturn } from './ui/strava'
import { autoIcu } from './ui/intervals'

let profile: Profile
/** A ride (or its lobby) keeps the screen on and stops the page zooming. */
const keepAwake = (on: boolean) => (stayAwake(on), lockZoom(on), simNote(on))

/** Starts a ride: screen on, and Riding now on everyone's home screen. `room` reads a group ride's code. */
const ride = (what: string, room = false) => (
  keepAwake(true),
  startPresence(what, currentTrainer()!, room ? () => rememberedBus(profile.id) : undefined)
)

function home(p: Profile = profile) {
  keepAwake(false)
  stopPresence()
  profile = p
  showHome(profile, {
    drill: (plan) => (ride(plan.name), runDrill(plan, profile, currentTrainer()!, home)),
    freeRide: (r, ghosts) => (
      ride(`Free ride · ${r.name}`),
      runFreeRide(r, profile, currentTrainer()!, home, undefined, ghosts)
    ),
    groupRide: (route, laps, game) => (
      ride(
        `${game && game !== 'ride' ? 'Race' : 'Group ride'} · ${ROUTE_INDEX.find((r) => r.id === route)?.name ?? route}`,
        true,
      ),
      groupRide(null, { route, laps, game }, profile, currentTrainer()!, home)
    ),
    resume: (s) => (ride(s.plan.name), runDrill(s.plan, profile, currentTrainer()!, home, s)),
    create: (game) => (
      ride(game === 'watch' ? 'Watch Party' : 'Zombie Bus', true),
      crew(null, profile, currentTrainer()!, home, game)
    ),
    join: (code) => (ride('Group ride', true), crew(code, profile, currentTrainer()!, home)),
    watch: (code) => (lockZoom(true), spectate(code, () => home())),
    logout: () => {
      logout()
      showLogin(enter)
    },
  })
}

async function enter(u: Me) {
  profile = loadProfile(u)
  const watch = new URLSearchParams(location.search).get('watch')?.trim().toUpperCase()
  if (watch?.length === 4) return (lockZoom(true), spectate(watch, () => home()))
  if (u.mustChange) return setPasswordScreen(u, () => enter({ ...u, mustChange: false }))
  if (stravaReturn()) openRiderSettings()
  onRideSaved<RideSummary>((s, n) => (void autoStrava(profile, s, n), void autoIcu(s, n)))
  home()
  // Anything ridden while the server was out of reach goes up now, and again whenever the network returns.
  const sync = () => (void flushEfforts(u.id), void flushRides(u.id))
  sync()
  addEventListener('online', sync)
  const p = await syncProfile(profile)
  if (p !== profile) home(p)
  restoreTrainer(profile.ftp)
  maybeWelcome(profile, () => home())
}

addEventListener(
  'keydown',
  (e) => e.key === '`' && import('./scene/world').then((m) => m.debugPanel()),
)

applySettings()
diagOverlay()
me().then(enter, () => showLogin(enter))

// A newer build went live while this page was open, so a part loaded later (the 3D world) has gone: load the new
// build rather than carry on without it. Once a minute at most, so a real outage cannot loop.
addEventListener('vite:preloadError', (e) => {
  const last = Number(sessionStorage.getItem('cranky.reloadAt') ?? 0)
  if (Date.now() - last < 60000) return
  sessionStorage.setItem('cranky.reloadAt', String(Date.now()))
  e.preventDefault()
  location.reload()
})
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  navigator.serviceWorker.register('/sw.js').catch(() => {})
