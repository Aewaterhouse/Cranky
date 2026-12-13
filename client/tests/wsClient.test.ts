import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CFG } from '../src/config'
import { WsClient } from '../src/net/wsClient'

class FakeSocket {
  static OPEN = 1
  static CONNECTING = 0
  static all: FakeSocket[] = []
  readyState = 0
  onopen: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  onclose: (() => void) | null = null
  sent: string[] = []
  constructor(readonly url: string) {
    FakeSocket.all.push(this)
  }
  up() {
    this.readyState = 1
    this.onopen?.()
  }
  drop() {
    this.readyState = 3
    this.onclose?.()
  }
  send(s: string) {
    this.sent.push(s)
  }
  close() {
    this.readyState = 3
  }
}

let pill = false

describe('room socket', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    FakeSocket.all = []
    pill = false
    vi.stubGlobal('WebSocket', FakeSocket)
    vi.stubGlobal('location', { protocol: 'http:', host: 'x' })
    vi.stubGlobal('localStorage', { getItem: () => null })
    vi.stubGlobal('addEventListener', () => {})
    vi.stubGlobal('removeEventListener', () => {})
    vi.stubGlobal('document', {
      querySelector: () => (pill ? { remove: () => (pill = false) } : null),
      createElement: () => ({}),
      body: { append: () => (pill = true) },
    })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('reconnects with a growing wait and a small pill, and joins again on every open', () => {
    const net = new WsClient('ABCD')
    const opens: number[] = []
    net.onOpen = () => opens.push(FakeSocket.all.length)
    FakeSocket.all[0].up()
    FakeSocket.all[0].drop()
    expect(pill).toBe(true)
    expect(net.downAt).not.toBeNull()
    vi.advanceTimersByTime(CFG.net.reconnectMs)
    expect(FakeSocket.all).toHaveLength(2)
    FakeSocket.all[1].drop()
    vi.advanceTimersByTime(CFG.net.reconnectMs) // the second wait is twice as long
    expect(FakeSocket.all).toHaveLength(2)
    vi.advanceTimersByTime(CFG.net.reconnectMs)
    expect(FakeSocket.all).toHaveLength(3)
    FakeSocket.all[2].up()
    expect(pill).toBe(false)
    expect(net.downAt).toBeNull()
    expect(opens).toEqual([1, 3])
    net.close()
  })

  it('replaces a riding socket that has gone quiet (a laptop back from sleep)', () => {
    const net = new WsClient('ABCD')
    FakeSocket.all[0].up()
    vi.advanceTimersByTime(CFG.net.watchMs * 2)
    expect(FakeSocket.all).toHaveLength(1) // in the lobby silence is normal
    net.watchMs = CFG.net.watchMs
    vi.advanceTimersByTime(CFG.net.watchMs + 1000)
    expect(pill).toBe(true)
    vi.advanceTimersByTime(CFG.net.reconnectMs)
    expect(FakeSocket.all).toHaveLength(2)
    net.close()
    expect(pill).toBe(false)
  })
})
