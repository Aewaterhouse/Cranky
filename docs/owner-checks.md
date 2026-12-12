# Checks only the owner can do

Everything below was built and tested against the simulated trainer only. Tick these off on real hardware; note anything odd in `docs/status.md`.

## Trainer (Bluetooth)
- [ ] ERG still feels responsive after the reply-handling change: run a workout with a few target changes.
- [ ] Switch the trainer off for 10 s mid-interval. The pill should go amber "Reconnecting…", power should read 0, and a banner should show. Switch it back on: ERG should return to the current target within about 5 s and the ride should carry on.
- [ ] Walk out of Bluetooth range for 30 s and come back. It should reconnect by itself.
- [ ] Open another app that grabs the trainer mid-ride. Cranky should retry, then fail clearly and release after repeated failures.

## Solo modes
- [ ] Resistance mode (the riskiest one): switch to Resistance in the solo player. Does the trainer accept it, and does 0 to 100% feel sensible? If not, the scale in `client/src/config.ts` (`ftms.resMax`) needs changing.
- [ ] Slope mode: change the gradient and check the resistance follows. Switch ERG → Resistance → Slope → ERG and make sure the trainer never gets stuck.
- [ ] Ramp test: does ERG follow the one-minute steps, and do "I'm done" and the automatic stop feel right?
- [ ] 20-minute test: is the free-ride section rideable with ERG off?
- [ ] "+5 min" and "+1 min": do the ERG transitions feel smooth?

## Heart-rate strap
- [ ] Pair a strap from the trainer window ("Heart rate (optional)"). The bpm should show in the pill, the solo player, the game cockpit and the results.
- [ ] Trainer and strap connected together for a whole ride without dropouts.
- [ ] Set Max HR on the Rider tab and check the HR tile's zone colours look sensible.

## Zwift Click and virtual gears
The Click needs firmware 1.1.0 or later (1.0.0 ignores the RideOn handshake). Update in Zwift Companion: More > Equipment > Zwift Click > Update Firmware. On 1.1.0 the handshake write with response fails, so the driver must keep writing without response.

- [x] Open `/spike.html`, press "Pair Zwift Click" and press each button. Each press should show UP or DOWN once (not on release). Copy the `[Click]` console lines into `docs/testing.md` if anything looks off.
- [ ] **Click v2 (left puck), built from the public bikecontrol source and never run on a real one.** Open `/spike.html`, press "Pair Zwift Click", pick the left puck and press up, down, left, right and the minus button: up and right should show UP, the other three DOWN, once each. Keep pressing for five minutes: if presses stop arriving or the puck keeps restarting, copy the `[Click]` console lines into `docs/testing.md` (the part of the reference that keeps a v2 awake without Zwift is not public, so this is the likely failure).
- [ ] Pair the Click from the trainer window ("Zwift Click (optional)"); the readout should say connected. Switch the Click off and on: it should reconnect.
- [ ] Free ride on a flat bit: gear 12 should feel about like the real bike in the 34T ring. Shift up and down with the Click and with `Z` / `X`; it should get harder and easier within a couple of seconds, and the GEAR tile should flash and show the new gear and the trainer gradient. Tune Shift strength until a shift feels like a real one.
- [ ] Solo Slope mode: same check. ERG mode: Click changes intensity by 1%. Resistance mode: Click steps the level.
- [ ] Set your real chainring under Settings if it is not 34T.

## Foundation plan 2.6: gear lag and direct gears (JetBlack Victory + Zwift Click)
Stage 2 stops here until this is done. Use Chrome on the computer you ride with, the latest build, and the trainer on its usual firmware (note the version in the JetBlack app). Close Zwift, MyWhoosh and the JetBlack app first so nothing else holds the trainer. Paste everything you copy below into `docs/testing.md` under a dated "2.6" heading.

**A. Gear log (today's gears, measured)**
1. Open `/spike.html`. Press **Connect FTMS** and pick the Victory. The top line should read "Connected" and show your power and cadence while you pedal.
2. Press **Pair Zwift Click** and pick the Click. Press each button once; the Click test should show UP or DOWN.
3. In the **Gear log**, pedal steadily at about 85–90 rpm on the small ring you normally use. Hold the cadence still for the whole test.
4. Shift up once with the Click every 5 s, ten times, then down ten times. Wait for each row's "Power moved" to show a time before the next shift.
5. Do the same ten up and ten down with the keyboard (↑ / ↓) to compare.
6. Write down the two medians at the top: "median ack" (how long the trainer took to accept each gradient) and "median until power moves 15 W" (how long until you would feel it). Note any row that says "no move".
7. Press **Copy log** and paste it into `docs/testing.md`.
8. Say how it felt: does a shift arrive about when you press, or still late? Does the resistance wander between shifts at a steady cadence (it should not now)?

**B. Direct gears (experimental; can upset ERG until you reset)**
9. Reload `/spike.html` so the gear log starts clean. Don't connect FTMS this time.
10. In **Direct gears (experimental)** press **Start direct gears** and pick the Victory. If Chrome lists two entries, pick the one called Victory. The byte log should show "Zwift service …", the RideOn write and a reply line starting `52 69 64 65 4f 6e`. If it says "No Zwift service on this trainer", stop here: copy the bytes and report that.
11. Pedal at about 85 rpm. The panel should show power and cadence from the trainer (`riding` lines in the log).
12. Press **Harder ▲** five times, about 5 s apart, then **Easier ▼** ten times, then **Harder ▲** five times. After each press, note whether the resistance changes and roughly how quickly (instant, about 1 s, several seconds, never). Each press should log a `gear N` line and a `reply: 3c …` line.
13. Press **Check FTMS still answers**. Note whether an `ftms: 80 00 01` line comes back (it still works) or nothing does (Zwift mode has locked FTMS out).
14. Press **Back to normal**. The log should say "Disconnected".
15. Press **Connect FTMS**, then **Set ERG** at 150 W, and pedal. The Victory must hold 150 W. If it doesn't, power-cycle the trainer and say so in your report.
16. Press **Copy bytes** (the log keeps everything from step 10 on) and paste it into `docs/testing.md`.

**C. Report back**
17. In a few lines: the two medians from step 6; whether direct gears changed resistance at all, and how fast compared with the gear log; whether FTMS still answered in step 13; whether ERG came back in step 15 without a power cycle. Direct gears go into rides (2.7) only after this.

## Crash recovery
- [ ] Refresh the page mid solo workout. The home screen should offer "Resume your workout?"; resuming should pick up at the same point with the earlier minutes still in the results.
- [ ] Refresh mid bus ride with at least one other rider aboard. "Rejoin bus" should put you back on with your stats intact.

## Group ride
- [ ] First real crew ride: do block changes and over-under steps land on time for everyone?
- [ ] Restart the server mid-ride (`scripts/run.sh`). Riders should reconnect and the ride should resume where it stopped.
- [ ] Tune the game numbers afterwards (horde speed, damage, fell-off threshold). They live in `server/src/zombie_bus_server/config.py`.

## Devices and extras
- [ ] iPad with Bluefy: does pairing and ERG work at all?
- [ ] Install the app from Chrome's address bar ("Install Cranky") and try a solo ride with the network off.
- [ ] Download a `.fit` from a results screen and upload it to Strava or Garmin by hand.
- [ ] Discord: create a channel webhook, start the server with `ZB_DISCORD_WEBHOOK=<url>`, finish a bus ride and check the message arrives.
- [ ] Import one of your own `.zwo` workouts in the solo picker.

## Free ride, Phases A to G: what only you can check

Everything in free ride was built on a PC with no graphics driver, no speakers, no trainer and no phone: it was judged from still screenshots of a software renderer and from unit tests. This is the list of what that cannot tell us. Use a throwaway database if you do not want test rides in your history (`ZB_DB=/tmp/x.db scripts/run.sh`).

### Looks (a real screen)
- [ ] Ride three different routes (a mountain, the coast, the Nundah crit). Is the low-poly style right? Trees, buildings, signs and the road: anything ugly, floating, buried or see-through?
- [ ] Stacked hairpins (Ben Lomond) and a true out-and-back: cracks between terrain strips, or the road folded on itself?
- [ ] The skies: ride at dawn, midday, dusk and in a shower (`/route-dev.html?mood=...` shows each). Too dark, too pink, fog too close?
- [ ] The jokes: are the signs, chalk and roadside oddities readable at riding speed, and funny more than once?
- [ ] Ghost riders: pale and see-through enough to tell from a real rider, solid enough to see?
- [ ] The HUD at your usual distance from the screen. Try Settings, In-ride display size (also in the ride menu).
- [ ] Colour-blind colours (Settings): are the gradient colours of the strip and climb panel easy to tell apart?
- [ ] The pre-ride flyover: does it show a stretch worth showing on your favourite routes, and is 7 s right?
- [ ] Summit and finish: confetti, the turn of the camera, the stats card. Festive or annoying? Does the card cover the rider for too long?
- [ ] Save a postcard from the results. Would you post it in the group chat?

### Motion comfort
- [ ] A fast descent with the normal camera: shake, lean and the widening view. If it is too much, is Calm camera enough?
- [ ] The turn of the camera at a summit while you are still pedalling: disorienting?
- [ ] Reduced motion (Settings, or your device's own setting): no flyover, no turn, no confetti, no shake.
- [ ] Camera distance Near, Standard and Far: which should be the default?

### Sound (speakers or headphones)
- [ ] Freehub, wind, tyres and the gear clunk: believable, or irritating after ten minutes?
- [ ] Birds, cicadas, surf, gulls, mountain wind, traffic: do they suit the place, and how loud against the bike?
- [ ] The lap bell, the PR jingles and the summit and finish jingles: levels against everything else.
- [ ] The commentator and announcer voice: does the device have a decent Australian voice, and is it too chatty?
- [ ] Set the three Sound mix sliders where you like them and tell me; the defaults (all at full) are a guess.

### Trainer feel (a real trainer)
- [ ] The gradient look-ahead: does the resistance change as the road tips up, not after? Try a sharp ramp and a crest.
- [ ] Trainer difficulty 50% against 100% on a steep climb; virtual gears with the Click and with Z / X.
- [ ] Bends: the speed limit into a hairpin on a descent. Fair, or does it feel like the brakes are on?
- [ ] Wind (Settings, off by default): does a headwind feel like one?
- [ ] Auto-pause: stop pedalling, start again. Does a coasting descent stay un-paused?
- [ ] The 6 s hold at the finish line: does the trainer ease off sensibly while the confetti falls?
- [ ] A long ride (an hour or more): any stalls, a HUD that stops updating, sound that drifts or cuts out?

### Riding together (two devices)
- [ ] A group ride with a mate on a second device and a bot or two: countdown, flyover finishing before the start, positions agreeing on both screens, no rider jumping about.
- [ ] Drafting: sit on a wheel and watch the watts saved; does it feel worth doing? Keep-together: does the tow feel fair?
- [ ] Finish: the finish moment, then the results with the podium on both devices.
- [ ] The 9 s stall an earlier agent saw in a headless solo ride: watch for the ride freezing for several seconds.
- [ ] The TV view (`?watch=CODE`) on a telly while two of you ride.

### Coming back (segments, ghosts, boards)
- [ ] Ride a climb twice: the live split against your PR should agree with the ghost up the road.
- [ ] Leaderboards from the setup screen and the Passport, by time and by W/kg, with two real riders.
- [ ] Download a .fit from a free ride and upload it to Strava: does the map show, and distance, climbing and laps?
- [ ] Passport map: are the dots in the right places, and does Australia look like Australia?

### Frame rate (real devices)
- [ ] Add `?perf=1` to the address on a ride and read the overlay on: the PC you ride on, a laptop, a tablet, a phone. Write down average fps, 1% low and the level Auto settles at for Coot-tha, the Nundah crit and Mondo. (All the numbers in `docs/decisions.md` are from a software renderer.)
- [ ] Does Auto settle within a few seconds, and does the picture at the level it picks look acceptable? Is Low power still a ride worth looking at?
- [ ] Chunk builds: any visible hitch every 200 m?
- [ ] Optional: install the NVIDIA driver on the dev PC (`sudo ubuntu-drivers install`) so screenshots and numbers mean something.

### Phone and tablet
- [ ] A phone held sideways: setup, lobby, ride, results, passport, leaderboards. Anything cut off, under the notch, or too small to tap?
- [ ] A phone held upright during a ride: usable, with the hint to turn it?
- [ ] A tablet (iPad with Bluefy if that is how it pairs): the same screens, and does the ride HUD suit the size?
- [ ] Units set to imperial for a ride, if any of the crew think in miles.

### Offline
- [ ] Install the app, press "Save for offline" on a route, switch to aeroplane mode, ride it. Finish, come back online, log in: the ride should be in History once and its segment times on the boards.

## Ride notes plan (2026-11-14)
- [ ] Trainers: the orange trainer shows under every rider on the bus, on the TV view and in free ride on a real screen. Say if riding outside on a trainer in free ride is wanted or should be a skin only.
- [ ] Gears: ride free ride or Slope mode at the default 150% shift strength and say whether each click feels right (answer in `docs/questions.md`).
- [ ] Shift strength mid-ride: on a real screen and an iPad, the gear chip shows the strength and tapping it opens the menu with the slider; `;` and `'` step it with a keyboard.
- [ ] Servo stop: on a bus ride, the bus pulls into the servo, stays parked for the stop, then drives off; nothing slides along with the bus.
- [ ] Downloads in Bluefy on the iPad: on the results screen and in History, tap Download .fit, Export JSON and Save postcard. A sheet appears; Save should bring up iOS Save / Share (or open the file), the postcard picture can be pressed and held, and Copy link pasted into Safari downloads it. Say which of these works.
- [ ] Old bus rides on Railway: after the next deploy, open a bus ride from before 2026-11-14 in History and tap Save postcard. It should be the Zombie Bus card with that ride's score; a plain card means the ladder had no matching row.
- [ ] Backups on Railway: a day after deploying, `ls /data/backups` in a Railway shell shows a new `cranky-*.db` from about 17:00 UTC. Optionally try the restore steps in the README on a copy.
- [ ] Bus countdown: on a bus ride, the "Next: … W" chip and 5-4-3-2-1 with a beep show before each target change, and 5 s is enough to get onto the new watts in ERG and without.
- [ ] Horde and mirror: on a bus ride in ERG, the horde is in the rear-view mirror all ride and comes into the main view when the crew slips; the mirror does not cover the event header, the Next chip or the countdown on the big screen or the iPad, and the frame rate holds up.
- [ ] Difficulty: ride Normal in ERG and say whether the crew was close to failing by the end; then Hard, and whether the air strikes and gunships felt like the only way through.
- [ ] Fallen riders: on a bus ride, when someone falls off, the red banner shows, everyone else's target goes up 5% (ERG follows), the crew list shows each share % and the 💪 carrier, and the extra feels fair. Answer in `docs/questions.md`.
- [ ] Cables on the bus: visible from the chase camera on a real screen, brighter when riding hard, dark when someone falls off.
- [ ] Bus on gears: pick Gears in the lobby, ride a bus with ERG off on a real trainer. Shifting with the Click (or Z X) should let you hold the target at a normal cadence; say if the 2% base road feels right.
- [ ] Wind noise: ride a free-ride descent over 50 km/h with sound on; the wind should be a steady rush, not overpowering, and not keep rising.
- [ ] Descent camera: on a fast free-ride descent the camera should shake and lean into bends noticeably but not make you seasick (iPad and big screen).
- [ ] Drafting on the trainer: in a group ride with bots on Strong, sit on a wheel at speed; the trainer should get noticeably easier (and harder again when you pull out). Try Realistic and Off too.

## Camera on an iPad
- [ ] One-finger drag on the 3D picture turns the camera round the bus (and the rider in free ride); dragging on a HUD panel, the map or a slider does not.
- [ ] Pinch zooms in and out and stops at the limits; the camera never goes under the road or inside the bus.
- [ ] Double tap snaps straight back; leave it alone for 8 s and it eases back by itself.
- [ ] The 🎥 button cycles Chase, High, Rear and Side, and the choice is still there next ride.
- [ ] An air strike or supply drop shot can be skipped with a tap, and the power panel stays readable through it.
- [ ] Free ride photo mode: pause, 📷 Photo mode, two-finger drag pans, pinch zooms, "Use as postcard", then Done; the postcard at the end is that frame and the ride carries on.

## Crew cards on an iPad
- [ ] Tap a crew card: it opens with Now and This ride; tap it again and it closes. The camera does not move when you tap or drag on the cards.
- [ ] Open all (the button at the top of the column): the column scrolls with a finger when it runs past the bottom, and the scroll stays inside the column.
- [ ] With every card open, nothing covers the power panel (top left), the clock (top centre) or the bus panel and plan strip (bottom).
- [ ] Leave and rejoin a ride: the cards you had open are open again.
- [ ] On a rider with no weight set, W/kg shows "–" and your own card says "Add your weight in Rider → Profile".

## Strava
- [ ] On strava.com/settings/api, the app's Authorization Callback Domain is `www.cranky.life` (the host of `PUBLIC_URL`).
- [ ] Connect from Safari on the iPad: Rider → Profile → Connect with Strava, approve, and you land back on Profile with "Strava connected" and your Strava name.
- [ ] Connect from a laptop (another rider, or after Disconnect): the same.
- [ ] In Bluefy, Settings carries the note about connecting from Safari or a laptop; after connecting in Safari, a ride finished in Bluefy still uploads.
- [ ] Ride a short Zombie Bus (over 30 s): within a minute it is on Strava as a Virtual Ride titled "🧟 Zombie Bus · <plan> · survived with a … m gap" (or caught), with the score, crew, awards and your NP, time on target and share in the description.
- [ ] The postcard link at the end of that description previews as the postcard picture (paste it into Messages or Discord) and opens the postcard page.
- [ ] "Save postcard for Strava" on the results screen gives the picture to add to the activity in the Strava app.
- [ ] History shows the ride tagged "Strava"; opening it gives View on Strava, which opens the activity.
- [ ] Retry: revoke Cranky on strava.com (Settings → My Apps), then ride again: within a few minutes History shows the ride as "Strava: retry", with the reason in the ride. In Cranky, Disconnect and Connect with Strava again, open the ride and tap Retry: it uploads.
- [ ] An older ride (from before connecting) shows Upload to Strava in History, and uploads.
- [ ] Disconnect in Settings: Cranky disappears from strava.com → Settings → My Apps.

## intervals.icu
Nothing to register or set on Railway: each rider pastes their own API key.
- [ ] Rider → Profile → intervals.icu: "Your API key" opens intervals.icu Settings; under Developer Settings, copy the API key (generate one if there is none), paste it and tap Connect: it says "Connected as <your name>".
- [ ] A wrong key says "intervals.icu didn't accept that key".
- [ ] "Use my intervals.icu FTP and weight" fills FTP and Weight with intervals.icu's (the indoor FTP if you set one there).
- [ ] Ride over 30 s: within a minute it is on intervals.icu as a Virtual Ride with the same title and description as on Strava, with power, HR, cadence (and the map and laps on a free ride).
- [ ] History tags the ride "intervals.icu"; the ride shows View on intervals.icu, which opens the activity.
- [ ] With Strava connected too, the results screen says "Posting to Strava and intervals.icu in 60 s"; Don't post keeps it off both.
- [ ] An older ride shows Upload to intervals.icu and uploads. If intervals.icu already has it (synced from Strava or Garmin), check whether you get a duplicate: intervals.icu de-dupes identical files only.
- [ ] Put a structured ride on today in your intervals.icu calendar (a workout with power steps). Within five minutes the Ride tab and Solo workout show "intervals.icu · <name> · <n> min · Ride it"; the length and the steps in the ride match the calendar (try one with a ramp, repeats and a %FTP range). Ride it, and the upload matches the planned workout on intervals.icu.
- [ ] A run, a ride with no steps, or nothing planned today: no row.
- [ ] Regenerate the API key on intervals.icu, ride again: History shows "intervals.icu: retry"; Connect again with the new key and Retry uploads it.

## Rider bodies on an iPad (Bluefy) and a phone
- [ ] Rider → Body opens with your rider pedalling. One finger on the preview turns them; two fingers pinch to zoom; the page doesn't scroll or zoom while you do.
- [ ] Every tab (Body, Skin, Hair, Face, Fun) works with a finger: sliders drag smoothly and the rider changes as you drag; pickers and colour dots are easy to hit.
- [ ] Skin, Hair and Face move the preview in on the head; Body moves it back out. "Helmet on" off shows the hair.
- [ ] Randomise and a preset change everything at once; Undo steps back; Reset gives your original rider; nothing sticks until Save.
- [ ] Save, then start a bus with a mate: each of you sees the other's body on the roof, and the TV view shows both. The same in a group free ride.
- [ ] Huge calves, a keg belly and a giraffe neck still pedal properly, and fall off and run properly, on the bus.
- [ ] With six riders on the bus the ride is as smooth as before on the iPad.
- [ ] On a phone the Rider tabs scroll sideways to reach Body and Settings, and the preview stays at the top while you scroll the options.
- [ ] A mate on an old tab (not reloaded) still joins and rides; they just see default bodies.

## New games and bus rules, 2026-11-15 (only bots have ridden them)
- [ ] Zombie Bus with a mate: the servo stop shows a "Which way next?" card; the most votes wins as the stop closes.
- [ ] Your crew role shows in the bus panel (driver, gunner, mechanic, lookout) and fires when you hold its cue; a role call-out every 90 s or so is fun, not noise.
- [ ] Rolling turns: "take the front" every minute feels right, or is it too chatty?
- [ ] The weather: rain, dust (the gap reads "?? m" and the mirror goes) and a night run all look right on the iPad.
- [ ] A boss at the end: the road train, giant or bridge shows behind the bus and the health bar empties as you ride on target.
- [ ] The 📯 horn honks, and the emoji float up for everyone; a rider who has fallen off can still heckle.
- [ ] A campaign ride: tick Campaign in the lobby, finish, then the next ride starts on the carried armour at the next town.
- [ ] Handicap race on a route with mates of different FTPs: the handicap is close.

## Free-ride feedback, Strava post and passwords, 2026-11-15 (simulator only)
- [ ] Birds: ride past a few cockatoo or galah flocks. On the ground they peck and hop; some flocks loop round overhead instead. Nothing hangs still in the air, and they burst away as you get close.
- [ ] Shift strength: on a device that never touched the slider, Settings shows 100%. On one where you had picked something else (say 200%), it is still 200%.
- [ ] Pulling away (real trainer): start a free ride and pedal off in gear 12. The first few strokes should feel heavy, like getting a real bike going, then ease over several seconds as you reach 20 km/h or so within about 5 s. Try in an easy gear too (lighter) and stopping and starting on a climb (the climb is there from the first stroke). If the first strokes are too heavy or too light, `CFG.freeRide.pullAway.maxPct` (6%) is the knob.
- [ ] Finish in and Arrive: on a route with a big climb late (Willunga or Coot-tha), the estimate at the start should already allow for it, then count down steadily without jumping when you surge or coast.
- [ ] Sprint and KOM warnings: on Mt Coot-tha or Willunga, the strip along the bottom shows red polka-dot bands for the KOMs and a green band for the sprint, and the map has them too. Riding up to one, banners at 1 km, 500 m and 200 m chime, then a big 3-2-1 with beeps lands as you cross the line. Is that too chatty, or easy to miss?
- [ ] Strava post: upload a ride after a good day and read it on Strava. The PR lines should show the old bests, the KOM and segment lines the crew placings, and it should read well on the phone app (emoji, line breaks, nothing cut off). Too long, too silly, not silly enough?
- [ ] Passwords: after deploying, log in as yourself with your name: it should ask you to set a password, then let you ride. Check a TV watch link (`?watch=CODE`) still shows the bus, an old Strava postcard link still opens, and Strava connect still returns to Settings. Tell the crew they will be asked once. Reset someone's password from Riders (admin) and check they are asked again.
- [ ] Usernames: after deploying, open the site logged out and check no names or faces show. Log in as `LUKE` / your password (any case works). Change your username in Settings → Account, log out, log back in with the new one, and check your History, the Ladder and your Strava connection are all still there and your name on the ride screen hasn't changed.

## Don't keep this ride, 2026-11-16 (unit tests only)
- [ ] Ride a short solo workout, End ride → Discard ride → Bin it: you land back home, and History and the crew feed show nothing new.
- [ ] Finish a ride with Strava connected: the results screen says "Posting to Strava in 60 s" and counts down. Tap Don't post: History shows "Not posted", and its Upload button posts it. Finish another and wait out the minute: it appears on Strava, and Discard is gone.
- [ ] On the bus with a mate: Discard ride on your results; their ride and the crew result are still there.

## Workout chart lines, 2026-11-16 (unit tests only)
- [ ] Start a solo workout with a strap paired: the close-up chart shows a cyan cadence line with rpm on the right and a pink heart-rate line with a coloured dot and bpm at the latest beat. Tap Cadence and Heart rate in the legend to hide them; reload and start again: they stay as you left them. Without a strap the Heart rate chip is gone. Do the watts and target look as before?
