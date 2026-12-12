import type { Riding } from '../core/presence'
import '../ridingNow.css'
import { avatar, clock, h } from './dom'

/** The home screen's Riding now rows: who is on what, their watts and how long they have been going. */
export const ridingNow = (riders: Riding[]) =>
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
    ),
  )
