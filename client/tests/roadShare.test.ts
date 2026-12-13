import { describe, expect, it } from 'vitest'
import { nextShare } from '../src/ui/roadShare'

describe('handicap effort share', () => {
  it('steps by 5% and stays between 60% and 100%', () => {
    expect(nextShare(0.85, 1)).toBe(0.9)
    expect(nextShare(0.85, -1)).toBe(0.8)
    expect(nextShare(1, 1)).toBe(1)
    expect(nextShare(0.6, -1)).toBe(0.6)
  })
})
