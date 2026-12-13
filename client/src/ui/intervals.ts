import { CFG } from '../config'
import { api } from '../core/api'
import { autoPosts } from '../core/keepRide'
import type { RideSummary } from '../core/ride'
import { h } from './dom'
import { fitBytes } from './rideExport'
import { base64, type StravaJob } from './strava'
import { toast } from './toast'

export interface IcuStatus {
  connected: boolean
  athlete: string | null
  name: string | null
  auto: boolean
}

let known: IcuStatus | null = null
/** The rider's intervals.icu connection (never the key), fetched fresh each time. */
export const icuStatus = () => api<IcuStatus>('/api/intervals').then((s) => (known = s))
/** The last answer, if any (the end-ride confirm, which can't wait for the network). */
export const icuKnown = () => known

const SITE = 'https://intervals.icu'
const put = (path: string, body?: object) =>
  api<IcuStatus>(`/api/intervals/${path}`, {
    method: path === 'auto' ? 'PUT' : 'POST',
    body: body && JSON.stringify(body),
  })

/**
 * Rider → Settings: paste a personal API key once, then every finished ride goes up by itself. `pull` takes the
 * FTP and weight intervals.icu has, for "Use my intervals.icu FTP and weight".
 */
export function icuPanel(pull: (ftp: number | null, kg: number | null) => void) {
  const box = h('div', {}, h('p', { class: 'dim' }, 'Loading…'))
  const draw = (s: IcuStatus) => {
    if (!s.connected) {
      const key = h('input', { type: 'password', placeholder: 'API key', autocomplete: 'off' })
      const go = () =>
        put('connect', { key: key.value }).then(
          (st) => (draw(st), toast('intervals.icu connected', 'good')),
          (e: Error) => toast(e.message, 'bad'),
        )
      key.addEventListener('keydown', (e) => e.key === 'Enter' && go())
      return box.replaceChildren(
        h('p', {}, 'Uploads your rides. Can set your FTP and weight.'),
        h('div', { class: 'row' }, key, h('button', { onclick: go }, 'Connect')),
        h(
          'p',
          { class: 'dim' },
          h('a', { href: `${SITE}/settings`, target: '_blank', rel: 'noopener' }, 'Your API key'),
          ' is under Developer Settings.',
        ),
      )
    }
    const auto = h('input', {
      type: 'checkbox',
      checked: s.auto,
      onchange: () =>
        put('auto', { on: auto.checked }).then(draw, () =>
          toast("Couldn't change that. Try again.", 'bad'),
        ),
    })
    const off = () =>
      put('disconnect').then(
        (st) => (draw(st), toast('intervals.icu disconnected', 'good')),
        () => toast("Couldn't disconnect. Try again.", 'bad'),
      )
    const use = () =>
      api<{ ftp: number | null; weight: number | null }>('/api/intervals/athlete').then(
        (a) =>
          a.ftp || a.weight
            ? pull(a.ftp, a.weight)
            : toast('No FTP or weight on intervals.icu yet', 'bad'),
        (e: Error) => toast(e.message, 'bad'),
      )
    box.replaceChildren(
      h('p', {}, 'Connected as ', h('b', {}, s.name ?? 'your intervals.icu account')),
      h('label', { class: 'strava-auto' }, auto, ' Upload rides automatically'),
      h(
        'div',
        { class: 'row' },
        h('button', { onclick: use }, 'Use my intervals.icu FTP and weight'),
        h('button', { class: 'ghost', onclick: off }, 'Disconnect'),
      ),
    )
  }
  icuStatus().then(draw, () =>
    box.replaceChildren(h('p', { class: 'dim' }, "Couldn't reach the server.")),
  )
  return box
}

/** Sends one of my saved rides (number `n` on the server) to intervals.icu: the .fit built here. */
export const sendToIcu = async (s: RideSummary, n: number, auto = false) =>
  api<StravaJob>(`/api/intervals/upload/${n}`, {
    method: 'POST',
    body: JSON.stringify({ fit: base64(await fitBytes(s)), auto }),
  })

/** After the server saves a ride: up to intervals.icu by itself when connected with auto-upload on. */
export async function autoIcu(s: RideSummary, n: number) {
  if (!autoPosts({ connected: true, auto: true }, s)) return
  const st = await icuStatus().catch(() => null)
  if (autoPosts(st, s)) await sendToIcu(s, n, true).catch(() => {})
}

/** My uploads by ride number, and whether I'm connected (History). */
export const icuRides = () =>
  api<{ connected: boolean; rides: Record<string, StravaJob> }>('/api/intervals/rides')

/** History list: a ride's intervals.icu status in a word ("Not posted" is the Strava tag's). */
export function icuTag(j?: StravaJob) {
  if (!j || j.status === 'none') return ''
  const [cls, text] =
    j.status === 'done'
      ? ['done', 'intervals.icu']
      : j.status === 'failed'
        ? ['failed', 'intervals.icu: retry']
        : ['busy', 'Uploading']
  return h('em', { class: `strava-tag icu ${cls}` }, text)
}

/**
 * One ride in History: on intervals.icu with a link, uploading (checked again every few seconds), failed with
 * Retry, or Upload for a ride from before connecting. Nothing when intervals.icu isn't connected.
 */
export function icuRow(s: RideSummary, n: number) {
  const row = h('div', { class: 'strava-row' })
  const send = () => {
    row.replaceChildren(h('span', { class: 'dim' }, 'Sending to intervals.icu…'))
    sendToIcu(s, n).then(draw, (e: Error) => {
      toast(e.message || "Couldn't send that to intervals.icu", 'bad')
      refresh()
    })
  }
  const draw = (j?: StravaJob) => {
    if (!j || j.status === 'none')
      return row.replaceChildren(
        !s.test && s.record.secs >= CFG.stravaMinSecs && s.power?.length
          ? h('button', { onclick: send }, 'Upload to intervals.icu')
          : '',
      )
    if (j.status === 'done')
      return row.replaceChildren(
        j.activity
          ? h(
              'a',
              { href: `${SITE}/activities/${j.activity}`, target: '_blank', rel: 'noopener' },
              'View on intervals.icu',
            )
          : h('span', { class: 'dim' }, 'On intervals.icu'),
      )
    if (j.status === 'failed')
      return row.replaceChildren(
        h(
          'span',
          { class: 'dim' },
          `intervals.icu upload failed${j.error ? `: ${j.error}` : ''}. `,
        ),
        h('button', { onclick: send }, 'Retry'),
      )
    row.replaceChildren(h('span', { class: 'dim' }, 'Uploading to intervals.icu…'))
    setTimeout(() => row.isConnected && refresh(), CFG.stravaPollMs)
  }
  const refresh = () =>
    icuRides().then(
      (r) => (r.connected ? draw(r.rides[n]) : row.replaceChildren()),
      () => {},
    )
  refresh()
  return row
}
