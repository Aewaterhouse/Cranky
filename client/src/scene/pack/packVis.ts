/**
 * Tunables for worlds built from baked route packs (cranky-routes, contract 2.x), shown in the debug panel as
 * `VIS.route.pack`. Streaming radii and lighting follow the reference viewer (`viewer/src/config.ts` there).
 */
export const PACK = {
  /** [load, unload] distance (m) from the rider to a tile's bounds, per LOD. */
  radius: { 0: [300, 400], 1: [2000, 2300] } as Record<number, [number, number]>,
  /** LOD 0 radii scale per quality level: a slow device keeps fewer fine tiles. */
  nearScale: { lowpower: 0.6, potato: 0.8, low: 1, medium: 1, high: 1 } as Record<string, number>,
  maxConcurrent: 4,
  /** Riders spread around the riding path keep this far (m) in from the road's edge. */
  edgeM: 0.8,
  maxHoles: 32,
  /** Camera far plane and fog when route.json has no `view`. */
  farM: 9000,
  fogNearM: 400,
  fogFarM: 6000,
  near: 0.5,
  /** Midday light from the pack style guide; other moods keep their own colours. */
  sun: '#ffe6b8',
  sunI: 2.3,
  hemiSky: '#9ccaf4',
  hemiGround: '#8cb853',
  hemiI: 1.3,
  skyTop: '#3778dc',
  skyHorizon: '#9ccaf4',
  /**
   * Life on anchors: the chance of birds (or a roo or turkey) per 200 m and the weights of each kind, in the bush
   * and in the suburbs. Cars per 200 m, mid oncoming lane, kept to where they pass at least `passM` from our riding line and `cyclistM` from the oncoming cyclists' line. Magpie
   * spots: about one per `magpieEveryM` of route (`springMagpies` times as often in spring, but never more than one per
   * `magpieEveryM`), at least one, never two within `magpieGapM`; `FUN.life.magpieRideM` spaces the actual swoops. One ride in `flipChance` has a ute whose driver
   * gives the finger, once.
   */
  life: {
    flockChance: 0.6,
    bush: { cockatoos: 2.5, galahs: 2, roos: 0.6, turkey: 0.8, lorikeets: 1 } as Record<
      string,
      number
    >,
    suburb: { ibis: 3, lorikeets: 3, turkey: 0.8, cockatoos: 1, galahs: 1 } as Record<
      string,
      number
    >,
    /** Tasmania: no ibis, brush turkeys or rainbow lorikeets. */
    tas: { cockatoos: 2, galahs: 1 } as Record<string, number>,
    trafficChance: 0.12,
    passM: 2.5,
    cyclistM: 1,
    magpieEveryM: 3000,
    springMagpies: 1.3,
    magpieGapM: 1500,
    flipChance: 0.7,
  },
  /**
   * The odd funny sign: about one every `everyM` on an anchor at least `minClearM` clear, none in the first
   * `firstM` or the last `endM`, each line once per route. Boards are smaller than the runtime worlds' to fit.
   */
  fun: { everyM: 1800, firstM: 400, endM: 250, minClearM: 1.2, w: 2.4, h: 1.44, up: 2.0 },
  /** A loop shorter than this (m) is a closed circuit: no traffic. */
  closedLoopM: 3000,
  /** Other people out on their bikes (scenery only): see `cyclistPlan.ts`. */
  riders: {
    /** Bunches per km of road: coming the other way, slower ones ahead our way, faster ones coming past. */
    perKm: { oncoming: 2, slow: 0.7, fast: 0.3 },
    /** A road narrower than this (m, kerb to kerb) gets `narrow` as many. */
    narrowM: 7,
    narrow: 0.4,
    /** The share of oncoming that are a bunch of 2 to `bunchMax`, two abreast `abreast` m apart, rows `gap` m. */
    bunch: 0.2,
    bunchMax: 5,
    abreast: 0.7,
    gap: 2.2,
    /** Speeds (m/s) on the flat. Oncoming and fast ones lose `hill` of their speed per 1% of climb, down to `hillMin`. */
    ms: { oncoming: [8, 12], slow: [5, 7], fast: [11, 13] } as Record<string, [number, number]>,
    hill: 0.06,
    hillMin: 0.45,
    /** Metres further left of our riding line the slow ones ride, and right the fast ones. */
    slowLeft: 0.9,
    fastRight: 1.4,
    /** Set off this far (m) ahead of the rider; gone once this far behind or past `seeM` ahead. */
    seeM: 350,
    goneM: 60,
    /** Pedalling cadence, and the descent (grade) past which they freewheel. */
    cadence: 85,
    coastGrade: -0.04,
    /** Figures in the pool: at most this many in view at once. Hidden at these quality levels. */
    pool: 6,
    hideAt: ['lowpower', 'potato'],
    colours: [
      '#d7263d',
      '#1b998b',
      '#f46036',
      '#2e294e',
      '#c5d86d',
      '#ffffff',
      '#3f88c5',
      '#111111',
    ],
  },
}
