import type { CamView } from '../scene/camVis'
import { CFG } from '../config'
import { setZonePalette } from '../ui/planGraph'
import { setGradePalette } from './hud'
import type { Units } from './units'

export interface Settings {
  /** Master volume 0..1 for effects and the mood drone. */
  volume: number
  /** Graphics quality for the 3D scene. Low power is not a choice: only Auto drops to it. */
  gfx: 'auto' | 'potato' | 'low' | 'medium' | 'high'
  /** In-ride HUD size multiplier; 0 means automatic (bigger on big screens). */
  hudScale: number
  /** Colour-blind-friendly zone and gradient colours. */
  colourBlind: boolean
  /** Zombie Bus: false rides without ERG (a gradient you set yourself); targets are then only scored. */
  busErg: boolean
  /** Dry remarks during free rides. */
  quips: boolean
  /** Free ride as the 3D road world, or the flat charts-and-map layout. */
  freeRideView: '3d' | '2d'
  /** Chainring teeth on the bike on the trainer (with a 14T Zwift Cog), for virtual gears. */
  chainring: number
  /** Free ride: the sky follows the clock (with showers and mountain mist), or it is always sunny or golden hour. */
  sky: 'clock' | 'sunny' | 'golden'
  /** Free ride: wind along the road (off unless asked for). */
  wind: 'off' | 'breeze' | 'blowy'
  /** Free ride: a steady camera with no shake, lean, tuck or widening view. */
  calmCamera: boolean
  /** Speed, distance, climb and weight as shown; everything is stored in metric. */
  units: Units
  /** Free ride: how far back the camera sits. */
  camDist: 'near' | 'standard' | 'far'
  /** Less motion: no camera shake, flourishes, flyover or confetti. Auto follows the device's own setting. */
  reducedMotion: 'auto' | 'on' | 'off'
  /** Sound mix, 0..1 each (0 is off), under the master volume: the free-ride bike, the place and the announcer. */
  mixRide: number
  mixAmbience: number
  mixVoice: number
  /** Multiplies how much each virtual gear changes the trainer gradient (0.5 to 3). */
  shiftStrength: number
  /** The 3D camera view: the game's chase camera, or High, Rear or Side. */
  camView: CamView
  /** Short letterboxed shots of air strikes and supply drops on the bus. */
  cinematics: boolean
  /** Crew cards opened to show every number (rider ids), kept on this device. */
  cardsOpen: string[]
  /** Which migrations the saved settings have had (see `migrate`). */
  version: number
}

const KEY = 'cranky.settings'
const DEFAULTS: Settings = {
  volume: 1,
  gfx: 'auto',
  hudScale: 0,
  colourBlind: false,
  busErg: true,
  quips: true,
  freeRideView: '3d',
  chainring: CFG.gears.chainring,
  sky: 'clock',
  wind: 'off',
  calmCamera: false,
  units: 'metric',
  camDist: 'standard',
  reducedMotion: 'auto',
  mixRide: 1,
  mixAmbience: 1,
  mixVoice: 1,
  shiftStrength: CFG.gears.strength.start,
  camView: 'chase',
  cinematics: true,
  cardsOpen: [],
  version: 2,
}

export const settings: Settings = { ...DEFAULTS, ...migrate(read()) }

function read(): Partial<Settings> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    return {}
  }
}

/**
 * Old saved settings brought up to date. Low power left the Graphics picker: a rider who had pinned it gets Potato,
 * the lowest level they can pick. Shift strength went back to a 100% default: every save used to write the whole
 * settings, so settings saved before `version` 2 holding exactly the old 150% default are taken as never changed
 * and get the new default; any other value is the rider's own and stays. The Announcer and Free ride sounds switches
 * became the Voice, Ride sounds and Ambience sliders at 0.
 */
export function migrate(saved: Partial<Settings>): Partial<Settings> {
  const { announcer, rideSounds, ...s } = saved as Partial<Settings> & Record<string, unknown>
  if (announcer === false) s.mixVoice = 0
  if (rideSounds === false) s.mixRide = s.mixAmbience = 0
  if ((s.gfx as string) === 'lowpower') s.gfx = 'potato'
  if (!s.version && Math.abs((s.shiftStrength ?? 0) - 1.5) < 1e-6) delete s.shiftStrength
  return s
}

/** Whether to hold the motion back, from the setting and what the device asks for. */
export const wantsLessMotion = (setting: Settings['reducedMotion'], devicePrefers: boolean) =>
  setting === 'on' || (setting === 'auto' && devicePrefers)

/** Less motion right now on this device. */
export const lessMotion = () =>
  wantsLessMotion(
    settings.reducedMotion,
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  )

/** Pushes the settings into the page: CSS variable, zone palette and the scene's quality key. */
export function applySettings() {
  const root = document.documentElement.style
  if (settings.hudScale) root.setProperty('--hud-scale', String(settings.hudScale))
  else root.removeProperty('--hud-scale')
  setZonePalette(settings.colourBlind)
  setGradePalette(settings.colourBlind)
  document.documentElement.classList.toggle('cb', settings.colourBlind)
  document.documentElement.classList.toggle('reduced-motion', lessMotion())
  localStorage.setItem('cranky.gfx', settings.gfx)
}

export function saveSettings(patch: Partial<Settings>) {
  Object.assign(settings, patch)
  localStorage.setItem(KEY, JSON.stringify(settings))
  applySettings()
}
