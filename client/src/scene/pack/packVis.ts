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
  /** Life on anchors: the chance of birds per 200 m, roos' weight among them in the bush, cars per 200 m. */
  life: { flockChance: 0.6, roosW: 0.6, trafficChance: 0.12 },
  /**
   * The odd funny sign: about one every `everyM` on an anchor at least `minClearM` clear, none in the first
   * `firstM` or the last `endM`, each line once per route. Boards are smaller than the runtime worlds' to fit.
   */
  fun: { everyM: 1800, firstM: 400, endM: 250, minClearM: 1.2, w: 2.4, h: 1.44, up: 2.0 },
  /** A loop shorter than this (m) is a closed circuit: no traffic. */
  closedLoopM: 3000,
}
