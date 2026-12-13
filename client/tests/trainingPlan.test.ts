import { describe, expect, it } from 'vitest'
import { planById, TRAINING_PLANS } from '../src/content'
import {
  addDays,
  firstMonday,
  moveSession,
  perWeek,
  planDone,
  schedule,
  sessionState,
  toggleOutside,
  workoutInfo,
  type TrainingPlan,
  type PlanPick,
} from '../src/core/trainingPlan'

// 2026-11-16 is a Monday.
const MON = '2026-11-16'
const plan: TrainingPlan = {
  id: 't',
  name: 'T',
  emoji: '',
  blurb: '',
  weeks: [
    ['a', 'b', 'c'],
    ['d', 'e'],
  ],
}

describe('bundled training plans', () => {
  it('has a few plans whose sessions are all real workouts', () => {
    expect(TRAINING_PLANS.length).toBeGreaterThanOrEqual(4)
    for (const p of TRAINING_PLANS) {
      expect(p.name && p.blurb && p.weeks.length).toBeTruthy()
      for (const id of p.weeks.flat()) expect(planById(id), `${p.id}: ${id}`).toBeDefined()
    }
  })
  it('works out a workout’s length and TSS', () => {
    const i = workoutInfo('ss-2x20')
    expect(i.name).toBe('Sweet Spot 2x20')
    expect(i.secs).toBeGreaterThan(3600)
    expect(i.tss).toBeGreaterThan(50)
  })
})

describe('schedule', () => {
  it('lays sessions onto the chosen weekdays, week by week', () => {
    const s = schedule(plan, { id: 't', start: MON, days: [1, 3, 5] })
    expect(s.map((x) => [x.date, x.workout, x.week])).toEqual([
      [MON, 'a', 0],
      [addDays(MON, 2), 'b', 0],
      [addDays(MON, 4), 'c', 0],
      [addDays(MON, 7), 'd', 1],
      [addDays(MON, 11), 'e', 1],
    ])
  })
  it('runs plan weeks Monday to Sunday, from next Monday when too little of this week is left', () => {
    const thu = addDays(MON, 3)
    const s = schedule(plan, { id: 't', start: thu, days: [1, 3, 5] })
    expect(s.slice(0, 3).map((x) => x.date)).toEqual([
      addDays(MON, 7),
      addDays(MON, 9),
      addDays(MON, 11),
    ])
    const tue = addDays(MON, 1)
    expect(firstMonday(plan, { id: 't', start: tue, days: [3, 5, 6] })).toBe(MON)
    expect(schedule(plan, { id: 't', start: tue, days: [1, 3, 5, 6] })[0].date).toBe(
      addDays(MON, 2),
    )
  })
  it('drops extras when there are fewer days than sessions', () => {
    const s = schedule(plan, { id: 't', start: MON, days: [6, 0] })
    expect(s.map((x) => x.workout)).toEqual(['a', 'b', 'd', 'e'])
    expect(perWeek(plan)).toBe(3)
  })
  it('crosses month ends', () => expect(addDays('2026-11-30', 1)).toBe('2026-12-01'))
})

describe('sessionState', () => {
  const s = { date: MON, planned: MON, week: 0, workout: 'x' }
  const info = { name: 'Sweet Spot 2x20', secs: 4000 }
  const at = (h: number) => new Date(`${MON}T${String(h).padStart(2, '0')}:00`).toISOString()
  it('is done by a ride of that workout that day, however short', () =>
    expect(sessionState(s, info, [{ date: at(7), plan: info.name, secs: 600 }], MON)).toBe('done'))
  it('is done by any ride of at least 80% of its length', () => {
    expect(sessionState(s, info, [{ date: at(18), plan: 'Other', secs: 3200 }], MON)).toBe('done')
    expect(sessionState(s, info, [{ date: at(18), plan: 'Other', secs: 3100 }], MON)).toBe('today')
  })
  it('ignores rides on other days', () => {
    const r = [
      { date: new Date(`${addDays(MON, 1)}T07:00`).toISOString(), plan: info.name, secs: 4000 },
    ]
    expect(sessionState(s, info, r, addDays(MON, 1))).toBe('missed')
    expect(sessionState(s, info, [], addDays(MON, -1))).toBe('upcoming')
  })
})

describe('moving sessions and riding outside', () => {
  const fresh = () => ({ id: 't', start: MON, days: [1, 3, 5] })
  it('moves a session to a free day and back', () => {
    const pick: PlanPick = fresh()
    moveSession(pick, schedule(plan, pick), MON, addDays(MON, 1))
    const s = schedule(plan, pick)
    expect(s[0]).toMatchObject({ date: addDays(MON, 1), planned: MON, workout: 'a' })
    moveSession(pick, s, MON, MON)
    expect(pick.moved).toEqual({})
  })
  it('swaps with a session already on that day', () => {
    const pick: PlanPick = fresh()
    moveSession(pick, schedule(plan, pick), MON, addDays(MON, 2))
    const s = schedule(plan, pick)
    expect(s.slice(0, 2).map((x) => [x.workout, x.date])).toEqual([
      ['a', addDays(MON, 2)],
      ['b', MON],
    ])
    moveSession(pick, s, addDays(MON, 2), addDays(MON, 4))
    // b (now on Monday) to Friday swaps c back to Monday.
    expect(
      schedule(plan, pick)
        .map((x) => x.date)
        .slice(0, 3),
    ).toEqual([addDays(MON, 2), addDays(MON, 4), MON])
  })
  it('counts a day ridden outside, not missed', () => {
    const pick: PlanPick = fresh()
    toggleOutside(pick, MON)
    const s = schedule(plan, pick)[0]
    const info = { name: 'X', secs: 600 }
    expect(sessionState(s, info, [], addDays(MON, 1))).toBe('outside')
    toggleOutside(pick, MON)
    expect(sessionState(schedule(plan, pick)[0], info, [], addDays(MON, 1))).toBe('missed')
  })
  it('reads an old saved plan with no moves or marks', () => {
    const s = schedule(plan, { id: 't', start: MON, days: [1, 3, 5] })
    expect(s.every((x) => x.date === x.planned && !x.outside)).toBe(true)
  })
})

describe('plan graduate', () => {
  it('graduates once the weeks are over with enough sessions ridden', () => {
    const tp = { id: 't', name: 'T', emoji: '', blurb: '', weeks: [['ss-2x15'], ['ss-2x15']] }
    const pick = { id: 't', start: '2026-01-05', days: [1] }
    const name = workoutInfo('ss-2x15').name
    const one = [{ date: '2026-01-05T07:00:00', plan: name, secs: 60 }]
    const after = Date.parse('2026-02-01T12:00:00')
    expect(planDone(pick, tp, one, after)).toEqual({ done: 1, need: 2, graduated: false })
    const both = [...one, { date: '2026-01-12T07:00:00', plan: name, secs: 60 }]
    expect(planDone(pick, tp, both, after)?.graduated).toBe(true)
    expect(planDone(pick, tp, both, Date.parse('2026-01-12T12:00:00'))?.graduated).toBe(false)
    expect(planDone(undefined, tp, both)).toBeNull()
    const outside = { ...pick, outside: ['2026-01-05', '2026-01-12'] }
    expect(planDone(outside, tp, [], after)?.graduated).toBe(true)
  })
})
