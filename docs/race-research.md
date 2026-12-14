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
