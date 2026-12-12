import type { Riding } from '../core/presence'
import '../ridingNow.css'
import { avatar, clock, h } from './dom'

/**
 * The home screen's Riding now rows: who is on what, their watts and how long they have been going, with a Watch
 * button for anyone on a crew ride that `live` says is still open.
 */
export const ridingNow = (
  riders: Riding[],
  live: (code: string) => boolean = () => false,
  watch?: (code: string) => void,
) =>
  riders.map((r) =>
    h(
      'div',
      { class: `riding${r.sim ? ' sim' : ''}`, title: r.sim ? 'Simulated trainer' : '' },
      avatar(r.name, 'sm'),
      h('span', {}, h('b', {}, r.name), h('small', {}, r.ride)),
      h(
        'span',
        { class: 'riding-nums' },
        r.watts != null ? `${r.watts} W` : '',
        h('small', {}, clock(r.secs)),
      ),
      r.code && watch && live(r.code)
        ? h('button', { class: 'ghost', onclick: () => watch(r.code!) }, 'Watch')
        : '',
    ),
  )
