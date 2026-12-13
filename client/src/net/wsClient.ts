import { CFG } from '../config'
import { token } from '../core/api'
import type { ClientMsg, ServerMsg } from './protocol'

/** The small "Reconnecting…" pill over whatever screen is up (never a wall: the ride goes on under it). */
function pill(on: boolean) {
  const el = document.querySelector('.net-pill')
  if (!on) return el?.remove()
  if (!el)
    document.body.append(
      Object.assign(document.createElement('div'), {
        className: 'net-pill',
        textContent: 'Reconnecting…',
      }),
    )
}

/**
 * WebSocket with automatic reconnect, backing off from `reconnectMs` to `reconnectMaxMs`. `onOpen` runs on every
 * (re)connect. While `watchMs` is set (a ride, where ticks come several times a second) a socket that has gone
 * quiet that long is taken as dead (a laptop waking from sleep) and replaced.
 */
export class WsClient<M = ServerMsg> {
  onMsg: (m: M) => void = () => {}
  onOpen: () => void = () => {}
  onStatus: (up: boolean) => void = () => {}
  /** When the socket went down (performance.now() ms), null while it is up. */
  downAt: number | null = null
  watchMs = 0
  private ws?: WebSocket
  private closed = false
  private tries = 0
  private heard = 0
  private retry?: ReturnType<typeof setTimeout>
  private dog = setInterval(() => this.watch(), 1000)
  /** The network is back: try again straight away. */
  private wake = () => {
    if (this.downAt === null || this.closed) return
    clearTimeout(this.retry)
    this.tries = 0
    this.open()
  }

  constructor(private code: string) {
    addEventListener('online', this.wake)
    this.open()
  }

  private open() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    if (this.ws?.readyState === WebSocket.CONNECTING) this.ws.close()
    const ws = (this.ws = new WebSocket(
      `${proto}://${location.host}/ws/${this.code}?token=${encodeURIComponent(token())}`,
    ))
    ws.onopen = () => {
      this.tries = 0
      this.heard = performance.now()
      this.downAt = null
      pill(false)
      this.onStatus(true)
      this.onOpen()
    }
    ws.onmessage = (e) => {
      this.heard = performance.now()
      this.onMsg(JSON.parse(e.data))
    }
    ws.onclose = () => this.lost(ws)
  }

  /** The socket is gone: say so once, then try again after a growing wait. */
  private lost(ws: WebSocket) {
    if (this.closed || ws !== this.ws) return
    if (this.downAt === null) {
      this.downAt = performance.now()
      pill(true)
      this.onStatus(false)
    }
    const { reconnectMs, reconnectMaxMs } = CFG.net
    clearTimeout(this.retry)
    this.retry = setTimeout(
      () => this.open(),
      Math.min(reconnectMaxMs, reconnectMs * 2 ** this.tries++),
    )
  }

  private watch() {
    const ws = this.ws
    if (!this.watchMs || this.closed || ws?.readyState !== WebSocket.OPEN) return
    if (performance.now() - this.heard < this.watchMs) return
    ws.onclose = null
    ws.close()
    this.lost(ws)
  }

  send(m: ClientMsg) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m))
  }

  close() {
    this.closed = true
    clearTimeout(this.retry)
    clearInterval(this.dog)
    removeEventListener('online', this.wake)
    pill(false)
    this.ws?.close()
  }
}
