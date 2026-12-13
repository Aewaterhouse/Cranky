import { describe, expect, it } from 'vitest'
import { parsePlan } from '../src/core/plan'
import { mainWatts, planTags } from '../src/ui/planPicker'

const sprints = parsePlan({
  id: 's',
  name: 'Sprints',
  goal: 'sprint',
  blocks: [
    { type: 'ramp', dur: 600, pct: [50, 75] },
    {
      type: 'set',
      rep: 4,
      blocks: [
        { type: 'sprint', dur: 30 },
        { type: 'steady', dur: 270, pct: 50 },
      ],
    },
    { type: 'free', dur: 300 },
  ],
})
const tags = (o = {}) => planTags(sprints, o).map((t) => t.t)

describe('plan tags', () => {
  it('rates a sprint session by its efforts, not its easy spinning', () => {
    expect(tags()).toEqual(['Hard workout', '4 sprints'])
  })
  it('says roadblocks and servo stops only on the bus', () => {
    expect(tags({ bus: true })).toEqual(['Hard workout', '4 roadblocks', 'servo stop'])
  })
  it('leaves out the tag its goal group already says', () => {
    const ss = parsePlan({
      id: 'ss',
      name: 'SS',
      goal: 'sweet-spot',
      blocks: [{ type: 'steady', dur: 900, pct: 90 }],
    })
    expect(planTags(ss).map((t) => t.t)).toContain('sweet spot')
    expect(planTags(ss, { inGroup: true }).map((t) => t.t)).not.toContain('sweet spot')
  })
})

describe('main block watts', () => {
  it('picks the repeated hard block over a long warm-up', () => {
    const vo2 = parsePlan({
      id: 'v',
      name: 'VO2',
      goal: 'vo2',
      blocks: [
        { type: 'ramp', dur: 600, pct: [50, 75] },
        {
          type: 'set',
          rep: 5,
          blocks: [
            { type: 'steady', dur: 180, pct: 115 },
            { type: 'steady', dur: 180, pct: 50 },
          ],
        },
      ],
    })
    expect(mainWatts(vo2, 'hard', 200)).toBe('230 W')
  })
  it('says all out for a sprint session', () => {
    expect(mainWatts(sprints, 'hard', 200)).toBe('All out')
  })
})
