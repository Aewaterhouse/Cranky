# Race realism research for Cranky bots

Compiled 2026-12-14. Strength tags: **[S]** peer-reviewed or primary data; **[M]** credible secondary
(industry, a dev talk or a reputable magazine citing data); **[W]** a single anecdote, forum post or blog.
"Not verified" means I saw only an abstract or snippet, not the full text.

---

## 1. Intensity profile of real races

### Criterium vs flat vs hilly (the best single dataset)
- **Ebert, Martin, Stephens & Withers 2006, IJSPP, "Power output during a professional men's road-cycling tour"** [S]
  (abstract and snippets only). 207 races over 6 seasons, 31 Australian national-level riders, SRM power meters.
  - Mean power: **crit ~262 W, hilly ~203 W, flat ~188 W**. The crit is the shortest race with the highest mean power.
  - Share of race time **above 7.5 W/kg: crit ~15.5%**, hilly and flat ~4%.
  - Sprints above MAP (maximal aerobic power) per race: **crit ~70, hilly ~40, flat ~20**. Most lasted **6–10 s**.
  - Takeaway: the mean is modest, but it hides very many short surges. Crits are surge machines.
  - Lab work citing Ebert describes crit demands as "multiple 10–30 s high intensity efforts and ~12% of the time
    above 8 W/kg" (Frontiers in Physiology 2019, https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2019.00100/pdf) [S].
- **Ebert et al. 2005, Eur J Appl Physiol, women's World Cup** [S]: 27 top-20 finishes (19 flat, 8 hilly). In flat races
  more time was spent above 500 W. Hilly races had more time at 100–300 W and higher 180–300 s maximal mean power,
  so hills turn races into longer, sustained efforts. https://springerlink.bibliotecabuap.elogim.com/doi/10.1007/s00421-005-0039-y
- **Pro stage racing (TdF 2005, 148 stages)** [S]: mean power on flat stages ~218 W (3.1 W/kg) and on mountain stages ~234 W
  (3.3 W/kg). Averages are low because of long sheltered periods. (Snippet from a Thieme IJSM 2007 paper.)
- **UCI / van Erp (IJSPP, 4 seasons, 10 women and 20 men)** [S via M]: men spent **~20% of race time in Z4 (91–105% FTP)
  and 3–4% in Z5 (106–120%)**. Women spent 33% in Z4 and 12% in Z5. https://uci.org/article/uci-womens-worldtour-the-intensity-of-racing-explained/5U6c2QtNKXkFzfTTffpzkw

### How intensity changes through a race (start, middle, finale)
- **Menaspà et al. 2015, Int J Sports Med 36:1058, "Physical demands of sprinting in professional road cycling"** [S]:
  17 top-5 sprint finishes. Power rises through the finale, from **316 ± 43 W (≈4.4 W/kg) over the last 10 min to
  487 ± 58 W in the last minute**. Peak sprint is **17.4 ± 1.7 W/kg**. There were significantly **more short high-intensity
  efforts in the final 5 min than in the 5 min before** (p = 0.010). https://www.thieme-connect.com/products/ejournals/pdf/10.1055/s-0035-1554697.pdf
- **Abbiss, Menaspà, Villerius & Martin 2013, IJSPP 8:452, "Distribution of power output when establishing a
  breakaway"** [S] (abstract): "numerous short-duration (5–15 s), high-intensity (~9.5–14 W/kg) surges are typically
  observed in the **5–10 min before** establishing a breakaway". After that, power "declined but remained high (~450–500 W)
  for a further 30 s to 5 min". A break is the result of repeated attacks, not one effort. https://ro.ecu.edu.au/ecuworks2013/657
- **Durability (Mateo-March et al. 2022, "Durability in professional cyclists: a field study")** [S]: performance is
  "significantly impaired after ~**40 kJ/kg**" of work. A 2024 follow-up found that **work above CP** costs more than the same
  work below it. A 2025 review reports **10–20% power declines after 2.5–15 kJ/kg** of hard prior work.
  https://pubmed.ncbi.nlm.nih.gov/36521188/ . This is the physiology behind "the finale sorts the field": riders who spent
  more above CP fade.
- **Race start in Zwift A races** [W] (one rider's analysis, via CyclingTips/Zeno): **5–6 W/kg for the first 3–5 min,
  with 6–7+ W/kg in the first 30 s**. It took "nearly five minutes for the race to settle down", after which the rider
  could sit in at ~4.0 W/kg. The middle was 4–5 W/kg in the pack, with 6–7+ W/kg on climbs. In grade terms: the start is ~1.3–1.5× the
  sit-in pace, and the sit-in pace is ~0.8–0.9 of the grade's FTP. https://zenocycleparts.com/blogs/cyclingtips/how-many-watts-does-it-take-to-win-a-zwift-race
- **Zwift Insider outcome analysis** [M]: 5 min and 1 min power (W/kg) predicted race results best, and 20 min power least.
  In a crit, 1 min power in watts predicted results better than 20 min W/kg.
- **Crit file comparison (Wolfe, TrainingPeaks 2012)** [W]: in the same pro crit, NP was 337 W vs 310 W and IF 1.20 vs 1.27.
  The 11th-place rider **coasted 11.6% of the race (19 min)** and saved his spikes for the finale. The 61st-place rider
  pedalled constantly (1.5% coasting), spiked early and in the middle, and burned ~300 kJ more.
  Lesson: good racers are passive in the middle and spend their matches late. https://www.trainingpeaks.com/blog/criterium-power-analysis-comparing-two-files/
- **Hunter Allen's "match" definition** [M]: an effort **≥120% of FTP held ≥1 min** (the threshold scales down for longer
  efforts). Useful as a bot "match" unit. https://www.trainingpeaks.com/blog/what-is-a-match/

**Gap:** I found no peer-reviewed study of amateur crits that reports time above CP or W′ depletion by race phase.
The shape "hard start → settled middle → escalating finale" rests on Menaspà (finale), Abbiss (attack build-up) and
anecdotal starts.

---

## 2. Surges, attacks, breakaways and attrition

### Breakaway success: data
- **Frontier Economics 2019, "The Tour de France: breaking down the breakaway"** [M]. Own dataset: 114 TdF road stages,
  2013–18, with a break in every stage. **27% of stages were won from the break**, about **2.5% per break rider**.
  - Success by terrain: **flat 2%, medium mountain 43%, high mountain 47%**.
  - Success by break size: **1–2 riders 5%, 3–5 riders 3%, 6–8 riders 17%, 9–15 riders 31%, 16+ riders 77%**.
  - Most breaks are caught with **<20 km to go**.
  https://www.frontier-economics.com/media/5ndap1mw/the-tour-de-france-breaking-down-the-breakaway-english.pdf
- **Brouwer & Potters 2019, J Econ Psych 75B, "Friends for (almost) a day"** [S] (abstract): they frame the break as a
  **social dilemma** (everyone gains from drafting, and each rider would rather others pull). Success rises with group
  size and strength. The size effect is **concave and turns negative above ~26 riders** ("too small and too large").
  https://ideas.repec.org/p/tiu/tiutis/87e430ce-6c73-47be-b0e1-86628fcea382.html
- **Scelles et al. 2018, Team Performance Management** [S] (abstract): 268 TdF breaks, 2013–16. Breaks are **more
  successful on hilly or mountain stages than flat**. Attack timing and the **share of break riders with a teammate in the break** both
  matter. https://www.emerald.com/insight/content/doi/10.1108/TPM-03-2017-0012/full/html
- **Van Maldeghem chase formula** (CyclingNews) [M/W]: a heuristic for when the bunch must start chasing, given the gap,
  break speed, bunch speed and break size. It assumes break riders lose **~1 km/h every 20 min once the chase starts**, and that
  the fatigue penalty shrinks to **zero at 10+ riders**. Tested as "rather accurate" on 2019 TdF flat stages. It ignores
  terrain and wind. Commentators' rule of thumb is that a bunch claws back ~1 min per 10 km.
  https://www.cyclingnews.com/news/tour-de-france-what-are-the-chances-of-breakaway-success

### Game theory and models
- **Mignot, "Strategic behaviour in road cycling competitions"**, in *The Economics of Professional Road Cycling*
  (Springer 2016/2022) [S] (not verified): covers attack timing, cooperation versus free-riding in breaks, three-player
  interactions and sprint strategy. HAL: hal-03909042.
- **Matthes & Piazolo 2024, European Economic Review 170** [S] (abstract): models cooperation among teammates. A team's
  sprint-win chance depends on the **remaining energy of its strongest rider in the lead group**. This means a W′bal-aware bot
  should sit on if its own finish chance is high.
- **Chico-Vázquez & Griffiths 2025, arXiv 2507.02992** [S-preprint]: drafting drag falls from Cd 0.9 at the back to 0.05.
  The finishing gap from a solo attack peaks at an intermediate attack point. A higher fatigue rate means the optimal attack is
  **later** and the gain is smaller. A rider with **~43% more energy than the bunch** can attack from the start and win.
  A weaker rider must accept risk (a late attack). https://arxiv.org/html/2507.02992v1
- Usual tactical logic, consistent across sources: the bunch chases when the break is **too big, contains a dangerous rider,
  or a team with no one in it wants the win**. Riders in the break cooperate until the finale, then defect: they stop
  pulling and attack in the last km. Sprinters and favourites avoid early breaks because of the energy cost.

### Attrition
- **No systematic amateur-crit finisher data found.** Anecdotes [W]:
  - USA Crits Vegas 2013: >50% of 112 riders were pulled or abandoned, mostly in the first quarter.
  - Univest GP crit: repeated breaks "quickly reduced the peloton by half".
  - A Spanish amateur road race typically sees about half the field finish.
- Pro hilly championships: Europeans elite men 2024 (17 finishers) and Worlds Kigali 2025 (record low) show that hills and heat
  cause extreme attrition. The mechanism is that time above CP on climbs drains W′ and riders can't re-close on descents.
- Ebert 2005 supports the hill mechanism: hilly races mean more sustained 3–5 min power, which is exactly where
  lower-CP riders go over their limit and can't recover in the draft (drafting is worth little on climbs).

---

## 3. Wind, drafting and echelons

### Drafting baseline (no wind)
- **Blocken et al. 2018, JWEIA 179:319, "Aerodynamic drag in cycling pelotons"** [S]: a 121-rider CFD model validated in a
  wind tunnel. Mid-rear riders have **5–10% of solo drag** (an "equivalent speed" 3.2–4.5× lower). Earlier assumptions of
  50–70% came from small groups. Edge riders still face high drag, so moving one position toward the core helps a lot.
  Caveats: static riders and **no crosswind** modelled. https://research.tue.nl/nl/publications/aerodynamic-drag-in-cycling-pelotons-new-insights-by-cfd-simulati/
- **Blocken et al. 2013, Computers & Fluids (two drafting riders)** [S]: the trailing rider saves **49% directly behind** and
  **37% with a 0.10 m lateral offset**. Other studies (Zdravkovich 1996; Barry et al. 2014) agree that the saving is **lost rapidly with
  lateral offset**. This explains why a crosswind, which shifts the wake sideways, kills the draft for riders who stay in line.

### Crosswind
- **Solo rider drag coefficient peaks at ~15° yaw** [S] (Springer SN Appl Sci 2021 snippet; a tandem study also found
  15° yaw critical).
- **TU/e CFD study of two riders in crosswind** [S] (snippet): **in-line still works best below ~15° yaw, and staggered works best above that**,
  for both drag and side force. https://research.tue.nl/en/publications/numerical-simulations-of-cross-wind-effects-on-cyclist-aerodynami/
- **Univ. Lyon wind tunnel, "Preliminary study on crosswind aerodynamics for a group of road race cyclists",
  SN Applied Sciences 2021** [S], via Canadian Cycling Magazine:
  - An echelon is only worth forming **beyond ~30° yaw**.
  - At 30° yaw, a sheltered echelon rider has **<30% of the drag of the guttered rider**.
  - At 50° yaw (4-rider echelon), the guttered rider has **3.4× the drag and 4.9× the side force** of the most sheltered rider.
  - Opening the wheel gap from **10 cm to 1 m roughly doubles** the guttered rider's drag.
  https://cyclingmagazine.ca/?p=66530 ; https://link.springer.com/10.1007/s42452-021-04233-z
- Yaw is the angle of apparent wind: atan(wind_cross / (bike_speed + wind_head)). At 45 km/h a 20 km/h pure crosswind gives
  ~24° yaw, and a 30 km/h crosswind gives ~34°. So echelons need **strong wind or lower speeds** (e.g. uphill or into a
  quartering headwind). This also explains why a crit with a fast tailwind straight rarely splits but a slower crosswind leg does.
- **Road width caps the echelon** [M] (Rouleur, Shimano, roadbikerider): a narrow lane fits ~6–8 riders, a wide road a
  dozen or more. Riders who miss the cut are "in the gutter", fully exposed and strung out in single file. Chasing a split
  is harder than holding it because the chase is also in the crosswind, with the weaker riders.
  https://www.rouleur.cc/blogs/the-rouleur-journal/echelons-putting-it-in-the-gutter ; https://bike.shimano.com/stories/article/the-crosswind-conundrum.html
- Splits are usually **triggered deliberately by one team** going hard at the front as the road turns into the
  crosswind (Rouleur). They are not caused by the wind alone. Advice is consistent: be in the front ~30 positions before the wind section.
- An echelon-angle model table [W] (biketips) gives savings of straight line 12%, 30° echelon 35%, 45° 48%, 60° 30%. Illustrative only.
- **Gap:** no CFD of a full peloton in crosswind was found. The 2021 Lyon paper says none existed.

---

## 4. How other games make bots feel alive

- **Left 4 Dead AI Director (Booth, Valve 2009 slides)** [M, primary dev source]:
  - Tracks each survivor's "intensity". It rises with damage and nearby kills and decays to zero over time, but not while
    the survivor is engaged.
  - The cycle is **Build Up** (full threat until intensity crosses a peak threshold) → **Sustain Peak (3–5 s)** → **Peak Fade**
    (minimal threat until intensity decays out of peak range) → **Relax (30–45 s, or until the players progress)** → Build Up.
  - "Constant, unchanging combat is fatiguing. Long periods of inactivity are boring. Unpredictable peaks and valleys
    of intensity create a powerfully compelling and replayable experience."
  - **Boss encounters are not affected by adaptive pacing**: set-pieces stay fixed. This maps to fixed race features
    (the climb, the windy leg, the last lap).
  https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf
- **Pure (Black Rock, GDC Europe, Gilfeather): "race scripting" instead of rubber-banding** [M]:
  - "Players want to feel like they are playing with the same rules as their opponents." With visible rubber-banding players feel
    "only along for the ride".
  - AI riders are split into groups with target offsets to the player that change over the race:
    - back group: level → 500 m behind
    - middle group: 250 m ahead → 250 m behind
    - advanced group: 500 m ahead → level at the finish
    - close group: 3 riders stay near the player
  - AI adjust *skills* (0–1), not raw speed, capped at 150 m of influence.
  - **Dynamic targeting applies only to the first 80% of the race. In the final stretch the modifier goes to 0**, so the
    finale is "real".
  - AI get a strong first 10–20 s to form groups. The system was "never obvious to the player", and its bounds protect "the
    illusion of fairness".
  https://www.gamedeveloper.com/design/the-pure-advantage-advanced-racing-game-ai ; https://www.mcvuk.com/development-news/black-rock-studio-blasts-arubber-bandinga/
- **TrainingPeaks Virtual racebots** [M/W]: bots have ratings like humans and **fatigue**, so an over-keen sprinter bot wins
  early sprints and fades. User complaints on the feedback board:
  - "begins extremely calmly, so that the first lap is basically uncontested"
  - breaks surge, fade and rejoin, and "it's rare for any other bot to ever join them"
  - bots "ride inefficiently hard in a group"
  Users ask for energy planning per type, bots that join and chase breaks, and turn-taking weighted by type and energy
  (rouleurs pull more, sprinters less). https://peaksware.uservoice.com/forums/964442-trainingpeaks-virtual-customer-feedback/suggestions/49225562-bot-ai-improvements
- **Zwift RoboPacers** [M]: fixed W/kg pacers (0.8–4.2 W/kg).
  - **+10% power uphill, −20% downhill**.
  - They draft and can be drafted.
  - Joiners get a small burst so they aren't dropped at once.
  These are pacers, not racers. https://support.zwift.com/en_us/cycling-robopacers-SJ8YOts2F.md ; https://zwiftinsider.com/robopacers
- **MyWhoosh** [M/W]: bots fill race fields. Controllable companion bots come in 6 types (e.g. Attacker, Smasher), and the user sets
  their wattage. Reviews: "when 80% of the other riders are bots the whole experience feels hollow", and a 5:1 bot ratio left a group
  "fairly strung out". **Rouvy Ghosts** are pace-matched companions, not racers.
- **Pro Cycling Manager (Cyanide)** [W]: no official documentation found. Players observe that the AI chases when the break has
  >12–15 riders, contains a dangerous or GC rider, or a team missed the move. The 2025 AI "reliably" catches breaks, which
  feels deterministic, and players complain that the whole field chases *their* attack while AI breaks succeed (perceived asymmetry).

---

## 5. Winnable and fun: balancing and fairness

- **Gonçalves et al. 2024, CHI, "The Trick is to Stay Behind?"** [S] (small n: 8 pairs, racing prototype, 7 mechanics):
  - "Activation in the final moments of a match might increase the sense of outcome detached from player performance,
    and induce sentiments of unfairness". The same applies when players are already close.
  - **Hindering the leader was seen as unfair** ("unfair to penalize a good performance"). **Buffs to the trailer were preferred over
    de-buffs to the leader.**
  - **Skill-dependent assistance** was preferred for merit and fairness but judged less effective.
  - Opinions on visibility split: some want it invisible, others want transparency. Most mechanics felt too obtrusive.
  - Fairness ratings (1–5): obstacle reduction 4.06 (best), forced brake 2.56 (worst).
  https://doi.org/10.1145/3613904.3642441 (PDF: https://techandpeople.github.io/downloads/2024_chi_balancing.pdf)
- Consistent with Pure: **adjust before the finale, never in it**. Players spot speed-based catch-up quickly. Need for Speed
  reportedly patched rubber-banding out after complaints [W].
- The L4D principle carries over: adapt *pressure and pacing* (when attacks happen and how hard), not the opponent's raw capability.

---

## Design implications (my synthesis, not from sources)
1. Race phases:
   - **Start**: 3–5 min at ~1.3–1.5× sit-in pace, with the first 30 s hardest.
   - **Middle**: ~0.75–0.9 of CP in the draft, with Director-style surges every few minutes (more in crits, ~70 sprints/race
     scaled to duration).
   - **Finale**: more frequent short efforts in the last 5 min, and power rising toward the line.
2. Attacks come in clusters of 5–15 s surges (~1.4–2× CP for amateurs). The one that sticks then holds ~1.1–1.3× CP for 30 s–5 min.
3. A break's survival is scaled by terrain (flat ≈ hopeless, hilly ≈ coin-flip), size (≥6 riders, ideally 9+; solo rarely)
   and whether the chasers' interests are covered (a "teammate", archetype or rival in the break → less chasing).
4. Attrition comes from accumulated work above CP (W′ drain), not random dropouts. Hills and crosswind legs are where drafting stops
   protecting weak riders.
5. Wind: echelons only above ~30° yaw. Road width caps riders per echelon (~6–12). Guttered riders get ~3× drag.
   A split needs a trigger: a bot that goes hard at the front into the crosswind.
6. Fairness: shape opponents via a pacing script (target gaps and phase intensity) in the first ~80%. Freeze all adaptation in the
   finale. Prefer adapting bot behaviour (when they attack) over bot physiology (CP and W′ stay honest).

---

## 6. Follow-up research: gaps from the first pass (2026-12-14)

Fills the gaps flagged above. The biggest new item is section 6.1, our own count of real Queensland results.

### 6.1 Finishing groups in graded club racing (our own count of AusCycling results)
- **Source.** Public results files on results.auscycling.org.au [S, primary data] give elapsed time and gaps per rider, e.g.
  https://results.auscycling.org.au/Road/2025/QLDCritSeriesRd3/Sunday.txt and
  https://results.auscycling.org.au/archive/QLD/2019/MetrosRR/MetrosRR.txt . I parsed **183 graded A–D races from 21 Queensland events
  (2019–2025)**. I left out juniors and races with no recorded gaps (some crits list everyone as "+0").
- **Method.** A new group starts at a gap of more than 3 s to the rider ahead. That is looser than the UCI 1 s rule because hand
  timing shows a strung-out sprint as 1–4 s gaps. "Lead group" means riders within 10 s of the winner. "Out" means DNF plus lapped riders.
- **Course types:**
  - Flat crits: Nundah (Albert Bishop Park), Murarrie, Ipswich Cycle Park.
  - Hilly crits: Mt Cotton (RACQ Mobility Centre), Nerang, Toowoomba.
  - Rolling road races: Kalbar, the Lockyer Valley races (Laidley, Mulgowie, Blenheim), North Arm.
  - Hilly road races: Mt Alford (Darren Smith Classic), the Cunningham Classic.

| Course type | Races | Median starters | Lead group, share of starters (median, IQR) | Groups (3 s rule) | Within 60 s of winner | Out (DNF + lapped) | Lead group ≥50% of field |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Flat crit | 81 | 16 | **62%** (22–86%) | 4 | 89% | 10% | 50/81 |
| Hilly crit | 37 | 23 | **55%** (40–73%) | 5 | 83% | 9% | 25/37 |
| Rolling road race | 42 | 23 | **16%** (5–50%) | 8 | 39% | 15% | 13/42 |
| Hilly road race | 23 | 15 | **25%** (8–46%) | 8 | 45% | 14% | 4/23 |

- **Fields of 9–16 starters** (closest to Cranky's 12):
  - Flat crit: lead group 8, 3 groups.
  - Hilly crit: lead group 8–9, 4 groups.
  - Rolling road race: lead group 4, 5 groups.
  - Hilly road race: lead group 4, 6–7 groups.
- **Groups per starter (median):** crits 0.21; rolling road races 0.38; hilly road races 0.50.
- **Small break ahead of a bigger group:** a front group of ≤5 riders finished ahead of a bigger chase group in **31/81 flat crits** but
  only **7/37 hilly crits**. In road races it happened in about half (22/42 rolling, 13/23 hilly).
- **Solo winner (≥5 s clear):** flat crit 12/81; hilly crit 5/37; rolling road race 15/42; hilly road race 11/23.
- **By grade, crits** (median lead-group share):

  | Grade | Flat crit | Hilly crit |
  | --- | --- | --- |
  | A | 55% | 63% |
  | B | 58% | 54% |
  | C | 68% | 60% |
  | D | 81% | 73% |

  **Lower grades finish in a bunch more often in crits.**
- **By grade, road races:** no clean trend. D grade still splits into about 8–9 groups, but has fewer DNFs: rolling road race 5% at D
  against 22–24% at A and B.
- **Caveats:**
  - These are championship and series races, so fields are bigger and keener than a weeknight club crit.
  - Hand timing is coarse.
  - The 10 s lead-group rule counts a rider who jumped late and held 11 s as a lone leader.
  - Course types are my own classification.
- **Zwift, one race** [W]: a Zwift D race of ~55 riders on Crit City. About 25 made the front group after a hard start, and the front
  group finished with about 16. A second group formed and finished as places 17–27, catching riders dropped from the front over 3–4 laps. https://zwiftinsider.com/how-lost-cat-d/
- **Zwift Cat C, larger sample** [M]: 284 Cat C mass-start races and 5,766 riders from ZwiftPower in about a month. Average W/kg
  correlates with finishing percentile at r = −0.55. The W/kg distribution spikes near 3.2. No group or gap data was published.
  https://forums.zwift.com/t/race-data-analysis-1/668879
- road-results.com shows a per-rider "Bunch Sprint %" (examples of 24–94%) but no population figures. The site blocks automated
  access [W].

### 6.2 The phase shape of a race
- **Red Hook Criterium, Milan 2018** (Frontiers in Sports and Active Living 2020) [S]. Flat 1.27 km lap with 9 turns; 20 laps for
  women, 28 for men.
  - Lap times barely vary: CV 3.4% for women and 4.3% for men.
  - The men sped up on laps **2, 14, 27 and 28** and slowed on laps 11, 17, 20 and 26. Fastest laps were 14–16 and the last.
  - The women's slowest quartile was the **first 25%** of the race (lap 1 excluded); their fastest top-quartile laps were in the final 25%.
  - Position and final rank correlate weakly in the first quarter (τ ≈ 0.45) and strongly in the last (τ ≈ 0.85).
  - So the order sorts itself in the finale, with a surge in mid-race. https://www.frontiersin.org/articles/10.3389/fspor.2020.586568
- **Red Hook power file** (TrainingPeaks) [W]. Laps 4 and 20 had the same lap time, but lap 4 was **324 W (IF 1.18)** and lap 20 was
  **276 W (IF 1.08)**. Early laps cost more because riders were moving up, not riding faster.
  https://www.trainingpeaks.com/blog/data-analysis-what-does-it-take-to-race-red-hook/
- **Variability index** (Velo) [M]: flat crit **VI 1.06–1.35**; hilly crit **1.13–1.50**. A coaching guide (Roadman) quotes 1.25–1.40 [W].
  https://velo.outsideonline.com/road/road-training/normalized-power-for-cycling-explained/
- **TrainerRoad crit example** [W]: over the first 15 min, average was 301 W and **NP 338 W against FTP 348 W**. The opening is a
  near-threshold NP effort made of surges. The rider's hardest 2 min came on the last lap.
  https://www.trainerroad.com/blog/how-to-analyze-criterium-data-to-become-a-better-crit-racer/
- **Tour of Lithuania 2024, amateurs vs elites** (Frontiers in Physiology 2026; n = 5 + 5) [S, small sample]:
  - Amateurs spent more time above CP than elites (effect size 2.1–3.3) and did more W′ work.
  - Amateurs had a "more homogeneous power distribution" and no phase pattern; they rode to "survive the day".
  - Elites were "polarised": domestiques went hard early, leaders and sprinters saved energy and went hard late.
  https://www.frontiersin.org/journals/physiology/articles/10.3389/fphys.2026.1768076/full
- **Gran Fondo pacing** (Quebrantahuesos, 7,752 riders, 2026) [S, abstract]: faster riders started more conservatively and pulled away
  from slower riders later, especially at the finish.
- **Zwift race starts** [W]: a Zwift B race (36 riders, Crit City) had "a push" on the first part of lap 1, then eased, then waited
  for a final-lap attack. https://zwiftinsider.com/race-lost-teamwork . This agrees with the first-pass finding that a Zwift race
  settles after 3–5 min.
- **Primes** [M/W]:
  - There is no standard count. Common patterns are a prime every 10th lap, a few primes called on the bell, or 4 points primes
    (US collegiate crits). European points-race crits score every 5th lap.
  - Primes are known to break up the back and are used "as launching points for their attack": the sprint for the prime is the
    surge that makes a break. https://en.wikipedia.org/wiki/Criterium ; https://usacycling.org/article/learning-the-cycling-skills-for-your-first-criterium
  - I found no power data on prime laps.
- **Gap:** I still found no public phase-by-phase NP for an amateur crit. The opening (hard but not fastest), mid-race surges and a
  finale that sorts the field are supported by lap times and single files, not by a dataset.

### 6.3 Wind at amateur speeds
- **Yaw geometry (my working, from the yaw formula in section 3).** For a given wind speed w and bike speed v (w < v), yaw is highest
  when the wind comes from **behind the beam, about 90° + yaw off the nose**. It is not highest in a pure crosswind. Maximum yaw = asin(w/v).
  - To reach the **30° echelon threshold**, the rider-height wind must be **½·v**: about **17–21 km/h at 35–42 km/h**.
  - A pure crosswind needs v·tan30° ≈ 0.58·v (20–24 km/h).
  - A wind quartering from ahead at 45° needs about 1.9·v (over 70 km/h), so it essentially never forms echelons at crit speed.
  - So echelons form on legs with a **rear-quarter crosswind**. A head-quartering leg just slows the bunch.
- **Station wind vs rider-height wind.** BoM measures wind at 10 m. With a log profile over open grass (z0 ≈ 0.03 m), the wind at about
  1 m is **about 0.6×** the 10 m value. A threshold of 17–21 km/h at rider height is therefore about **28–35 km/h on the BoM reading**.
- **Brisbane climate** (BoM climate averages, mean 3 pm wind speed at 10 m) [S]:

  | Station | Period | Annual mean (3 pm) | Range by month (3 pm) | Annual mean (9 am) |
  | --- | --- | --- | --- | --- |
  | Brisbane Aero (040842) | 1994–2010 | 21.2 km/h | 16.5 (Jun) to 25.3 (Oct) | 15.4 km/h |
  | Archerfield (040211) | 1939–2010 | 18.8 km/h | 14.1 (May) to 22.3 (Oct–Nov) | 10.9 km/h |
  | Brisbane city (040913) | 1999–2010 | 13.8 km/h | 10.9 to 15.8 | 9.2 km/h |

  https://www.bom.gov.au/climate/averages/tables/cw_040842.shtml ; https://www.bom.gov.au/climate/averages/tables/cw_040211.shtml ; https://www.bom.gov.au/climate/averages/tables/cw_040913.shtml
  - The afternoon sea breeze is **north-easterly**. It forms on many days and is strongest in spring and summer. It reaches Archerfield
    2–3 h after Brisbane Airport (CASA) [M]. https://www.casa.gov.au/node/165867
  - **Implication:**
    - A mean spring or summer afternoon at an exposed site (≈ 24 km/h at 10 m, ≈ 15 km/h at rider height) gives at most ~23° yaw
      at 38 km/h. That is near the threshold but below it.
    - Echelons need a windier-than-average day, roughly 30+ km/h on the BoM reading.
    - Morning races (9 am means of 9–15 km/h) are effectively calm.
    - Lobby wind presets could be calm (0–10), breezy (15–20), windy (25–30) and gale (35+), all as BoM 10 m km/h.
- **Rider accounts** [W]: https://www.trainerroad.com/forum/t/tactics-for-flat-windy-race/81224
  - "lots of crosswind breaks the bunch up"
  - "I've never seen the Cat 3 race break up due to wind blowing across the short top section"
  - A headwind straight "almost neutralises the race"
  - "it was the tailwind sections that blew things up"
  - Lower grades are "very uncoordinated", and attacks into the wind worked "after the pack slowed to like 18 mph"
  - The lap is 3.5+ min "when it's windy", so a bell-lap attack is a long shot
  - Takeaway: short crosswind sections rarely split a club crit; long ones do.
- **Sprint timing and finishing-straight wind** [M]:
  - Headwind: "treat the sprint almost like an uphill finish and keep your final acceleration short".
  - Tailwind: "launch your final acceleration further from the line so that you don't get swarmed".
  - There are exceptions: strong riders sometimes win long into a headwind.
  https://trainright.com/strategy-training-winning-sprints/ ; https://www.cyclingnews.com/races/uae-tour-2022/stage-2/results
- **Not found:** no measured wind threshold for splits in amateur crits.

### 6.4 Corners, surging and grade
- **Position vs acceleration cost** (Nolte & Quittmann 2023, SportRxiv preprint, 5 riders in the front group at the 2020 sprint triathlon
  Worlds) [S-preprint, abstract only]. **Each place further back** through a turn added **+24 W peak power** (95% CrI 4.8–36.7) and
  **+19 W mean 10 s power** (10.5–27.1) in the acceleration. Riders further back used less power before the turn (−13 W over 20 s).
  This is the accordion effect measured: riders further back coast into the corner and sprint out of it. https://sportrxiv.org/index.php/server/preprint/view/317
- **Coaching accounts** [W]: https://lucasvance.github.io/empirical-cycling-community-notes/perspectives/2021/10/09/perspectives-3.html ; https://roadmancycling.com/blog/criterium-racing-guide-amateur
  - Empirical Cycling: 5th wheel has a smoother race than 60th, which is "constantly braking and accelerating". Poor cornering creates
    gaps ("accordion effect").
  - Roadman claims 40–60% higher corner-exit spikes at the back of a 60-rider field, but cites no source; treat it as unverified.
- **Corner physics (my working).** Kinetic energy for 88 kg of rider and bike regaining 42 km/h within about 6 s, on top of steady power:
  - From 28 km/h (back of the bunch, a 90° street corner): 3.3 kJ, or **+550 W**.
  - From 34 km/h (front): 2.1 kJ, or **+340 W**.
  - From 40 km/h (a smooth sweeper, little braking): 0.55 kJ, or **+90 W**.
  - So a sharp corner costs about 6× a sweeper, and the back pays about 1.6× the front.
- **Do lower grades surge less?** The evidence is mixed:
  - Absolute jumps are smaller because riders have less power. Sharpness relative to CP is probably not lower.
  - The Tour of Lithuania amateurs spent *more* time above CP and paced less efficiently [S, small sample].
  - Juniors (lowest level in a junior, U23 and pro comparison of 30 riders, 2019 season; PubMed 34996033) spent more race time at high
    internal intensity than U23 and pro riders, despite shorter, flatter races [S, abstract].
  - Coaches describe US Cat 4 crits as "very uncoordinated" with "extreme" variability [W].
  - Our AusCycling count above shows **lower grades finish together more often in crits** (D 73–81% in the lead group against A 55–63%).
  - Best reading: lower grades surge **more erratically and less decisively**. Their surges are uncoordinated, poorly timed and rarely
    stick, so they don't split the field. They are not gentler relative to each rider's CP.
- **Not found:** no power-file comparison of technical vs smooth crit circuits.

### 6.5 Bots and AI opponents in other games
- **GT Sophy (Sony AI, Nature 2022)** [S/M], sportsmanship lessons: https://ai.sony/blog/dont-cross-that-line-how-our-ai-agent-learned-sportsmanship ; https://www.nature.com/articles/s41586-021-04357-7
  - Penalising **every** collision, including ones opponents caused, made agents timid: they braked when passed or pulled aside.
  - Hand-written fault rules were gamed.
  - Training only against aggressive opponents caused "learned helplessness".
  - **A mixed population** of built-in AI and well-behaved agents worked best.
  - "If they are too polite, they are easily beaten." The aim is assertiveness without aggression.
  - Lesson for bots: honest racers that contest positions, never bots that yield.
- **MotoGP 19 A.N.N.A. (Milestone)** [M]: riders trained with reinforcement learning on lap time and clean riding. Difficulty comes from
  **where and how much the AI slows**, not from changing its physics. The first version wasn't hard enough for expert players.
  https://blog.eu.playstation.com/2019/04/04/meet-motogp-19s-a-n-n-a-a-neural-network-ai-rival-battling-you-for-glory-in-the-upcoming-ps4-racer/
- **Forza Drivatars (Turn 10, Playground)** [M/W]:
  - In 2023 Turn 10 said it had "removed cheats, hacks and rubber banding" and wanted less aggressive driving
    (https://forza.net/news/forza-motorsport-drivatar-changes).
  - Recurring complaints: on high difficulty they are unbeatable, they are aggressive in corners ("torpedo AI"), and players feel they
    retaliate ("you get aggressive, they get aggressive back").
  - Lesson: players notice behaviour that looks unfair faster than raw speed.
- **F1 (EA/Codemasters)** [W]: players complain that AI pace differs between qualifying and the race and between tracks, and some
  suspect rubber-banding on easy settings. No developer write-up was found.
- **Pro Cycling Manager** [W]: https://www.welovecycling.com/wide/2021/11/05/how-is-the-legendary-pro-cycling-manager-developed-an-interview-with-a-game-designer/ ; https://www.galaxus.ch/en/page/tactics-timing-triumph-how-i-helped-marc-hirschi-to-win-the-tour-de-france-stage-38353
  - Interview with a game designer and a pro rider: echelons "mostly depend on defined areas in the maps", and the wind comes at "a
    preset moment", which the rider called unrealistic.
  - Opponents "automatically start riding worse" when you pressure them at the front, which he called "easily exploitable".
  - Designer: "the best is the enemy of the good"; full realism risks "an out-of-control monster".
  - A 2025 review: the AI rides better, but breaks are "reliably caught" and races feel predictable.
- **Zwift and MyWhoosh** [M]: nothing new on racing AI in 2025–26. Zwift's AI work is ride recommendations; MyWhoosh's bot features
  are unchanged since the first pass.

### Implications for tuning (my synthesis)
1. **Finishing-group targets for 12 riders** (from 6.1):

   | Measure | Flat crit | Hilly crit | Hilly road race |
   | --- | --- | --- | --- |
   | Lead group | about 8 (IQR 3–10) | about 7–8 | about 3–5 |
   | Groups | 3 | 4 | 5–7 |
   | Within 60 s | ~85–90% | ~80% | ~50% |
   | Out (DNF + lapped) | ~10% | ~10% | ~15% |

   - A crit that is really a hilly circuit race should still mostly end in a reduced bunch.
   - A small break should beat the bunch in roughly a third of flat crits.
2. **Grade:** lower grades should finish together more often in crits, through less coordinated and less committed attacks rather than
   softer surges.
3. **Wind:** echelons start at 30° yaw, which is reached with rider-height wind ≈ ½ × bike speed from the rear quarter. Model the
   leg-by-leg yaw rather than a single crosswind flag.
4. **Corners:** scale the exit surge by the speed lost in the corner and by position in the bunch (about +20 W per place further back
   in the triathlon data).
5. **AI fairness:** bots should be assertive and honest. Avoid exploitable "rides worse under pressure" logic and fixed echelon
   triggers that players learn.
