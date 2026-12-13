import { CFG } from '../config'
import type { Profile } from '../core/curve'
import type { Difficulty, Game, Lobby, TrainerMode } from '../net/protocol'
import { FIRST_VIDEO, videoSource } from '../core/watchSync'
import { GAMES } from '../modes/crew/games'
import { campaignRow } from './campaignRow'
import { seat } from './lobbySeat'
import { TIER_NAME, TIERS, type Tier } from '../types'
import { settings } from '../core/settings'
import { h, seg } from './dom'
import { planGraph } from './planGraph'
import { mainWatts, minsLabel, planPicker, tagEls } from './planPicker'
import { repStepper } from './repStepper'
import { toast } from './toast'
import { trainerCheck } from './trainer'

const SEATS = 6

export interface LobbyCtx {
  profile: () => Profile
  status: HTMLElement
  setup(plan: string): void
  tier(t: Tier): void
  /** This rider's trainer mode: ERG, or virtual gears with ERG off. */
  erg(on: boolean): void
  /** Host: the whole ride on ERG, on gears, or each rider chooses. */
  trainers(mode: TrainerMode): void
  bots(n: number): void
  difficulty(level: Difficulty): void
  /** Host: Zombie Bus or Watch Party. */
  game(game: Game): void
  start(): void
  /** Host: this bus ride is the crew's next campaign leg. */
  campaign(on: boolean): void
  /** A guest says they are ready, or not. */
  ready(on: boolean): void
  leave(): void
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast('Link copied. Send it to the crew.', 'good')
  } catch {
    toast(text, 'info')
  }
}

/** The lobby page is built once; `update` patches it in place so scroll and focus survive. */
export function lobbyView(c: LobbyCtx) {
  const seats = h('div', { class: 'seats' })
  const code = h('div', { class: 'code-letters' })
  const run = h('section', { class: 'panel run' })
  const tierSeg = seg(
    TIERS.map((t) => [t, `${TIER_NAME[t]} · ${Math.round(CFG.tierFactor[t] * 100)}%`]),
    c.profile().tier,
    (t) => c.tier(t),
  )
  const tierNote = h('p', { class: 'dim' })
  const ergSeg = seg<'erg' | 'gears'>(
    [
      ['erg', 'ERG'],
      ['gears', 'Gears'],
    ],
    settings.busErg ? 'erg' : 'gears',
    (v) => c.erg(v === 'erg'),
  )
  const TRAINERS: [TrainerMode, string][] = [
    ['choose', 'Each rider'],
    ['erg', 'All ERG'],
    ['gears', 'All gears'],
  ]
  const trainSeg = seg(TRAINERS, 'choose', (v) => c.trainers(v), 'diff')
  const trainNote = h('span', { class: 'dim' })
  const trainRow = h('div', { class: 'bot-row' }, h('span', {}, '🚲 Trainers'), trainSeg, trainNote)
  const botN = h('b', {}, '0')
  const botBtn = (d: number, label: string) =>
    h(
      'button',
      { class: 'ghost', 'aria-label': `${label} bot`, onclick: () => c.bots(bots + d) },
      d < 0 ? '−' : '+',
    )
  const botLess = botBtn(-1, 'Fewer')
  const botMore = botBtn(1, 'More')
  const botRow = h(
    'div',
    { class: 'bot-row', hidden: true },
    h('span', {}, '🤖 Bots'),
    botLess,
    botN,
    botMore,
  )
  let bots = 0
  const DIFF: [Difficulty, string][] = [
    ['easy', 'Easy'],
    ['normal', 'Normal'],
    ['hard', 'Hard'],
    ['nightmare', 'Nightmare'],
  ]
  const diffSeg = seg(DIFF, 'normal', (v) => c.difficulty(v), 'diff')
  const diffNote = h('span', { class: 'dim' })
  const diffRow = h('div', { class: 'bot-row' }, h('span', {}, '💀 Horde'), diffSeg, diffNote)
  const mutRow = h('div', { class: 'bot-row mut-row' })
  const camp = campaignRow(c.campaign)
  let info = GAMES.bus
  const gameRow = h('div', { class: 'game-cards' })
  // Watch Party: a link pasted here goes on as the countdown starts.
  const firstNote = h('span', { class: 'dim' })
  const firstIn = h('input', {
    placeholder: 'Paste a YouTube link',
    value: sessionStorage.getItem(FIRST_VIDEO) ?? '',
    oninput: () => {
      const v = videoSource(firstIn.value)
      if (v) sessionStorage.setItem(FIRST_VIDEO, v)
      else sessionStorage.removeItem(FIRST_VIDEO)
      firstNote.textContent = !firstIn.value ? '' : v ? '✓' : 'Not a video link'
    },
  }) as HTMLInputElement
  const firstRow = h(
    'div',
    { class: 'bot-row first-video' },
    h('span', {}, '📺 First video'),
    firstIn,
    firstNote,
  )
  let pickerGame = ''
  const startSlot = h('div', { class: 'start-slot' })
  const pickerBox = h('section', { class: 'panel', hidden: true })
  let picker: ReturnType<typeof planPicker> | null = null
  let link = ''
  let runKey = ''

  const update = (l: Lobby) => {
    const me = c.profile()
    const isHost = l.host === me.id
    const mine = l.riders.find((r) => r.id === me.id)
    const tier = mine?.tier ?? me.tier
    const driver = l.riders.find((r) => r.id === l.host)?.name ?? 'the driver'
    const game = l.game ?? 'bus'
    info = GAMES[game]
    gameRow.replaceChildren(
      ...(isHost ? (Object.keys(GAMES) as Game[]) : [game]).map((g) =>
        h(
          'button',
          {
            class: `game-card${g === game ? ' on' : ''}`,
            disabled: !isHost,
            onclick: () => c.game(g),
          },
          h('span', { class: 'gc-icon' }, GAMES[g].icon),
          h('b', {}, GAMES[g].name),
        ),
      ),
    )
    diffRow.hidden = game === 'watch'
    firstRow.hidden = game !== 'watch'
    title.textContent = `${info.name} lobby`
    roof.textContent = info.name.toUpperCase()

    bots = l.riders.filter((r) => r.bot).length
    botN.textContent = String(bots)
    botRow.hidden = !isHost
    const trainers = l.trainers ?? 'choose'
    trainSeg.set(trainers)
    trainSeg.hidden = !isHost
    trainNote.textContent = isHost ? '' : TRAINERS.find(([t]) => t === trainers)![1]
    ergSeg.hidden = trainers !== 'choose'
    diffSeg.set(l.difficulty)
    mutRow.hidden = !l.mutator
    camp.update(l, isHost)
    if (l.mutator)
      mutRow.replaceChildren(
        h('span', {}, '🎲 This week'),
        h('b', {}, l.mutator.name),
        h('span', { class: 'dim' }, l.mutator.desc),
      )
    diffSeg.hidden = !isHost
    diffNote.textContent = isHost ? '' : DIFF.find(([d]) => d === l.difficulty)![1]
    botLess.disabled = bots === 0
    botMore.disabled = l.riders.length >= SEATS
    seats.replaceChildren(
      ...l.riders.map((r) => seat(me.id, r, l.host)),
      h(
        'div',
        { class: 'seat-slots' },
        ...Array.from({ length: SEATS - l.riders.length }, () => seat(me.id)),
      ),
    )
    link = `${location.origin}/?join=${l.code}`
    if (code.dataset.code !== l.code) {
      code.dataset.code = l.code
      code.replaceChildren(...[...l.code].map((ch) => h('span', {}, ch)))
    }
    tierSeg.set(tier)
    tierNote.textContent = `${mainWatts(l.plan, tier, me.ftp)} on the big block at ${me.ftp} W FTP.`

    const key = `${l.plan.id}|${l.plan.blocks.length}|${tier}|${isHost}|${game}`
    if (key !== runKey) {
      runKey = key
      run.replaceChildren(
        h('h2', { class: 'label' }, game === 'bus' ? 'The run' : 'Workout'),
        h(
          'div',
          { class: 'run-top' },
          h('h3', {}, l.plan.name),
          isHost ? repStepper(l.plan.id, c.setup) : '',
          h('span', { class: 'dur-big' }, minsLabel(l.plan.blocks)),
        ),
        h('div', { class: 'tags' }, ...tagEls(l.plan, { bus: game === 'bus' })),
        planGraph(l.plan.blocks, tier),
        h('p', { class: 'dim' }, l.plan.desc ?? ''),
      )
    }

    pickerBox.hidden = !isHost
    if (isHost) {
      if (!picker || pickerGame !== game) {
        pickerGame = game
        picker = planPicker({
          plan: l.plan.id.split('@')[0],
          game,
          onChange: c.setup,
        })
        pickerBox.replaceChildren(
          h('h2', { class: 'label' }, game === 'bus' ? 'Choose the run' : 'Choose the workout'),
          picker,
        )
      } else picker.set(l.plan.id.split('@')[0])
    }

    const guests = l.riders.filter((r) => r.id !== l.host)
    const set = guests.filter((r) => r.ready).length
    startSlot.replaceChildren(
      isHost
        ? h(
            'button',
            { class: 'primary mega-go', onclick: c.start },
            info.start,
            guests.length ? h('small', {}, ` · ${set} of ${guests.length} ready`) : '',
          )
        : h(
            'div',
            { class: 'waiting' },
            h(
              'button',
              { class: mine?.ready ? 'ghost' : 'primary', onclick: () => c.ready(!mine?.ready) },
              mine?.ready ? '✓ Ready (tap to undo)' : "I'm ready",
            ),
            h('i', { class: 'spin' }),
            `Waiting for ${driver} to start…`,
          ),
    )
  }

  const title = h('span', {}, 'Bus lobby')
  const roof = h('span', {}, 'ZOMBIE BUS')
  const effort = h(
    'section',
    { class: 'panel' },
    h('h2', { class: 'label' }, 'Your effort'),
    tierSeg,
    tierNote,
    ergSeg,
  )
  const el = h(
    'div',
    { class: 'lobby page' },
    // Everything a host or guest acts on sits in one bar at the top: the game, the code to share, Start and Leave.
    h(
      'div',
      { class: 'lobby-bar' },
      h('h1', {}, title, ' ', c.status),
      h(
        'div',
        { class: 'lb-code' },
        h('span', { class: 'label' }, 'Code'),
        code,
        h('button', { class: 'copy', onclick: () => copy(link) }, 'Copy invite link'),
      ),
      startSlot,
      h('button', { class: 'ghost leave', onclick: c.leave }, 'Leave'),
    ),
    h(
      'div',
      { class: 'lobby-cols' },
      h(
        'div',
        {},
        h(
          'section',
          { class: 'bus' },
          h('div', { class: 'bus-roof' }, roof),
          seats,
          botRow,
          gameRow,
          firstRow,
          diffRow,
          trainRow,
          mutRow,
          camp.root,
          h('div', { class: 'bus-floor' }, h('i', {}), h('i', {})),
        ),
      ),
      h(
        'div',
        {},
        run,
        effort,
        h('section', { class: 'panel' }, h('h2', { class: 'label' }, 'Trainer'), trainerCheck()),
      ),
    ),
    pickerBox,
  )
  return Object.assign(el, { update })
}
