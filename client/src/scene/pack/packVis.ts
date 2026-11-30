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
   * and in the suburbs. Cars per 200 m, mid oncoming lane, kept to where they pass at least `passM` from our riding line and `cyclistM` from the oncoming cyclists' line. A magpie
   * swoops about once every `magpieEveryM` (`springMagpies` times as often in spring, but never more than one per
   * `magpieEveryM` of route), never two within `magpieGapM`. One ride in `flipChance` has a ute whose passenger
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
}
