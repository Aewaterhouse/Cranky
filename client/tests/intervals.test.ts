import { beforeEach, describe, expect, it, vi } from 'vitest'
import { autoIcu } from '../src/ui/intervals'
import type { RideSummary } from '../src/core/ride'

const ride = (o: object = {}) =>
  ({
    record: { date: '2026-12-01T06:00:00.000Z', secs: 1800 },
    power: Array(60).fill(200),
    cadence: Array(60).fill(90),
    ...o,
  }) as unknown as RideSummary

describe('intervals.icu auto-upload after a ride is saved', () => {
  let uploads: { url: string; body: { fit: string; auto: boolean } }[]
  let status = { connected: true, athlete: 'i42', name: 'Luke', auto: true }
  beforeEach(() => {
    uploads = []
    status = { connected: true, athlete: 'i42', name: 'Luke', auto: true }
    vi.stubGlobal('localStorage', { getItem: () => 'tok', setItem: () => {} })
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url.startsWith('/api/intervals/upload/'))
        uploads.push({ url, body: JSON.parse(String(init?.body)) })
      return new Response(JSON.stringify(url === '/api/intervals' ? status : { status: 'queued' }))
    })
  })

  it('sends the .fit of a real ride, marked automatic', async () => {
    await autoIcu(ride(), 7)
    expect(uploads).toHaveLength(1)
    expect(uploads[0].url).toBe('/api/intervals/upload/7')
    expect(uploads[0].body.auto).toBe(true)
    expect(atob(uploads[0].body.fit).length).toBeGreaterThan(100)
  })

  it('never sends a simulator ride, a "Don\'t post" ride, a short one, or with auto-upload off', async () => {
    await autoIcu(ride({ test: true }), 1)
    await autoIcu(ride({ noStrava: true }), 2)
    await autoIcu(ride({ record: { date: '2026-12-01T06:00:00.000Z', secs: 20 } }), 3)
    status.auto = false
    await autoIcu(ride(), 4)
    status = { ...status, connected: false, auto: true }
    await autoIcu(ride(), 5)
    expect(uploads).toHaveLength(0)
  })
})
