import { CFG } from '../config'
import { liveStreak, type Profile } from '../core/curve'
import { h } from './dom'
import { icon, type IconName } from './icons'

/**
 * The top of home for a rider without a training plan: a first ride to try, or a welcome back with what they have
 * done and what they can spend. It changes as they ride, so home never looks like day one again.
 */
export function hello(p: Profile, firstRide: () => void) {
  const last = p.rides.reduce<Profile['rides'][number] | null>(
    (m, r) => (!m || r.date > m.date ? r : m),
    null,
  )
  if (!last && p.rodeTest)
    return h(
      'section',
      { class: 'panel hello' },
      h('span', { class: 'big-emoji' }, '👋'),
      h('span', {}, h('b', {}, `G'day ${p.name}.`), h('small', {}, 'Only test rides so far.')),
    )
  if (!last)
    return h(
      'button',
      { class: 'panel hello', onclick: firstRide },
      h('span', { class: 'big-emoji' }, '🏔️'),
      h('span', {}, h('b', {}, `First ride, ${p.name}? Try ${CFG.firstRoute.name}`)),
      h('span', { class: 'arrow' }, 'Go →'),
    )
  const days = Math.floor((Date.now() - Date.parse(last.date)) / 86400000)
  const ago = days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`
  return h(
    'section',
    { class: 'panel hello' },
    h('span', { class: 'big-emoji' }, liveStreak(p) > 1 ? '🔥' : '👋'),
    h(
      'span',
      {},
      h('b', {}, `G'day ${p.name}. Last ride ${ago}.`),
      h(
        'small',
        {},
        `${p.stats.rides} ride${p.stats.rides === 1 ? '' : 's'} · ${Math.round(p.stats.secs / 3600)} h · ${p.stats.kj.toLocaleString()} kJ` +
          (liveStreak(p) > 1 ? ` · ${liveStreak(p)} week streak` : ''),
      ),
    ),
  )
}

/** A tile for a ride mode or crew game on home: line icon, name and a one-line meta. */
export const mode = (
  ico: IconName,
  name: string,
  meta: string,
  go: () => void,
  cls = 'home-mode',
) =>
  h(
    'button',
    { class: `home-game ${cls}`, onclick: go },
    icon(ico),
    h('span', { class: 'gc-text' }, h('b', {}, name), h('small', {}, meta)),
  )
