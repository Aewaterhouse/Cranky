/**
 * Client tunables for free ride and group rides: the HUD, the ride itself, segments, the passport, weekly goals
 * and the road. Spread into `CFG` (config.ts), which is the only thing other modules import.
 */
export const ROAD_CFG = {
  /** Free-ride HUD. Zone colours come from the shared palette in ui/planGraph.ts (colour-blind aware). */
  hud: {
    /** Zwift's power zone boundaries as fractions of FTP: Z1 below the first, Z6 from the last. */
    zones: [0.6, 0.76, 0.9, 1.05, 1.19],
    /** Gradient bands: the colour applies below `lt` %. */
    gradeBands: [
      { lt: -3, colour: '#4a9be8' },
      { lt: 2, colour: '#8fa893' },
      { lt: 5, colour: '#5fc34a' },
      { lt: 8, colour: '#f2d60a' },
      { lt: 11, colour: '#ff9f1c' },
      { lt: 15, colour: '#ff5a4e' },
      { lt: Infinity, colour: '#b0174f' },
    ],
    /** The same bands in colours that stay apart with red-green colour blindness (the Okabe-Ito set), light to strong. */
    gradeBandsCb: [
      { lt: -3, colour: '#56b4e9' },
      { lt: 2, colour: '#a9a9a9' },
      { lt: 5, colour: '#f0e442' },
      { lt: 8, colour: '#e69f00' },
      { lt: 11, colour: '#d55e00' },
      { lt: 15, colour: '#cc79a7' },
      { lt: Infinity, colour: '#ffffff' },
    ],
    /** The gradient readout shows at or beyond this many % either way. */
    gradeShowPct: 2,
    /** A climb averages `minPct` or more for at least `minM`; dips below `minPct` shorter than `dipM` do not end it. */
    climb: { minPct: 3, minM: 300, dipM: 100, leadM: 150, aheadM: 900, behindM: 100 },
    /** Rider list: rows shown, name length, and the speed (m/s) below which gaps are in metres. */
    riders: { rows: 7, nameChars: 10, movingMs: 1 },
    /** Race leaderboard: rows around me (the leader is always one), and riders closer than `groupM` share a group. */
    race: { rows: 9, nameChars: 11, groupM: 12, minMs: 3 },
    /** Crew cards (right edge): name length on a card, and the haul-back countdown a fallen rider shows. */
    cards: { nameChars: 14, haulS: 20 },
    toastS: 3,
    /** Tolerance bar: green inside the compliance band, amber out to `warn` off target, red beyond; the bar spans ±`span`.
     * On ERG the trainer holds the target, so the push or ease hint waits until power has been off it for `ergHintS`. */
    tol: { warn: 0.1, span: 0.3, ergHintS: 10 },
    /** Workouts: the "Next" chip shows this many seconds before a change; the countdown starts this many seconds out. */
    nextS: 10,
    countS: 3,
    /** Bus: a target change is counted down from this many seconds, and a block is not scored for its first
     *  `busGraceS` seconds while the crew gets onto the new watts. */
    busWarnS: 5,
    busGraceS: 5,
    /** The interval summary stays this long (real seconds), and the interval list shows this many rows. */
    summaryS: 5,
    intervalRows: 7,
    /** Bus: a sprint fills the bar at this multiple of the rider's best; the game panels are drawn for a
     *  screen where one HUD unit is `designU` px (720 px tall); zones use `fallbackFtp` when no FTP is known. */
    sprintBarOver: 1.15,
    designU: 7.2,
    fallbackFtp: 200,
    /** Solo: a screen narrower than this many HUD units (a phone, a tablet, a big display size) gets the
     *  slimmer interval list and loses the elapsed total. */
    tightBelowU: 150,
    /** A PR or crew-best toast stays this long. */
    toastBigS: 7,
    /** Screens this short or shorter (CSS px) start without the minimap and rider list; freeHudDock.css uses the same number. */
    phoneMaxH: 500,
    /** No ETA to the top below this speed (m/s). */
    etaMinMs: 1,
    /** A callout held back by a more important one is dropped if it has waited this long. */
    splashWaitMs: 5000,
  },
  freeRide: {
    /**
     * The ride loop's step (ms): physics, trainer and HUD. Run off the screen's frames as well as a timer, as a
     * busy graphics card can starve the timer down to once a second (the race leaderboard then crawls).
     */
    tickMs: 200,
    defaultKg: 75,
    bikeKg: 9,
    crr: 0.004,
    cda: 0.32,
    rho: 1.225,
    drivetrain: 0.975,
    maxMs: 22,
    maxDriveN: 600,
    difficulty: 0.5,
    /** Auto-pause after `stopS` s all but halted (under `haltMs` m/s); riding again after `goS` s of pedalling. */
    autoPause: { stopS: 3, goS: 0.2, haltMs: 2 },
    /**
     * Pulling away from a stop: the bike's mass has to be got going, so the trainer adds the push it takes to
     * reach the speed the gear and cadence imply within `s` seconds, as gradient (at most `maxPct`), fading out
     * over `fadeS` from the first pedal stroke. A stop is under `stopMs` with the cranks still.
     */
    pullAway: { s: 2.5, maxPct: 6, fadeS: 8, stopMs: 1 },
    /**
     * "Finish in" and "Arrive": the rest of the route ridden at the rider's average power over the last `windowS`
     * (the free-ride estimate of FTP before that), worked out every `everyS` and eased over `smoothS`. Riders push
     * `climbLift` harder up a 10% climb than on the flat at full difficulty (and ease off as much down one), never
     * below `minShare` of their flat power; no bit of road is ridden slower than `minMs`.
     */
    eta: { windowS: 60, everyS: 1, smoothS: 15, climbLift: 0.25, minShare: 0.3, minMs: 1 },
    /** Range sent to the trainer, in %. */
    grade: [-10, 20],
    sendEveryS: 1,
    sendDeltaPct: 0.2,
    /** The trainer's gradient is read this many seconds of travel up the road, at most `maxM`. */
    lead: { s: 1.5, maxM: 30 },
    /**
     * Bends: grip (m/s²) sets the speed for the radius, never below `minMs`. The brakes come on early enough to
     * slow at `brakeMs2`, never harder than `maxBrakeMs2`. The road ahead is checked every `stepM`.
     */
    corner: { latMs2: 7, minMs: 5.5, brakeMs2: 2.5, maxBrakeMs2: 4, stepM: 5 },
    /**
     * Wind setting to m/s; each sky scales it; it swells and drops by `gust` over `gustS` seconds. Where it
     * blows from changes with the route and the day.
     */
    wind: {
      ms: { off: 0, breeze: 3, blowy: 6 },
      mood: { routeDawn: 0.6, routeGolden: 0.8, routeDusk: 0.7, routeMist: 0.4, routeShower: 1.4 },
      gust: 0.15,
      gustS: 23,
    },
    spacingM: 10,
    /** Arms go up for this far past the top of a real climb, and for this far before the finish (m). */
    cheer: { summitM: 40, finishM: 40 },
    /** Lap rides: at most `max` laps or `maxM` metres; short circuits default to about `defaultM`. */
    laps: { max: 99, maxM: 300_000, defaultM: 12_000 },
    smoothM: 100,
    maxGradePct: 30,
    maxStored: 4000,
    ftpFrac: 0.75,
    /** The free-ride commentator (words in src/fun/quipLines.ts). Times in seconds. */
    quips: {
      /** Never two remarks closer than this; once-a-ride ones (summit, halfway) may follow a little sooner. */
      gapS: 60,
      milestoneGapS: 12,
      /** Above this % of FTP only a word of encouragement, and only this often. */
      hardPct: 105,
      hardGapS: 90,
      /** Remarks about nothing in particular come about this far apart. */
      ambientS: 150,
      /** Share of roadside things that get a remark when one is allowed. */
      nearChance: 0.75,
      /** Sitting still this long earns one remark. */
      stoppedS: 20,
      /** "Off we go" after this much riding. */
      startS: 8,
      /** Routes shorter than these get no "1 km to go" or "halfway". */
      togoMinM: 2500,
      halfMinM: 4000,
      /** Gradients (%) that count as steep, a climb, flat and a descent; speeds (m/s) that count as fast and slow. */
      steepPct: 9,
      climbPct: 4,
      flatPct: 1.5,
      descentPct: -4,
      fastMs: 14,
      slowMs: 2.5,
      /** Below this % of FTP the rider is having a rest; "long ride" remarks start after this long. */
      easyPct: 45,
      longS: 3600,
      /** The summit only counts when it is this far above the start (m). */
      summitGainM: 100,
    },
    /** `?ghosts=N` dev riders: steady efforts spread over `ftp` (fractions of the rider's FTP), starting `gapM` apart. */
    ghosts: {
      names: [
        'Zeno',
        'Shazza',
        'Davo',
        'Macca',
        'Kylie the Unstoppable',
        'Nugget',
        'Robbo',
        'Jules',
      ],
      ftp: [0.6, 0.95],
      gapM: 15,
      cadence: 85,
    },
  },
  /** Segments and ghosts (free ride Phase F). */
  segments: {
    /** Segment ids carry the start rounded to this many metres, so a small pack rebuild keeps them. */
    idRoundM: 100,
    /** The sprint: this long, nowhere steeper than `flatPct` either way; the panel shows `leadM` before it. */
    sprint: { lenM: 300, flatPct: 2, leadM: 100 },
    /** A climb takes the name of a named peak or lookout within this far of its top (m). */
    poiM: 400,
    /** Every effort keeps its distance every `traceS` seconds: the pace that live splits and ghosts replay. */
    traceS: 5,
    /** A group-ride position jump bigger than this (m) is a late join, not riding: no segment starts or ends. */
    jumpM: 40,
    /** Efforts kept waiting for the server at most. */
    queueMax: 200,
    /** A ghost turns its cranks at this cadence. */
    ghostCadence: 85,
  },
  /** Route passport (Rider tab). */
  passport: {
    /** The map: the box of longitudes and latitudes drawn, the east-west squeeze and units per degree. */
    map: { west: 112.5, east: 154.5, north: 9.5, south: 44.5, squeeze: 0.89, scale: 11 },
    /** Route dots are kept at least this far apart (map units). */
    dotGap: 15,
    /** Metres climbed in total on one route for the three climbing badges (the last is an Everest). */
    vertTiers: [2000, 4424, 8848],
    /** Finishes of one route for the two repeat badges. */
    repeatTiers: [5, 20],
    /** Brisbane routes start within `km` of the city. */
    brisbane: { at: [153.03, -27.47], km: 25 },
    /** Routes within `km` of Brisbane are drawn `zoom` times larger in a box centred at `at` (map units) in the Coral Sea. */
    inset: { km: 30, zoom: 12, at: [374, 56] },
  },
  /** Weekly goals: finishing the featured route, and the rider's own climbing target. */
  weekly: {
    /** The target is `stretch` times the average of the last `weeks` weeks with any climbing, to the nearest `roundM`. */
    vert: { defaultM: 600, minM: 300, maxM: 6000, stretch: 1.1, roundM: 50, weeks: 4 },
  },
  /**
   * Group rides. `draft` and `band` mirror DRAFT_* and BAND_* in the server's config.py (the server decides; the
   * client predicts with the same numbers, and content/tests/road-vectors.json fails if they drift).
   */
  road: {
    /** Handicap effort share (HANDICAP_FTP_X and HANDICAP_SHARE on the server): the host steps it by `step`. */
    handicap: { share: 0.85, min: 0.6, max: 1, step: 0.05 },
    draft: {
      fullM: 1.5,
      decayM: 6,
      reachM: 30,
      minMs: 3,
      /** CdA saving per whole rider ahead, by the host's drafting level. */
      levels: {
        off: [0],
        realistic: [0, 0.25, 0.38, 0.47, 0.54, 0.6],
        strong: [0, 0.3, 0.5, 0.7, 0.85, 0.95],
      },
    },
    band: { max: 0.2, deadM: 15, fullM: 150 },
    /** Power, cadence and heart rate go to the server this often (s). */
    sendS: 0.5,
    /** My own rider: this share of the gap to the server's position is closed per second; past `snapM` it jumps. */
    correct: 0.6,
    snapM: 40,
    /** No tick for this long (s): the room is out of reach, so my rider rides on by itself until it is back. */
    staleS: 2,
    /** A rider is "caught" or "dropped" when the gap to them crosses `nearM` inwards or `farM` outwards. */
    nearM: 8,
    farM: 60,
    /** The saving is shown on the HUD from this many watts. */
    showW: 5,
    lapsMax: 20,
    /** Places on the road (the server's ROAD_MAX_RIDERS). */
    seats: 30,
    /** A race's bell banner (last lap, sprint, prime) stays up this long (s). */
    bannerS: 4,
    /** Picking a crit on a loop sets at least this many laps. */
    critLaps: 8,
    /** The home screen's Race card: a race on this route, with this many bots on the line. */
    race: { route: 'nundah-crit', bots: 11 },
    /** Courses that are layouts of one map: the lobby offers them as a Layout choice. */
    layouts: [
      [
        ['muzz-outer', 'Outer'],
        ['muzz-inner', 'Inner'],
      ],
    ] as [string, string][][],
  },
  /** A new rider's first-ride banner opens free ride on this route. */
  firstRoute: { id: 'mount-coot-tha-back', name: 'Mount Coot-tha' },
}
