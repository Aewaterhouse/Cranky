import { describe, expect, it, vi } from 'vitest'
import { api } from '../src/core/api'
import { planTotal } from '../src/core/plan'
import { icuToday } from '../src/ui/icuToday'

vi.mock('../src/core/api', () => ({ api: vi.fn() }))

const zwo = (w: string) => `<workout_file><name>x</name><workout>${w}</workout></workout_file>`
const NOW = new Date(2026, 11, 13, 7).getTime()
const answer = (workouts: object[]) => vi.mocked(api).mockResolvedValueOnce({ workouts })

describe("today's intervals.icu ride", () => {
  it("turns today's planned ride into a plan with its own name", async () => {
    answer([
      {
        id: 6,
        date: '2026-12-12',
        name: 'Yesterday',
        zwo: zwo('<SteadyState Duration="60" Power="0.5"/>'),
      },
      {
        id: 7,
        date: '2026-12-13',
        name: '3x10 sweet spot',
        zwo: zwo(
          '<SteadyState Duration="600" PowerLow="0.88" PowerHigh="0.92"/><Ramp Duration="60" PowerLow="0.5" PowerHigh="0.6"/>',
        ),
      },
    ])
    const plan = (await icuToday(250, NOW))!
    expect(plan.id).toBe('icu-7')
    expect(plan.name).toBe('3x10 sweet spot')
    expect(planTotal(plan.blocks)).toBe(660)
    expect(plan.blocks[0].pct).toBe(90)
  })

  it('is nothing when no ride is planned today, the file is unreadable, or the server is away', async () => {
    answer([
      {
        id: 8,
        date: '2026-12-14',
        name: 'Tomorrow',
        zwo: zwo('<SteadyState Duration="60" Power="0.5"/>'),
      },
    ])
    expect(await icuToday(250, NOW)).toBeNull()
    answer([{ id: 9, date: '2026-12-13', name: 'Empty', zwo: zwo('') }])
    expect(await icuToday(250, NOW)).toBeNull()
    vi.mocked(api).mockRejectedValueOnce(new Error('502'))
    expect(await icuToday(250, NOW)).toBeNull()
  })
})
