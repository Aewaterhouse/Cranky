import { describe, expect, it } from 'vitest'
import Ajv from 'ajv'
import { readdirSync, readFileSync } from 'node:fs'
import { frameAt, parsePlan, planTotal, blockTarget, repRange, withReps } from '../src/core/plan'
import { planById } from '../src/content'
import schema from '../../content/schema/workout.schema.json'

const dir = new URL('../../content/workouts/', import.meta.url)
const raw = (id: string) => JSON.parse(readFileSync(new URL(`${id}.json`, dir), 'utf8'))

describe('plans', () => {
  const validate = new Ajv().compile(schema)
  it.each(readdirSync(dir))('%s is valid and parses', (f) => {
    const p = JSON.parse(readFileSync(new URL(f, dir), 'utf8'))
    expect(validate(p), JSON.stringify(validate.errors)).toBe(true)
    expect(parsePlan(p).blocks.length).toBeGreaterThan(0)
  })
  it('expands sets', () => {
    const p = parsePlan(raw('ss-15'))
    expect(p.blocks.filter((b) => b.label === 'Sweet spot')).toHaveLength(3)
    expect(planTotal(p.blocks)).toBe(600 + 3 * (900 + 300) + 300)
  })
  it('rejects bad plans', () => {
    expect(() => parsePlan({ id: 'x', name: 'x', blocks: [{ type: 'sprint', dur: 60 }] })).toThrow(
      /sprint/,
    )
    expect(() => parsePlan({ id: 'x', name: 'x', blocks: [{ type: 'steady', dur: 60 }] })).toThrow(
      /pct/,
    )
    expect(() => parsePlan({ id: 'x', name: 'x', blocks: [{ type: 'nope', dur: 60 }] })).toThrow(
      /type/,
    )
  })
  it('targets per tier, ramp and over-under', () => {
    expect(blockTarget({ type: 'steady', dur: 10, pct: 90 }, 'hard', 0)).toBeCloseTo(0.9)
    expect(blockTarget({ type: 'steady', dur: 10, pct: 90 }, 'easy', 0)).toBeCloseTo(0.72)
    expect(
      blockTarget(
        { type: 'steady', dur: 10, pct: { hard: 90, medium: 85, easy: 70 } },
        'medium',
        0,
      ),
    ).toBeCloseTo(0.85)
    expect(blockTarget({ type: 'ramp', dur: 100, pct: [50, 70] }, 'hard', 50)).toBeCloseTo(0.6)
    const o = {
      type: 'over-under' as const,
      dur: 240,
      pct: [95, 105] as [number, number],
      step: 60,
    }
    expect(blockTarget(o, 'hard', 30)).toBeCloseTo(0.95)
    expect(blockTarget(o, 'hard', 90)).toBeCloseTo(1.05)
    expect(blockTarget({ type: 'sprint', dur: 10 }, 'hard', 0)).toBeNull()
  })
  it('frames carry watts and next block', () => {
    const p = parsePlan(raw('ss-15'))
    const f = frameAt(p.blocks, 700, 'hard', 250)!
    expect(f.tgt).toBe(225)
    expect(f.next?.label).toBe('Recover')
    expect(frameAt(p.blocks, 1e6, 'hard', 250)).toBeNull()
  })
  it.each(readdirSync(dir).filter((f) => f.endsWith('.json')))('%s is what its name says', (f) => {
    const p = JSON.parse(readFileSync(new URL(f, dir), 'utf8'))
    const m = /(\d+)x(\d+)/.exec(p.name)
    if (!m) return
    const set = p.blocks.find((b: { type: string }) => b.type === 'set')
    expect(set.rep).toBe(+m[1])
    expect([+m[2], +m[2] * 60]).toContain(set.blocks[0].dur)
  })
})

describe('rep stepper', () => {
  it('sets the reps, id and name, within bounds', () => {
    const ss = raw('ss-15')
    expect(repRange(ss)).toEqual([1, 5])
    const four = withReps(ss, 4)
    expect([four.id, four.name]).toEqual(['ss-15@4', 'Sweet Spot 4x15'])
    expect(planTotal(parsePlan(four).blocks)).toBe(600 + 4 * 1200 + 300)
    expect(withReps(ss, 3)).toBe(ss)
    expect(withReps(ss, 99).id).toBe('ss-15@5')
    expect(withReps(ss, -2).id).toBe('ss-15@1')
    expect(withReps(raw('microbursts'), 4).name).toBe('Microbursts ×4')
  })
  it('leaves bus runs, tests and two-set workouts alone', () => {
    for (const id of ['bus-crew-45', 'ftp-20min-test', 'openers', 'z2-60'])
      expect([id, repRange(raw(id))]).toEqual([id, undefined])
  })
  it('resolves rep ids and old ids', () => {
    expect(planById('ss-15@2')?.name).toBe('Sweet Spot 2x15')
    expect(planById('ss-2x15')?.id).toBe('ss-15@2')
    expect(planById('ss-3x15')?.id).toBe('ss-15')
    expect(planById('vo2-5x4')?.name).toBe('VO2 5x4')
    expect(planById('nope@3')).toBeUndefined()
  })
  it('every alias points at a workout', () => {
    const aliases = JSON.parse(
      readFileSync(new URL('../../content/workout-aliases.json', import.meta.url), 'utf8'),
    )
    for (const [old, to] of Object.entries<string>(aliases))
      expect([old, planById(old)?.id]).toEqual([old, to])
  })
})
