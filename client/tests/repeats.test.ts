import { expect, it } from 'vitest'
import { repeats } from '../src/core/repeats'

it('folds a repeated set into one group with its count', () => {
  const g = repeats([...'wSsSsSsc'], (a, b) => a === b)
  expect(g).toEqual([
    { rep: 1, items: ['w'] },
    { rep: 3, items: ['S', 's'] },
    { rep: 1, items: ['c'] },
  ])
})
