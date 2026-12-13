import { CFG } from '../config'
import type { Trainer } from '../types'
import { api } from './api'

/** Someone on the home screen's Riding now list (`GET /api/presence`). */
export interface Riding {
  id: string
  name: string
  ride: string
  code: string | null
  watts: number | null
  secs: number
  sim: boolean
}

let timer = 0
let watts: number | null = null
const heard = new WeakSet<Trainer>()

/** While riding, tell the server what this rider is on (`code()` gives a group ride's room). Off with `stopPresence`. */
export function startPresence(ride: string, trainer: Trainer, code?: () => string | null) {
  stopPresence(false)
  if (!heard.has(trainer)) {
    heard.add(trainer)
    trainer.onData((d) => (watts = Math.round(d.power)))
  }
  watts = null
  const start = Date.now()
  const beat = () =>
    timer === id &&
    void api('/api/presence', {
      method: 'POST',
      body: JSON.stringify({
        ride,
        code: code?.() ?? null,
        watts,
        secs: Math.round((Date.now() - start) / 1000),
        sim: !!trainer.sim,
      }),
    }).catch(() => {})
  // The first beat waits a moment, so a group ride's new room has its code.
  const id = (timer = window.setInterval(beat, CFG.presence.beatMs))
  setTimeout(beat, 3000)
}

export function stopPresence(tell = true) {
  if (!timer) return
  clearInterval(timer)
  timer = 0
  if (tell) void api('/api/presence', { method: 'DELETE' }).catch(() => {})
}
