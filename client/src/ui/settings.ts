import { gradeColour } from '../core/hud'
import { saveSettings, settings, type Settings } from '../core/settings'
import { SFX } from './audio'
import { controlsPanel } from './controls'
import { h, seg } from './dom'
import { strengthSlider } from './gearTile'
import { hudSizeSeg } from './hudSize'
import { api, type Me } from '../core/api'
import { changeMyPassword, changeUsername } from './password'
import { ZONE_COLOURS } from './planGraph'

/** App settings: per-device preferences (sound, display, free ride, gears, keys) and the rider's account. */
export function settingsTab(id: string) {
  const row = (title: string, control: Node, note?: string | Node) =>
    h(
      'div',
      { class: 'set-row' },
      h('div', {}, h('b', {}, title), note ? h('p', { class: 'dim' }, note) : ''),
      control,
    )
  /** A 0..1 slider; 0 is off. */
  const slider = (
    label: string,
    key: 'volume' | 'mixRide' | 'mixAmbience' | 'mixVoice',
    then?: () => void,
  ) => {
    const i = h('input', { type: 'range', min: 0, max: 1, step: 0.05, value: settings[key] })
    i.setAttribute('aria-label', label)
    i.addEventListener('change', () => (saveSettings({ [key]: +i.value }), then?.()))
    return i
  }
  const ring = h('input', { type: 'number', min: 20, max: 60, step: 1, value: settings.chainring })
  ring.addEventListener('change', () => {
    const v = Math.round(+ring.value)
    if (v >= 20 && v <= 60) saveSettings({ chainring: v })
    else ring.value = String(settings.chainring)
  })
  const onOff = (on: boolean, set: (on: boolean) => void) =>
    seg(
      [
        ['on', 'On'],
        ['off', 'Off'],
      ],
      on ? 'on' : 'off',
      (v) => set(v === 'on'),
    )
  const swatches = h('div', { class: 'set-zones' })
  // Zones, then the gradient bands with their numerals: colour is never the only signal.
  const paint = () =>
    swatches.replaceChildren(
      ...ZONE_COLOURS.map((c, i) => h('i', { style: `background:${c}`, title: `Zone ${i + 1}` })),
      h('span', { class: 'set-gap' }),
      ...[-5, 0, 3, 6, 9, 13, 16].map((g) =>
        h('i', { class: 'grade', style: `background:${gradeColour(g)}` }, `${g}%`),
      ),
    )
  paint()
  const card = (title: string, ...rows: Node[]) =>
    h('section', { class: 'card' }, h('h2', {}, title), ...rows)
  return h(
    'div',
    { class: 'settings' },
    h('h1', {}, 'App settings'),
    card(
      'Sound',
      row(
        'Volume',
        slider('Volume', 'volume', () => SFX.GREAT()),
      ),
      row('Ride sounds', slider('Ride sounds', 'mixRide'), 'Free ride.'),
      row('Ambience', slider('Ambience', 'mixAmbience')),
      row('Voice', slider('Voice', 'mixVoice'), 'The announcer.'),
    ),
    card(
      'Display',
      row(
        'Units',
        seg<Settings['units']>(
          [
            ['metric', 'km · m · kg'],
            ['imperial', 'mi · ft · lb'],
          ],
          settings.units,
          (units) => saveSettings({ units }),
        ),
      ),
      row(
        'Graphics',
        seg<Settings['gfx']>(
          [
            ['auto', 'Auto'],
            ['potato', 'Potato'],
            ['low', 'Low'],
            ['medium', 'Medium'],
            ['high', 'High'],
          ],
          settings.gfx,
          (gfx) => saveSettings({ gfx }),
          'gfx',
        ),
      ),
      row('In-ride display size', hudSizeSeg()),
      row(
        'Reduced motion',
        seg<Settings['reducedMotion']>(
          [
            ['auto', 'Auto'],
            ['on', 'On'],
            ['off', 'Off'],
          ],
          settings.reducedMotion,
          (reducedMotion) => saveSettings({ reducedMotion }),
        ),
      ),
      row(
        'Cinematics',
        onOff(settings.cinematics, (cinematics) => saveSettings({ cinematics })),
      ),
      row(
        'Zone and gradient colours',
        h(
          'div',
          { class: 'set-cb' },
          seg(
            [
              ['off', 'Standard'],
              ['on', 'Colour-blind'],
            ],
            settings.colourBlind ? 'on' : 'off',
            (v) => (saveSettings({ colourBlind: v === 'on' }), paint()),
          ),
          swatches,
        ),
      ),
    ),
    card(
      'Free ride',
      row(
        'View',
        seg<Settings['freeRideView']>(
          [
            ['3d', '3D world'],
            ['2d', 'Charts'],
          ],
          settings.freeRideView,
          (freeRideView) => saveSettings({ freeRideView }),
        ),
      ),
      row(
        'Camera',
        h(
          'div',
          { class: 'set-cb' },
          seg<Settings['camDist']>(
            [
              ['near', 'Near'],
              ['standard', 'Standard'],
              ['far', 'Far'],
            ],
            settings.camDist,
            (camDist) => saveSettings({ camDist }),
          ),
          h(
            'label',
            { class: 'set-check' },
            h('input', {
              type: 'checkbox',
              checked: settings.calmCamera,
              onchange: (e: Event) =>
                saveSettings({ calmCamera: (e.target as HTMLInputElement).checked }),
            }),
            'Calm camera',
          ),
        ),
      ),
      row(
        'Sky',
        seg<Settings['sky']>(
          [
            ['clock', 'By the clock'],
            ['sunny', 'Always sunny'],
            ['golden', 'Golden hour'],
          ],
          settings.sky,
          (sky) => saveSettings({ sky }),
        ),
      ),
      row(
        'Wind',
        seg<Settings['wind']>(
          [
            ['off', 'Off'],
            ['breeze', 'Breeze'],
            ['blowy', 'Blowy'],
          ],
          settings.wind,
          (wind) => saveSettings({ wind }),
        ),
      ),
      row(
        'Remarks',
        onOff(settings.quips, (quips) => saveSettings({ quips })),
      ),
    ),
    card(
      'Gears',
      row('Chainring (teeth)', ring, 'With a 14T Zwift Cog.'),
      row('Shift strength', strengthSlider(false)),
    ),
    h('section', { class: 'card' }, h('h2', {}, 'Controls'), controlsPanel()),
    h(
      'section',
      { class: 'card' },
      h('h2', {}, 'Account'),
      usernameRow(id, row),
      row(
        'Password',
        h('button', { class: 'ghost', onclick: () => changeMyPassword(id) }, 'Change password'),
      ),
    ),
  )
}

/** Settings row for the rider's username: shows it, and changes it. */
function usernameRow(
  id: string,
  row: (title: string, control: Node, note?: string | Node) => HTMLElement,
) {
  let name = ''
  const note = h('span', {})
  const show = (n: string) => ((name = n), (note.textContent = n))
  api<Me>('/api/me').then(
    (m) => m.username && show(m.username),
    () => {},
  )
  const change = () => changeUsername(id, name, show)
  return row('Username', h('button', { class: 'ghost', onclick: change }, 'Change username'), note)
}
