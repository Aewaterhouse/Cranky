import { keyHint } from '../core/keys'
import { loadLines, type ChartLines } from '../core/chartLines'
import { lineButton } from './chartLegend'
import type { Plan } from '../types'
import { h } from './dom'
import { hudMenu } from './hudParts'
import { modeSwitch } from './soloMode'
import type { SoloHandlers, SoloPart } from './soloView'

/** A − value + stepper on glass, for the dock. */
const stepper = (down: () => void, up: () => void, titles: [string, string]) => {
  const val = h('b', { class: 'pct' }, '100%')
  const el = h(
    'div',
    { class: 'glass stepper' },
    h('button', { onclick: down, title: titles[0] }, '−'),
    val,
    h('button', { onclick: up, title: titles[1] }, '+'),
  )
  return { el, val }
}

/**
 * The solo player's controls: the ☰ menu (mode, pause, skip, end, the view toggles, media, chart lines,
 * display size) and the two steppers that stay in the dock (intensity; level or gradient outside ERG).
 */
export function soloMenu(
  plan: Plan,
  on: SoloHandlers,
  ui: { toggle: (p: SoloPart) => void; confirmEnd: () => void; media: () => void },
) {
  const m = hudMenu()
  const modes = modeSwitch({ set: on.mode, nudge: on.nudge })
  const intens = stepper(
    () => on.intensity(-0.01),
    () => on.intensity(0.01),
    ['Intensity down (-)', 'Intensity up (+)'],
  )
  intens.el.prepend(h('span', {}, 'Intensity'))
  const pauseBtn = h('button', { onclick: () => (m.close(), on.pause()) })
  const lines = loadLines()
  const line = (label: string, k: keyof ChartLines) => lineButton(lines, k, label)
  m.el.append(
    h('h2', {}, plan.name),
    modes.root,
    m.grid(
      pauseBtn,
      m.item('Skip interval', keyHint('skip', 1), on.skip),
      m.item('End ride', keyHint('end', 1), ui.confirmEnd, 'danger'),
      m.item('Stats', keyHint('stats', 1), () => ui.toggle('stats')),
      m.item('Intervals', keyHint('intervals', 1), () => ui.toggle('riders')),
      m.item('Clean view', keyHint('clean', 1), () => ui.toggle('clean')),
      m.item('Media', '', ui.media),
      line('Cadence line', 'cadence'),
      line('Heart rate line', 'hr'),
    ),
    m.size(),
  )
  return {
    menu: m,
    modes,
    intens,
    lines,
    paused: (p: boolean) =>
      pauseBtn.replaceChildren(p ? 'Resume' : 'Pause', h('kbd', {}, keyHint('pause', 1))),
  }
}
