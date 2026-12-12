import { api } from '../core/api'
import type { Profile } from '../core/curve'
import { saveProfile } from '../core/profile'
import { h } from './dom'
import { modal } from './toast'
import { btBrowser, currentTrainer, openTrainer, useSim } from './trainer'

const SEEN = (id: string) => `cranky.welcomed.${id}`

/** First-run welcome: FTP, then pairing a trainer. Shown once per rider per device. */
export function maybeWelcome(p: Profile, refresh: () => void) {
  if (localStorage.getItem(SEEN(p.id)) || p.stats.rides > 0 || p.rodeTest) return
  localStorage.setItem(SEEN(p.id), '1')
  // Someone with only test rides (on another device, or from before `rodeTest`) has ridden: no welcome.
  api<unknown[]>('/api/rides').then(
    (rows) => {
      if (!rows.length) return welcome(p, refresh)
      p.rodeTest = true
      saveProfile(p)
      refresh()
    },
    () => welcome(p, refresh),
  )
}

function welcome(p: Profile, refresh: () => void) {
  const ftp = h('input', { type: 'number', value: p.ftp, min: 50, max: 600 })
  const body = h('div', { class: 'welcome' })
  const steps: (() => Node[])[] = [
    () => [
      h('p', {}, `G'day ${p.name}.`),
      h('p', { class: 'dim' }, 'Not sure of your FTP? 200 W is a fair guess.'),
      h('label', { class: 'field' }, h('span', {}, 'Your FTP (watts)'), ftp),
    ],
    () => [
      h('p', {}, `Close Zwift, MyWhoosh and the Wahoo app first. Use ${btBrowser()}.`),
      h(
        'button',
        { class: 'ghost', onclick: () => (useSim(Number(ftp.value) || p.ftp), close(), refresh()) },
        'No trainer handy? Use the simulator',
      ),
    ],
  ]
  let i = 0
  const next = h('button', { class: 'primary' }, 'Next')
  const back = h('button', { class: 'ghost', onclick: () => (i--, render()) }, 'Back')
  const dots = h('div', { class: 'welcome-dots' })
  const render = () => {
    body.replaceChildren(...steps[i]())
    dots.replaceChildren(...steps.map((_, n) => h('i', { class: n === i ? 'on' : '' })))
    back.hidden = i === 0
    next.textContent =
      i === steps.length - 1 ? (currentTrainer() ? 'Done' : 'Connect trainer') : 'Next'
  }
  const close = modal(
    'Welcome to Cranky',
    body,
    h('div', { class: 'welcome-foot' }, dots, back, next),
  )
  next.addEventListener('click', () => {
    if (i === 0) {
      p.ftp = Math.max(50, Math.min(600, +ftp.value || 200))
      saveProfile(p)
      refresh()
    }
    if (i < steps.length - 1) return (i++, render())
    close()
    if (!currentTrainer()) openTrainer()
  })
  render()
}
