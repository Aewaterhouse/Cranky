import { keyHint } from '../../core/keys'
import { holdBack } from '../../ui/back'
import { CFG } from '../../config'
import { busScore } from '../../core/hud'
import { saveSettings, settings } from '../../core/settings'
import type { Profile } from '../../core/curve'
import { frameAt, planTotal } from '../../core/plan'
import { saveProfile } from '../../core/profile'
import { RideRecorder } from '../../core/ride'
import { busKey, clearSnap, loadSnap, saveSnap, type BusSnap } from '../../core/snapshot'
import { ClockSync } from '../../net/clockSync'
import { currentHr } from '../../trainer/heartRate'
import type { Lobby, Tick } from '../../net/protocol'
import type { WsClient } from '../../net/wsClient'
import { World, debugPanel } from '../../scene/world'
import type { Mood } from '../../scene/params'
import { mood as moodAudio, SFX, stopAudio } from '../../ui/audio'
import { h, show } from '../../ui/dom'
import { makeHud } from '../../ui/hud'
import type { Trainer } from '../../types'
import { howTo } from '../crew/howTo'
import { FIRST_VIDEO } from '../../core/watchSync'
import { videoStage } from '../../scene/videoStage'
import { makeWatchPanel } from '../../ui/hudWatch'
import { RideController } from '../rideController'
import { busGears } from './busGears'
import { camButton, camKey } from '../../ui/camButton'
import { VIEW_NAMES } from '../../scene/camVis'
import { busErgOn } from '../../core/gears'
import { totalMass } from '../../core/physics'
import { onClickShift } from '../../trainer/zwiftClick'

const FX_SOUND: Record<string, () => void> = {
  hit: SFX.hit,
  grab: SFX.grab,
  shake: SFX.shake,
  smash: SFX.MEGA,
  crash: SFX.hit,
  hauled: SFX.clink,
  tune: SFX.GREAT,
  fell: SFX.FAIL,
  drop: SFX.clink,
  airstrike: SFX.GREAT,
  gunship: SFX.MEGA,
}

/** Zombie Bus ride view driven by server ticks. */
export function startBusRide(
  lobby0: Lobby,
  profile: Profile,
  trainer: Trainer,
  net: WsClient,
  leave: () => void,
) {
  const stage = h('div', { class: 'stage' })
  show(stage)
  holdBack()
  if (location.search.includes('debug')) debugPanel()
  let l = lobby0
  // A watch party shows the room's video in place of the road.
  const watch = l.game === 'watch'
  const act = (k: string, v: string) => net.send({ t: 'act', k, v })
  const video = watch
    ? videoStage(
        stage,
        (t) => hud.toast(t),
        (vid, t) => act('title', `${vid}\t${t}`.slice(0, 300)),
      )
    : null
  const world = watch ? null : new World(stage)
  const plan = l.plan
  const total = planTotal(plan.blocks)
  const key = busKey(profile.id, l.code)
  const saved = loadSnap<BusSnap>(key)
  const ride = new RideController(
    trainer,
    profile,
    plan,
    undefined,
    undefined,
    saved?.planId === plan.id ? RideRecorder.fromJSON(saved.rec) : undefined,
  )
  const isHost = () => l.host === profile.id
  const looks = () => Object.fromEntries(l.riders.map((r) => [r.id, r.look]))
  let lk = looks()
  // Non-ERG riding: virtual gears, the trainer gets a gradient; targets still score. All writes stay in ergController.
  const ergOn = () => busErgOn(l.trainers, settings.busErg)
  const gears = busGears(ride.erg, totalMass(profile.weightKg), ergOn)
  const applyErg = () => (ergOn() ? ride.erg.setErg() : gears.send(ride.live.cadence, true))
  const hud = makeHud(
    (t) => {
      profile.tier = t
      saveProfile(profile)
      net.send({ t: 'tier', tier: t })
    },
    () => {
      if (isHost() && confirm('End the ride for everyone?')) net.send({ t: 'end' })
      else if (!isHost() && confirm(watch ? 'Leave?' : 'Leave the bus?')) leave()
    },
    {
      erg: {
        on: ergOn,
        toggle: () => {
          if (l.trainers && l.trainers !== 'choose')
            return hud.toast(
              `The driver has everyone on ${l.trainers === 'erg' ? 'ERG' : 'gears'} this ride`,
            )
          saveSettings({ busErg: !settings.busErg })
          net.send({ t: 'erg', on: settings.busErg })
          applyErg()
          hud.toast(
            settings.busErg
              ? 'ERG on: the trainer holds your target'
              : `ERG off: shift to hold the target. ${keyHint('gearUp')} harder, ${keyHint('gearDown')} easier`,
          )
        },
        shift: (d) => gears.shift(d, ride.live.cadence),
        strength: (d) => gears.strength(d, ride.live.cadence),
        tile: gears.tile,
        slider: gears.slider,
      },
      plan,
      tier: profile.tier,
      rec: ride.rec,
      meId: profile.id,
      weightKg: profile.weightKg,
      quitLabel: () => (isHost() ? 'End ride' : watch ? 'Leave' : 'Leave the bus'),
      onAct: act,
      ...(watch
        ? {
            game: 'watch' as const,
            panel: makeWatchPanel(act, isHost),
            emojis: ['😂', '🔥', '😱', '👏', '🥵', '💀'],
          }
        : {}),
    },
  )
  hud.setTier(profile.tier)
  stage.append(hud.root)
  // How to play, during the countdown.
  const how = howTo(l.game)
  stage.append(how.el)
  // C or the camera button: the next camera view (Chase, High, Rear, Side).
  const cycleView = () => {
    const v = world?.cycleView()
    if (v) hud.toast(`Camera: ${VIEW_NAMES[v]}`)
  }
  if (world) hud.root.querySelector('.dock-l')?.append(camButton(cycleView))
  const offCam = camKey(() => hud.root.isConnected, cycleView)
  ride.onSprint = (r) => {
    SFX[r.grade]()
    hud.sprint(r)
    net.send({ t: 'sprint', ...r })
  }
  ride.onTrainerStatus = (s) =>
    hud.banner(
      s === 'connected' ? 'Trainer reconnected' : 'Trainer disconnected, reconnecting…',
      4000,
    )
  ride.start()
  if (!ergOn()) applyErg()
  const offClick = onClickShift((d) => !ergOn() && gears.shift(d, ride.live.cadence))
  const sender = setInterval(() => {
    const v = ride.live
    gears.send(v.cadence)
    const hr = currentHr()
    net.send({
      t: 'data',
      p: v.power,
      w: Math.round(v.avg),
      cad: v.cadence,
      s: busScore(ride.frame, v.c),
      hr,
      hrp: hr && profile.maxHr ? Math.round((hr / profile.maxHr) * 100) / 100 : null,
      ...(ride.noteSim() ? { sim: true } : {}),
    })
  }, 1000 / CFG.net.sendHz)
  const saver = setInterval(
    () => ride.rec.power.length && saveSnap(key, { planId: plan.id, rec: ride.rec }),
    CFG.recovery.saveMs,
  )
  // Block changes are scheduled off a local estimate of the server clock, not the 2 Hz tick.
  const clock = new ClockSync()
  let running = false
  const localFrame = () => {
    const el = running ? clock.now(performance.now()) : null
    return el === null ? null : frameAt(plan.blocks, el, profile.tier, profile.ftp)
  }
  // Lost the room: ERG holds the last target for a grace, then eases to 50% FTP until the ticks come back.
  let eased = false
  const scheduler = setInterval(() => {
    const f = localFrame()
    if (f) return void ride.setFrame(f)
    const away = net.downAt !== null && performance.now() - net.downAt > CFG.net.ergGraceS * 1000
    if (!away || eased || !ride.frame?.tgt) return
    eased = true
    ride.setFrame({ ...ride.frame, tgt: Math.round(profile.ftp * CFG.erg.failsafePct) })
    hud.toast('No connection: easing to 50% FTP')
  }, 1000 / CFG.clock.hz)
  let lastI = -2
  let lastEv = ''
  let lastCount = 0
  let held = false
  let duck = false // the last seconds before a change of target: a watch party dips its video

  function tick(m: Tick) {
    // A watch party's first video, pasted in the lobby, goes on as the countdown starts.
    const first = watch && sessionStorage.getItem(FIRST_VIDEO)
    if (first) {
      sessionStorage.removeItem(FIRST_VIDEO)
      act('add', first)
    }
    const me = m.riders[profile.id]
    if (me && me.tier !== profile.tier) {
      profile.tier = me.tier
      hud.setTier(me.tier)
      saveProfile(profile)
    }
    clock.tick(m.el, performance.now())
    eased = false
    running = m.i >= 0 && !m.hold
    if (running) how.show(false)
    if (!!m.hold !== held)
      hud.banner((held = !!m.hold) ? '⏸ Paused by the driver' : '▶ Back on', 2500)
    if (m.i < 0) {
      hud.countdown(Math.ceil(-m.el), ride.live)
      how.show(true)
      ride.setFrame(null)
    } else {
      const f = localFrame() ?? frameAt(plan.blocks, m.el, profile.tier, profile.ftp)
      if (f) {
        if (f.i === m.i) f.tgt = me?.tgt ?? f.tgt
        ride.setFrame(f)
        duck = !!f.next && f.next.in <= CFG.watch.duckS
        hud.frame(f, ride.live, total, m.ev)
        const count = f.next?.type === 'sprint' ? Math.ceil(f.next.in) : 0
        if (count !== lastCount && count > 0 && count <= 3) SFX.countdown()
        lastCount = count
      }
      if (m.i !== lastI) {
        SFX.block()
      }
    }
    lastI = m.i
    if (m.ev !== lastEv && !watch) moodAudio((lastEv = m.ev))
    video?.update(m.game, m.el, duck)
    for (const fx of m.fx) {
      if (!world) break
      FX_SOUND[fx.k]?.()
      if (fx.k === 'hit' || fx.k === 'crash') world.fx('hit')
      if (fx.k === 'smash' || fx.k === 'crash') world.fx('smash')
      if (fx.k === 'shake') world.fx('shake')
      if (fx.k === 'drop' || fx.k === 'airstrike') world.fx(fx.k)
      if (fx.k === 'slowmo') {
        world.fx('slowmo')
        world.fx('shake')
      }
    }
    const b = m.bus
    const calm = m.i < 0 || m.ev in { warmup: 1, cooldown: 1 }
    if (world)
      world.state = {
        speed: b.speed,
        gap: b.gap,
        armour: b.armour,
        weather: b.weather,
        boss: b.boss,
        zed: b.zed,
        mood: (calm ? 'drill' : m.ev) as Mood,
        roadblock: b.rb,
        trophies: l.trophies,
        gunship: b.gunship,
        riders: Object.entries(m.riders).map(([id, r]) => ({
          id,
          me: id === profile.id,
          name: r.name,
          c: r.s,
          st: r.st,
          cadence: r.cad,
          look: lk[id],
          hr: r.hr,
          hrp: r.hrp,
          effort: r.tgt ? r.w / r.tgt : r.w > 0 ? 1 : 0,
        })),
      }
    hud.tick(m)
  }

  const cleanup = async () => {
    offClick()
    offCam()
    clearInterval(sender)
    clearInterval(saver)
    clearInterval(scheduler)
    running = false
    clearSnap(key)
    stopAudio()
    await ride.stop()
    world?.dispose()
    video?.dispose()
  }
  return {
    tick,
    toast: (t: string) => hud.toast(t),
    lobby(m: Lobby) {
      l = m
      lk = looks()
    },
    async finish() {
      let postcard = ''
      try {
        postcard = world?.snapshot() ?? ''
      } catch {
        /* no snapshot */
      }
      await cleanup()
      return { summary: ride.rec.summary(), postcard }
    },
    abort: () => void cleanup(),
  }
}
export type BusRide = ReturnType<typeof startBusRide>
