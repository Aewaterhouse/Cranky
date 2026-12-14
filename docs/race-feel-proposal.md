# Lifelike bot races: proposal (2026-12-14)

For the owner to review. Nothing here is built yet.

## Where the bots are now

Measured over 144 headless races (11 bots plus a rider sitting in at 2.7 W/kg; D, C and B grades; all four courses). The script is `server/tests/bot_report.py` on the `bot-analysis` branch.

- **Flat crits (Nundah) have no shape.** The bunch rides about 0.8 NP/CP in every tenth of the race and coasts 55% of the time, then sprints in the last tenth. There's no hard opening and no build from halfway. Whole-race NP is 0.88 CP; a real club crit is about 0.95–1.05.
- **Attacks don't matter on the flat.** None start in the first 30% of a race. Only 8% stick on Nundah. Punchers' 30 surges a race are evenly spaced noise, and 1% of them gain anything.
- **Hilly races splinter completely.** Howick and Coot-tha finish with 8–9 groups among 12 riders and a front group of about 2. Riders peel off steadily every lap, instead of a hard selection followed by a stable front group. At D grade one rider is alone in front from a quarter of the way through Coot-tha.
- **Some flat drops are a bug.** Bots lose the wheel with half their reserve left. That's a wheel-following problem, not fatigue.
- **Short power is too low.** The power cap stops non-sprinters from reaching their own 5 s peak (about 2.5× CP, where a real crit file shows 3.5–4.5× FTP). On hilly courses they ride at 0.95–1.0 CP for 10–20 minutes, so those races are steady threshold grinds.
- **You can't hang on in your grade on hilly courses.** A 2.7 W/kg rider (low C) is dropped in 12 of 12 C races on every hilly course, usually within the first quarter. On flat Nundah they stay in 9 of 12.

## What real racing looks like

Notes and sources are in the research file (`docs/race-research.md`).

- **Crits are surge machines.** About 70 efforts above maximal aerobic power per crit, mostly 6–10 s, against about 20 in a flat road race. Hilly races swap surges for 3–5 minute efforts.
- **The finale ramps.** Power rises through the last 10 minutes, and the last 5 minutes have the most short efforts.
- **Breaks come out of repeated surging.** A break forms after a run of short surges, then holds hard power for 30 s to 5 minutes. Breaks survive on hilly terrain and in big groups, and rarely on the flat or with 1–2 riders.
- **The bunch chases when it has a reason:** the break is too big, it holds a dangerous rider, or someone missed the move.
- **Holding back pays.** A top-ten finisher coasted 11.6% of a crit and saved his matches; a rider at the back pedalled constantly and spent 300 kJ more.
- **Wind.** Echelons pay only when the wind hits riders at about 30° or more from the front. At crit speeds that needs a strong crosswind, roughly 25–30 km/h or more. A narrow road fits 6–8 riders per echelon. Splits usually happen because someone drives the front into the crosswind on purpose.
- **Games.** The Left 4 Dead director cycles build-up, peak, fade and relax. The racing game Pure scripted when its bot groups make their moves rather than rubber-banding them. It adapted to the player only in the first 80% of a race, then let it play out fairly. Players resent help in the final moments.
- **Your point.** Surge sharpness depends on the course: smooth circuits surge on wind, hills and moves, while 90° street corners add a brake and sprint every lap. Lower grades surge less sharply.

## Proposal

### 1. A race director: a shape for the race, not random noise
One race-level curve of tension from 0 to 1 sets how keen the whole field is to attack, how hard the front pulls and how quickly the bunch reacts.

| Phase | Default share of the race | What happens |
| --- | --- | --- |
| Opening | First ~10–15% | Hard. Bunch at about 1.0–1.1 CP, early attacks from breakaway and puncher types, the first selection on hilly courses. |
| Settle | Middle | Moderate tempo, around 0.8 CP. Occasional probing moves, mostly brought back. Riders recover. |
| Build | From ~50–60% | Attacks become more frequent and more likely to stick; chases get organised. |
| Finale | Last 2 laps or last ~5 min | Late attacks, the leadout, the sprint, or the climb that decides it. |

- **Set pieces.** Climbs, a windy leg and the last lap are fixed points the director plays around, as in Left 4 Dead.
- **Variety.** Each race also draws a character, such as negative opening, aggressive day or breakaway day, so no two races run the same way. That's the organic part: the shape is realistic and the details change.

### 2. Each bot spends a budget of efforts
Each bot gets a budget of hard efforts for the race, set by its type.
- **Sprinters** save nearly all of theirs for the finish.
- **Punchers** spend theirs on hills and in the build phase.
- **Breakaway riders** spend early.
- **All-rounders** keep some for following moves.

Spending depends on the moment: the top of a climb, out of a corner, into wind, the bunch easing after a catch. It replaces today's evenly spaced surges. A bot that burns its efforts early pays for it later, which is what produces realistic peeling-off.

### 3. Surges that come from the course
- **Corners.** The exit sprint depends on how sharp the corner is, taken from the route's shape. Nundah, Muzz and Lakeside stay smooth; a 90° street circuit becomes punchy.
- **Grade.** Surges are softer at E and D and sharper at B and A, both in how hard the jump is and how often it comes.
- **Short power.** Let bots reach close to their real 5–15 s power for short jumps. This is a fix to how bots' short power is capped.

### 4. Selections that settle
- **Hilly courses.** The opening laps make the selection, which then mostly holds: a front group of about 4–8 out of 12 at C. Dropped riders regroup into a chase group or a group at the back of the race instead of riding alone.
- **Breakaway survival** depends on terrain, group size, time left and whether a chaser has a reason to chase (a sprinter missed it, it's too big). Solo flyers usually come back. 3–6 riders on a hilly course can stay away.
- **The flat drop bug** gets fixed.

### 5. Wind (second stage)
- **The wind.** Each race gets a wind from the lobby: calm, breezy, windy or gale, with a random direction.
- **Drafting.** On each section of the course the draft shrinks with crosswind. Above about 30°, riders form echelons of up to 6–8, set by road width; riders who can't fit in are left in the gutter and suffer.
- **Bots use it.** Rouleurs and all-rounders drive the front on the crosswind leg, so splits happen by accident or half on purpose, which is how you described it.
- **On screen.** The 3D view shows riders angled across the road, and a wind arrow appears on the race HUD.

### 6. Winnable within your grade
- **Grade fit.** A rider sitting in at the bottom of their grade should usually make the first selection on a hilly course and contest the finish. A rider one grade below should win often, if they race smart. We'd tune to those targets, not to the bots' numbers.
- **No hidden help.** No rubber-banding in the finale, and the bots stay honest about their power. The only adaptation is the director choosing when things happen, and only in the first 80% of the race.
- **Your grade in the lobby.** It could show where you sit, e.g. "You: 2.9 W/kg, a mid C". You then pick C to race or D to win.

## How we'd check it
`bot_report.py` becomes the scorecard, with targets for each course type. We should check these against your own race files:

| Measure | Target for a flat crit | Target for a hilly race |
| --- | --- | --- |
| NP / CP, whole race | 0.95–1.05 | 0.95–1.05 |
| Opening, middle and finale, as NP / CP | about 1.1, 0.85, 1.1 | climbs decide it |
| Time above CP | 30–40% | 30–40% |
| Efforts above MAP per hour | 40–70 (more on a street circuit) | 20–40 |
| Front group at the finish (C, 12 riders) | 6–10 | 4–8 |
| Groups at the finish | 2–4 | 3–5 |

## Your race files
I can read your intervals.icu rides with full power data. To use them I need to know which rides are races, with a date and course for each, or for you to rename them in intervals.icu. With that we can:
- chart effort by phase for each race;
- count your surges and how sharp they were, per course;
- set the targets above from your numbers instead of the literature's.

## Suggested order
1. Fix the flat drop bug. Make dropped riders regroup. Tune hilly C so a bottom-of-grade rider can make the selection. This is small and makes things fairer now.
2. The race director and each bot's effort budget. This is the biggest gain in feel.
3. Surges from corners, scaled by grade.
4. Wind.

## Decisions (owner, 2026-12-14)
- **Proposal agreed.**
- **Hard opening:** 3–8 minutes at Nundah, as the owner feels it. That may be how it feels rather than what the power shows, so check it against power files.
- **Race character:** both random and choosable in the lobby. The default is random.
- **Wind:** set per race in the lobby, defaulting to random. This can come in a later stage.
