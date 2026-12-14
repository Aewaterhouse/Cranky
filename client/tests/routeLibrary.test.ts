import { describe, expect, it } from 'vitest'
import { CFG } from '../src/config'
import { RACE_ROUTES, ROUTE_INDEX, estimateSeconds, packToRoute } from '../src/core/routeLibrary'
import { FIXTURE_PACK } from './fixtures/routePack'

describe('routeLibrary', () => {
  it('converts a pack with the same build as GPX', () => {
    const r = packToRoute(FIXTURE_PACK)
    expect(r.id).toBe('test-hill')
    expect(r.region).toBe('VIC')
    expect(r.distance).toBeGreaterThan(1000)
    expect(r.distance).toBeLessThan(1200)
    expect(r.ascent).toBeGreaterThan(30)
    expect(r.points[0].lat).toBeDefined()
    expect(r.points[5].grade).toBeGreaterThan(3)
  })
  it('estimates longer and steeper routes as slower', () => {
    const flat = estimateSeconds(20, 0, 200)
    expect(estimateSeconds(20, 1000, 200)).toBeGreaterThan(flat)
    expect(estimateSeconds(40, 0, 200)).toBeGreaterThan(flat)
  })
})

describe('real rides', () => {
  it("marks the routes cut from the crew's recordings, and only those", () => {
    expect(
      ROUTE_INDEX.filter((r) => r.real)
        .map((r) => r.id)
        .sort(),
    ).toEqual([
      'darren-smith',
      'full-gas-friday',
      'howick-street-crit',
      'lakeside',
      'metros-road-race',
      'mondo',
      'mount-coot-tha-back',
      'muzz-inner',
      'muzz-outer',
      'nundah-crit',
    ])
  })
  it('races only on the race courses, the Race card included', () => {
    const ids = RACE_ROUTES.map((r) => r.id).sort()
    expect(ids).toEqual([
      'darren-smith',
      'howick-street-crit',
      'lakeside',
      'metros-road-race',
      'muzz-inner',
      'muzz-outer',
      'nundah-crit',
    ])
    expect(ids).toContain(CFG.road.race.route)
  })
})
