import '../hudWatch.css'
import { sourceName, videoSource } from '../core/watchSync'
import type { Tick } from '../net/protocol'
import { h } from './dom'
import type { GamePanel } from './hudOpts'
import { set } from './hudKit'

/** Watch party panel: what's on, the queue, a box to add a video and (for the driver) the remote. */
export function makeWatchPanel(
  act: (k: string, v: string) => void,
  host: () => boolean,
): GamePanel {
  const now = h('div', { class: 'wp-now' })
  const queue = h('div', { class: 'wp-queue' })
  const input = h('input', {
    placeholder: 'Paste a YouTube link',
    class: 'wp-in',
  }) as HTMLInputElement
  const note = h('small', { class: 'wp-note' })
  const add = () => {
    const v = videoSource(input.value)
    set(note, v ? '' : 'Not a video link')
    if (v) {
      act('add', v)
      input.value = ''
      if (!host()) {
        body.hidden = true
        label()
      }
    }
  }
  input.onkeydown = (e) => (e.stopPropagation(), e.key === 'Enter' && add())
  const btn = (label: string, k: string, v = '') => h('button', { onclick: () => act(k, v) }, label)
  const playBtn = btn('⏯', 'play')
  const remote = h(
    'div',
    { class: 'wp-remote' },
    btn('⏪ 30', 'seek', '-30'),
    playBtn,
    btn('30 ⏩', 'seek', '30'),
    btn('⏭', 'next'),
  )
  // Folded to one small button so the video stays clear: the remote for the driver, a paste box for everyone else.
  const body = h(
    'div',
    { class: 'wp-body', hidden: true },
    now,
    remote,
    h('div', { class: 'wp-add' }, input, h('button', { onclick: add }, 'Add')),
    note,
    queue,
  )
  const label = () =>
    set(toggle, `📺 ${host() ? 'Remote' : 'Add a video'} ${body.hidden ? '▴' : '▾'}`)
  const toggle = h('button', {
    class: 'wp-toggle',
    onclick: () => {
      body.hidden = !body.hidden
      label()
      if (!body.hidden && !host()) input.focus()
    },
  })
  const root = h('section', { class: 'hud-glass wp' }, toggle, body)
  let queueKey = ''
  return {
    root,
    update(m: Tick) {
      const g = m.game
      if (g?.g !== 'watch') return
      set(now, g.vid ? `${g.playing ? '▶' : '⏸'} ${g.title ?? sourceName(g.vid)}` : 'Nothing on')
      remote.hidden = !host()
      label()
      set(playBtn, g.playing ? '⏸' : '▶')
      playBtn.onclick = () => act(g.playing ? 'pause' : 'play', '')
      const key = JSON.stringify([g.queue, host()])
      if (key === queueKey) return
      queueKey = key
      queue.replaceChildren(
        ...g.queue
          .slice(0, 6)
          .map((q, n) =>
            h(
              'div',
              { class: 'wp-q' },
              h('span', {}, `${n + 1}. ${q.title ?? sourceName(q.vid)}`),
              host()
                ? h(
                    'span',
                    {},
                    n
                      ? h('button', { title: 'Move up', onclick: () => act('up', q.vid) }, '↑')
                      : '',
                    h('button', { title: 'Remove', onclick: () => act('drop', q.vid) }, '✕'),
                  )
                : h('small', {}, q.by),
            ),
          ),
      )
    },
  }
}
