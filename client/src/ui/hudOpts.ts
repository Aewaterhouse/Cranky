import type { RideRecorder } from '../core/ride'
import type { Game, Tick } from '../net/protocol'
import type { Plan, Tier } from '../types'

export interface HudOpts {
  plan?: Plan
  tier?: Tier
  rec?: RideRecorder
  meId?: string
  weightKg?: number
  /** What the End button says: the host ends the ride for everyone, anyone else leaves the bus. */
  quitLabel?: () => string
  /** A rider's input to a crew game: an answer to its question, an emoji, a card. */
  onAct?: (k: string, v: string) => void
  /** ERG switch: `erg` is the state to show; `slope(d)` steps the gradient when ERG is off and returns it. */
  /** ERG on or off; off, the rider shifts virtual gears (`tile` and `slider` are the gear tile and strength). */
  erg?: {
    on: () => boolean
    toggle: () => void
    shift: (d: number) => number
    strength: (d: number) => void
    tile: HTMLElement
    slider: HTMLElement
  }
  /** A crew game other than the bus: its id, its panel in place of the bus's and its reactions. */
  game?: Game
  panel?: GamePanel
  emojis?: string[]
}
/** A crew game's own HUD panel, fed the whole tick (its state is `tick.game`). */
export interface GamePanel {
  root: HTMLElement
  update(m: Tick): void
}
