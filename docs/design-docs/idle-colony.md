# Pebble Colony design doc

- **Folder:** `games/idle-colony`
- **Doc type:** as-built (written from the code on 2026-11-27); updated 2026-12-01 for Crew (#305 step 1) and checked against the code at that change
- **Last checked against the code:** 2026-12-01, the commit that adds Crew (ticket #305). Sections not about crew or events were last checked 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/idle-colony.md](../games/idle-colony.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game. All pacing numbers come from a simulated player (`src/sim/player.ts`) in the unit tests, not from a person. Differences between the status log and the code are listed in 6.4.

**Why Crew (#305, 1 Dec 2026).** Dan played it and said it is "just tap tap tap" and needs more thinking in it. Before Crew the only decisions were which machine to buy (the bot's rule is "shortest payback", so a person could do the same by rote) and, from 400 metal, a doctrine. Crew adds a decision that changes during a rock: which machine line to staff, and when to move. It is **step 1 of 2**. Step 2, a grid of pads with adjacency bonuses, is planned and not built (5.3). One change at a time, so step 1 ships and gets cold playtests first.

## 0. Concept

- **Hook (one sentence, verb-led):** Tap a rock to mine ore, spend it on machines that light up the rock, put your crew where it pays most right now, then launch the colony to a bigger rock and choose a new doctrine for the climb.
- **Audience and session:** Idle and incremental game players who return several times a day; desktop or phone in landscape only (`orientation: "landscape"` in `src/main.ts`, GamePix included). First rock takes 25 to 33 minutes for the simulated 3-taps-a-second player (`src/sim/pacing.test.ts`); how long a person stays is not known yet (test: `?playtest=1` sessions). Offline earnings cap at 8 hours, so the design assumes return visits. Played in a portal iframe (CrazyGames and itch.io are the lead portals in the status log) or itch.io.
- **Nearest live games and the difference:** Asteroid Tycoon (CrazyGames; tap the rock, buy drones, laser drills and stations, works while you are away), Idle Space (idle colony builder), Cosmic Miners. Ours differs by a second resource (metal), three tiers of exclusive doctrines that reset at each launch, timed ore events, a crew you move between machine lines (each line rewards a different play style), and a rock that visibly fills with machines. Hook check: [research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md), section "Pebble Colony": "no real difference in the pitch", "Almost the same core loop". The hook is thin and this doc does not pretend otherwise.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Tap | Taps the rock (or Space) | Rock squashes, "+N" pop, 6 ore particles, shake 0.2, Kenney `tap` sample at volume 0.4 | A tap is worth `1 x launch bonus + 0.15 s of production` ore (`tapValue` in `src/sim/economy.ts`); about 0.3 s between taps at 3 taps/s | Ore in the counter |
| Save up | Watches the ore counter and the shop rows | A shop row lights (accent outline, full opacity) when affordable; the first drone row pulses | First drone costs 10 ore, so about 10 taps (about 3 s at 3 taps/s; the test requires under 30 s at 0.5 taps/s) | A row to tap |
| Buy | Taps a shop row | Burst of 10 particles at the row and 8 on the rock, shake 0.3, `buy` sample; or `nobuy` sample if short of ore | 1 tap per machine; no bulk buy | The machine adds ore per second and appears on the rock (up to 24 drawn per kind) |
| Goal | Reaches the highlighted goal chip | Confetti, shake 0.4, toast "Goal reached: Buy Drone", coin sound | A goal is on the board at every minute of a 20-minute run (`src/sim/ramp.test.ts`) | Next goal appears |
| Crew | (from 15 machines, any time) taps + or - on a machine line | The line's count changes; the new crew waits 4 s ("retooling", the count pulses) and then the line, taps, metal or prices improve; `buy` sample at volume 0.5 | One tap; the benefit starts 4 s later (`TUNING.crew.retool`) | A stronger line |
| Event | (every 55 to 110 s) taps a glowing vein on the rock within 10 s, or taps harder during a meteor shower, or sends crew to the line a rich seam names | Banner "Ore vein! Tap the glow" or "Seam! Crew to Smelters for x2 · 15s", pulsing ring, the seam's shop row glows; vein pays 30 s of production | First event at 40 s of live play (`TUNING.events`) | A burst of ore, or ore and metal x2 for the seam's remaining seconds |

### 1.2 Why one loop is fun on its own

The claim is that watching the numbers and the rock fill up is rewarding without the metal and doctrine layers: the first 10 minutes give the simulated player at least 100 purchases (`pacing.test.ts`) with no stretch of 60 s or more without buying something (`ramp.test.ts`), so there is always a next thing to buy. This was checked with a bot only. Not known yet whether a person finds tap, buy, repeat fun. Test: 5 cold players for 10 minutes with `?playtest=1`, count how many are still playing at minute 5 and whether they say what the next goal is.

### 1.3 Choices and risk versus reward

- **What to buy next.** Four machines: Drone (cheap, slow), Smelter, Habitat, Deep Drill (dear, fast), each with its own cost growth (table below). The simulated player buys the item with the shortest payback (`bestValue` in `src/sim/player.ts`); a human can wait for a bigger machine or buy cheap ones.
- **How much to tap.** Taps add 15% of a second of production each, so 3 taps a second add about 45% to income and 1 tap a second about 15%. A player who never taps still finishes (tested at 0.5 taps/s: first rock under 40 minutes).
- **Crew (new, #305).** A pool of crew members: 1 at the start, +1 for every 15 machines owned on this rock (at most +6), +1 for every launch, never more than 8 (`crewTotal` in `src/sim/economy.ts`, numbers in `TUNING.crew`). Each machine line has a "-" and a "+" on its shop row. Working crew `c` on a line counts as `c ^ 0.7` (diminishing returns: the second crew member adds less than the first), and each line turns that into something different: **Drones**: ore from drones +10% and taps +80% per unit; **Smelters**: ore from smelters +10% and all metal +150% per unit; **Habitats**: ore from habitats +10% and every machine price down 12% per unit (never below 70% of list); **Deep Drills**: ore from drills +15% per unit. Putting a crew member on a line costs a 4 s retool in which they do nothing; taking one off frees them at once, so moving crew costs 4 s of that person's work. The decision: tappers want Drone crew, hands-off players want ore, a player short of metal wants Smelters, and a seam can pull everyone for 15 s. Simulated players (`src/crew-balance.test.ts`, rock 1, mean of 12 event seeds measured once, 4 seeds in the test): a 3-taps-a-second player takes 19.2 minutes with no crew assigned, 10.1 with everyone on Drones, 10.6 spread over the lines and 13.4 on the top ore line; a 1-tap-a-second player 27.0 with none, 17.4 spread, 18.3 on Drones or the top ore line; a 0.3-taps-a-second player 32.4 with none, 22.3 chasing seams, 22.4 on the top ore line, 27.3 on Drones. So the best staffing differs by player type, and staffing the Smelters or Habitats alone is a weak choice (only 7 to 12% faster than no crew: 16.8 to 17.5 minutes against 19.2, 24.1 to 24.2 against 27.0, 29.2 to 29.5 against 32.4). Crew cuts the time to launch rock 1 by up to 47% for a player who uses it well; later rocks were not re-measured (6.4).
- **Metal upgrades (5, permanent).** Buy in any order; each is a flat multiplier (Magnetic pick: taps +50% for 160 metal; Hardened bits drones +25% for 600; Furnace tuning smelters +25% for 2,000; Pressure seals habitats +25% for 7,200; Diamond bits drills +25% for 24,000). Source: `UPGRADES` in `src/sim/economy.ts`.
- **Doctrine (3 tiers, exclusive, reset at every launch).** Method (400 metal): Hand mining (taps x2), Automation (all buildings +20%), Prospecting (events twice as often, veins pay triple). Expansion (2,500): Bulk orders (-45% building cost; renamed from "Cheap crews" so the word crew means only the people), Heavy industry (habitats and drills +25%), Alloys (metal x3, flat upgrades +50% stronger). Endgame (12,000): Overclock (+40% output, +25% cost), Deep survey (rock 20% smaller), Orbital relay (launches give a double permanent bonus). Risk: metal spent on a doctrine is gone at launch only in the sense that the choice resets; metal itself carries over.
- **Best strategy and why it is not the only one:** `src/doctrine.test.ts` measures differently-playing simulated players (3, 1 and 0.3 taps a second, with and without tapping every vein): in Method each option is the best for at least one player type (Hand mining for a tapper, Automation for a hands-off player, Prospecting for a hands-off player who taps every vein); Expansion options stay within 18% of each other; in Endgame Deep survey launches rock 1 soonest but Orbital relay is more than 15% faster from rock 3 on. The best combination is 25 to 55% faster than none. No dominant doctrine was found by those bots. A human may find one; not known yet.

| Machine | First cost (ore) | Cost growth per owned | Ore/s each (before launch bonus) | Metal/s each | Source |
|---|---|---|---|---|---|
| Drone | 10 | x1.15 | 0.5 | 0 | `TUNING.buildings`, `TUNING.metalPerSecond` in `src/sim/economy.ts` |
| Smelter | 150 | x1.15 | 8 | 0.005 | same |
| Habitat | 2,500 | x1.12 | 150 | 0.05 | same |
| Deep Drill | 30,000 | x1.08 | 2,800 | 0.6 | same |

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Loop | Variable timestep, economy integrates rate x seconds each frame; `dt` capped at 0.1 s by `Game` | `src/play.ts`, `packages/core/src/game.ts` |
| Input to response | Pointer read once per frame; a tap mines and spawns its pop in the same frame (about 16.7 ms at 60 Hz). Not measured end to end | `update` in `src/play.ts` |
| Rock hit area | Circle of radius 220 x 1.05 (about 231 design px) around (390, 400) | `ROCK` in `src/render.ts`, `handlePlayClick` |
| Vein hit area | 56 design px radius, 0.78 of the rock radius out from the centre | `handlePlayClick` |
| Shake | Max offset 14 px, rotation 0.008 rad, decay 1.8 per second; adds: tap 0.2, buy 0.3, event start 0.25, goal 0.4, launch 1.0; strength 0 when `prefers-reduced-motion: reduce` | `new Shake(14, 0.008, 1.8, ...)` in `src/play.ts` |
| Particles | Pool of 300; tap 6, buy 10 + 8, launch 90 | `Particles(300)` in `src/play.ts` |
| Pop texts | At most 30 at once, rise at 90 px/s for 1 s | `tapAt` in `src/render.ts` |
| Drawn machines | 24 per kind, 40 drones, 16 pads; more are counted but not drawn | `src/render.ts` |
| Save interval | Every 10 s, on tab hidden, `pagehide`, pause, launch, and a new achievement | `SAVE_EVERY_S` in `src/play.ts` |
| Buy-many, hold to repeat, coyote time, input buffer | none | not applicable |

### 1.5 Challenge and variety

There are no enemies. Challenge is how long the next purchase takes and how the rocks grow.

| Stage | What changes | Where defined |
|---|---|---|
| Rock 1 | 460,000,000 ore. Casual player: 25 to 33 minutes with no upgrades, 18 to 28 minutes with upgrades, events and no doctrine | `TUNING.rockSize`; `pacing.test.ts`, `doctrine.test.ts` |
| Rock 2 and 3 | Each rock is 6x bigger (`rockGrowth`) while the permanent bonus grows by +1 (+2 with Orbital relay). Bands tested for a casual player with no doctrine: rock 2 between 25 and 60 minutes, rock 3 under 150 minutes. Status log figures: about 21, 36 and 111 minutes; with the best doctrine about 14, 16 and 39 | `rockCapacity`, `launchMultiplier`; `doctrine.test.ts` |
| Machines | Deep Drill needs 30,000 ore; costs grow 1.15, 1.15, 1.12, 1.08 per owned | `TUNING.buildings` |
| Metal | Starts with the first Smelter; upgrades from 160 metal; first affordable within 6 minutes and all within 21 minutes for 0.5, 1 and 3 taps/s | `metal.test.ts` |
| Events | One every 55 to 110 s (weights vein 5, meteors 3, rich seam 3): vein 10 s, meteor shower 12 s (taps x4), rich seam 15 s (a random line the colony owns is named; while crew is working that line, all ore and metal x3; with no crew there it does nothing, which is the point). The rich seam replaced the old power surge (all buildings x2 with no action needed) on 1 Dec 2026 | `TUNING.events` |
| Crew | 1 crew at the start; second at 15 machines; up to 8 with launches; 4 s retool; per-line effects in 1.3 | `TUNING.crew`; `src/crew.test.ts`, `src/crew-balance.test.ts` |
| Goals | 23 listed goals: first drone, 5 built, first smelter, 15, first habitat, 30, first drill, 60, 1% mined, 100 built, then mined fractions up to "Launch!" | `GOALS` in `src/goals.ts` |

What stops one strategy working for ever: each rock is 6x bigger, so the best machine of the last rock is not enough; doctrines reset at every launch and each has a different best player type. Difficulty curve: [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md): worst gap between purchases in the first 10 minutes is 38, 36 and 28 s for 0.5, 1 and 3 taps/s; over the whole first rock with upgrades, doctrine and events it is 55, 51 and 36 s (test `src/sim/ramp.test.ts`). Whether later rocks stay interesting is not known yet.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

Figures are from the simulated best-value player at 3 taps/s unless stated; no person has timed this.

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Tap, the Drone row, the goal strip ("Buy Drone"); first drone at about 3 s (status log; the test only requires under 30 s); the Smelter row visible but dear (150 ore) | Start of play |
| Minute 5 | Smelters and Habitats bought; metal is being made; the first goal chips (5, 15 buildings) done; the first metal upgrade becomes affordable at some point under 6 minutes (`metal.test.ts`); first ore event at 40 s; the crew buttons appear on the shop rows at the 15th machine (before minute 5 for the simulated tapper; not measured) and a ghost hand taps the first "+" once per device | Ore for machines; the first Smelter starts metal |
| Minute 15 | At least 100 purchases made by minute 10; all five metal upgrades bought by 21 minutes at the latest; the first doctrine tier (400 metal) timing is not known yet | Metal; test: read the doctrine purchase time from `simulate` with `doctrine` set |
| Launch (about minute 25 to 33, or 18 to 28 with upgrades) | "Launch colony" button, new rock 6x bigger, permanent bonus x2 (x3 with Orbital relay), fresh doctrine choice | Mining the rock out (`canLaunch`) |

### 2.2 Playtime and replay

- **First session:** one rock is 25 to 33 minutes of simulated play; real first-session length is not known yet.
- **Rocks:** each launch is a new run on a rock 6x bigger; rock 3 is about 111 minutes for a casual no-doctrine player (status log, bands in `doctrine.test.ts`). Hours to see everything: not known yet. There are 12 achievements (`src/achievements.ts`), 5 upgrades, 9 doctrine options, and the number formatter runs to 12 suffixes (`src/format.ts`), so the content outlasts the three rocks that have been simulated.
- **Replay drivers:** launch with a new doctrine and a bigger crew, achievements, a goal strip that always shows the next goal, offline earnings (up to 8 hours) with a "Welcome back" screen, ore events.
- **Not present:** daily goal, leaderboards, more rocks with different resources, a research tree.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| "+N" pop, particles, sound | Each tap | About every 0.3 s when tapping at 3 per second |
| Machine bought, pop and burst | Each purchase | At least 100 in the first 10 minutes for a 3-taps-a-second player |
| "N buildings!" confetti and win sound | Every 10th building | About once a minute on average in the first 10 minutes (100 purchases in 10 minutes for the bot), then slower |
| Goal toast, confetti and coin sound | Each goal | Under 3 minutes apart (`goals.test.ts`) |
| Achievement toast (12) | Conditions in `src/achievements.ts` | Irregular |
| Ore event (vein, meteors, rich seam) | Timer, live play only | Every 55 to 110 s |
| Crew moved onto a seam | Player action, within 15 s of the banner | About one event in four is a seam: roughly ten an hour of live play |
| Launch screen: confetti 90, shake 1.0, rocket | Rock mined out | Once per 25 minutes or more |
| Welcome back screen | Returning after 60 s or more with ore gained | Per return visit |

Short-term hits (taps, purchases) are constant; the long-term goal is the launch and the next rock. The launch screen's progress bar points at the cheapest upgrade not yet bought (`src/goal.ts`).

### 2.4 Monetisation

- **Ads:** `playBreak()` on Play (GameDistribution pre-roll, no-op elsewhere); `commercialBreak()` on leaving the launch screen, "the one natural break in an idle game" (`toNewRock`); `rewardedBreak()` for "Double it" on the Welcome back screen only. No ad during play and none on the pause screen.
- **After an ad:** `showReady` always asks for a tap before play resumes, so portals that require a tap after an ad are covered.
- **Rewarded:** optional; a player can press "Collect" instead. Doubling credits the same ore once more (`mine(state, away.gained)`, capped by what is left in the rock). Free on itch.io (no ads, `hasAds` false: the video icon is hidden).
- **Ad fails:** `rewardedBreak` returns false: no bonus, "Tap to continue". The other two never block.
- No purchases and nothing sold for real money. The 2x speed boost planned earlier was not built.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.7 s to the first drawn screen on a simulated low-end phone (CPU 4x slow, 4 Mbit/s, 70 ms), [display-test-perf.md](../display-test-perf.md) (2026-11-25). Then one tap on Play, then (if the player was away 60 s or more) one tap on Collect or Double it, then the first tap on the rock, which starts play and mines in the same tap. First reward: the first "+1" pop on that tap; first purchase about 3 s later at 3 taps/s.
- What teaches the game (no wall of text): the title is two lines ("Tap a rock. Watch a colony light up on it. Launch it to a bigger one."); a prompt "Tap the rock: 10 ore buys a drone (or press Space)"; a ghost hand (`TeachOverlay` key `first-mine`) taps the rock until the player does, with a Skip button; the first shop row pulses when affordable; the goal strip shows the current goal and the next two. The ghost hand and the prompt show once per device (`taught:first-mine`). At the 15th machine the crew buttons appear and a second ghost hand taps the first "+" (key `taught:crew`, with the same quiet Skip), while the bottom-left line reads "Tap + to use your crew"; it ends when the player assigns any crew or skips.

### 3.2 Screens and hierarchy

Screens: title (Play), welcome back (Collect, Double it), "ready" prompt (tap the rock), play, pause overlay ("Your colony keeps mining", tap to resume), Upgrades (tabs: Upgrades, Doctrine, Achievements, with Back), launch screen. The layout is a fixed 1280 x 720 design area, letterboxed (no `fit: "expand"` here).

```
Play screen (1280 x 720 design px, letterboxed)
+----------------------------------------------------------------------------------+
| 12.4k ore         [Buy Smelter][  15 built  ][Buy Habitat]      [mute 88][pause 88]|
| +340/s . launch bonus x2     goal chips: 232 x 74 at x 320, 560, 800            |
| Metal 12 . +0.4/s                          "Ore vein! Tap the glow" (centre, y 172) |
|                                         +-------------------------------------------+
|             .-"""""""-.                 | Drone  x12      1.4k   [ - ]  2  [ + ]    |
|           .'  rock      '.   (drones    | +0.5/s each                               |
|          /  r = 220       \   orbit,    +-------------------------------------------+
|         |   tap anywhere   |  machines  | Smelter  x3      220   [ - ]  0  [ + ]    |
|          \                /   drawn on  | Habitat  x0     2.5k   [ - ]  0  [ + ]    |
|           '.            .'    the rock) | Deep Drill  x0   30k   [ - ]  0  [ + ]    |
|             '-.......-'                 +-------------------------------------------+
| Crew 0 free of 2                                         | Launch                   |
| [ Upgrades ]   [=======-----------]  Rock 3.2% mined .  | Mine out the rock to     |
|  (Upgrades! when something is affordable)  about 24m 10s | launch                   |
+----------------------------------------------------------------------------------+
Before the 15th machine the rows are the old shape: 460 x 100 at x 790, cost on the right, no crew line.
From the 15th machine (or any crew assigned) rows are 600 x 100 at x 650, y 104, 216, 328, 440: tap area to buy 336 wide at the left (name, per-machine rate, cost), then "-" at x+346 and "+" at x+504, each 88 x 88, with the crew count between. Launch button 460 x 110 at x 790, y 560. "Crew N free of M" at (24, 566). A rich seam outlines its row in the glow colour.
```

```
Launch screen (the end of a rock: overlay over the dimmed play screen)
+----------------------------------------------------------------------------------+
|                                                                       [mute]      |
|                          COLONY LAUNCHED!            <- title 72 px, y 170       |
|                  Permanent bonus: x3 production (was x2)                           |
|                  Next rock: 2.8B ore                  <- body, y 330              |
|                   [=====--------] Next upgrade: Diamond bits  310 / 24000 metal    |
|                              (rocket animation, y about 505 to 545)                |
|                                                                   [Rate]          |
|                                                                   [More games]    |
|                                                         (itch only, right column) |
|                       Tap to land on the new rock       <- prompt, y 640          |
+----------------------------------------------------------------------------------+
```

What the player must read, in priority order: (1) the current goal chip and its progress fill, (2) which shop row is affordable (full opacity and outline) and its cost, (3) the ore counter and income per second, (4) the rock progress line with time to launch, (5) the event banner when one is live (a vein lasts 10 s, a seam 15 s) and the glowing row it names, (6) how many crew are free, (7) metal and the "Upgrades!" badge. Text sizes in `src/play.ts`: ore counter 52 px, all other HUD, shop and goal text 31 px or more (shop cost 34). Tap targets: shop rows 460 x 100 (336 x 100 to buy once crew shows) plus a "-" and a "+" of 88 x 88 on each row, pause and mute 88 x 88, Upgrades 220 x 88, Launch 460 x 110, upgrade rows 1200 x 88, doctrine cards 380 x 120. No wireframe of the Welcome back screen is given: it is two lines of text and the Collect and Double it buttons (400 x 88 each).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Affordable rows differ by opacity (1 vs 0.55) and an outline as well as fill; events carry text banners ("Meteor shower! Taps pay more"); upgrades show "Bought" as text | Machine kinds on the rock differ by colour (sand, fire, glow, crystal) and shape cues were not checked; no colour-blind option, not simulated |
| Text size | HUD text is 31 px or more, matching the design-system minimum | No text scale setting. Long goal labels shrink to fit their chip |
| Controls | Mouse, touch, or Space to mine; Esc or P to pause; M to mute | No keyboard way to buy, choose doctrine, open Upgrades or assign crew; no remapping. A vein needs a pointer tap within 10 s |
| Audio cues | Every sound has a visual twin (pops, banners, toasts); mute button and M key | No separate music control |
| Motion | `prefers-reduced-motion: reduce` sets shake strength to 0 (`src/play.ts`) | Confetti, particles and rocket animation still play under reduced motion; no in-game switch |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Tap the rock, tap shop rows and buttons | Landscape only: an upright phone shows the rotate notice and sets `game.blocked`, which pauses play. Canvas is inset by the safe area (`packages/core/src/safe-area.ts`); the status log says this was not done, the shared `Game` now does it. Not tested on a notched phone |
| Desktop | Mouse click, Space to mine, Esc or P to pause, M to mute | Fixed 16:9 letterbox with the background colour around it |
| Portal iframe | Same as desktop | Footer strip with a privacy line under the canvas. Behaviour at the smallest portal iframe sizes: not known yet (display tests used `iphone-15-landscape` only) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy): fire, calm, dark, medium, with the material set stone, fire, glow, gold, art direction **Ink sketch** in its chalk-on-slate form (#268), hue shift 40 and action shift -60 (`scripts/design/briefs.mjs`, applied to `src/theme.ts`): dark warm umber slate background (`#302412`), chalk-white text, sage primary (`#9dc494`), Patrick Hand 400 for titles and buttons and Nunito 600 for body. Every shape has a wobbling chalk outline drawn twice with a softened colour wash inside and a few hatch strokes for shade (`inkRect`, `inkCircle`, `inkPoly` in `packages/core/src/art-ink-neon.ts`); the wobble is seeded, so a shape keeps its outline from frame to frame. A lumpy stone rock (fixed sum of sines, so every colony has the same outline) on a star field, hatched on its lower right, with gold ore, fire-coloured smelters, glow habitats and crystal drills. The mechanic is "the rock fills up", so the picture is the progress bar: machines and orbiting drones appear on the rock as they are bought, and the rock shrinks to 75% of its size as it is mined out (`ColonyView.draw` in `src/render.ts`). Upgrade cards, tabs and the launch button are ink boxes. Text stays at 31 units or more and buttons at 88; layout, economy and first-minute flow are unchanged.

Visual critique (`node scripts/design/critique-shots.mjs idle-colony`, 29 Nov 2026, rubric in `docs/visual-quality-rubric.md`): hierarchy 2, depth 2, cohesion 3, thumbnail 2, total 9 of 12. Scored by the agent that drew the art, because no second agent was available. Screenshots and `critique.md` are kept in `test-results/critique/idle-colony/` (not committed). Phone-size check at 852 x 393 and 315 x 250 done; text 31 units or more and 88 unit buttons come from the unchanged type scale and `Button`.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Tap the rock | Squash, "+N" pop, 6 particles, shake 0.2 | Kenney `tap` sample, volume 0.4 |
| Buy a machine | 10 particles at the row, 8 on the rock, shake 0.3 | Kenney `buy` sample, volume 0.6 |
| Cannot afford | none | Kenney `nobuy` sample, volume 0.5 |
| Every 10th building | Confetti, shake 0.55, toast "N buildings!" | Synth "win", volume 0.5 |
| Goal or achievement | Confetti, shake 0.4 or 0.3, toast | Synth "coin" |
| Event starts | Vein glow, ring or streaks; shake 0.25 | Synth "coin" (vein) or "win" (others), volume 0.4 |
| Launch | 90 confetti, shake 1.0, rocket animation | Kenney `launch` sample, volume 0.7 |
| Music | none visible | Generated loop `pebbleColony` preset, on while playing and on the Upgrades screen |

Audio sources and licences: four Kenney Interface Sounds in `public/sfx/` (CC0 per the status log; [audit-2026-11-25.md](../audit-2026-11-25.md) item R3 notes no credits file to verify this), synth fallbacks from `GameAudio`, music generated from theory rules in `packages/core/src/music-presets.ts` and not yet approved by ear. Fonts under SIL OFL. Loudness not measured. Tap and buy sound quality by ear is still unchecked. Silent on purpose: title and paused screens (music off).

### 4.3 Shareable moments

- The launch: confetti, rocket and the "x3 production" line; a rock covered in lit machines with drones orbiting; a meteor shower with streaks and a pulsing ring.
- Assets that exist: `release/itch-covers/pebble-colony-cover-630x500.png` and preview videos `release/preview-videos/webm/idle-colony-16x9-1280x720.webm`, `-1x1-1080x1080.webm`, `-2x3-1080x1620.webm`. What those files show was not checked for this doc.
- No share button or share text in the game.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS `Graphics` and `Text`, no sprites and no physics. The economy (`src/sim/economy.ts`) is pure functions of state and seconds, so offline earnings call the same `advance` as live play and a 90 s step equals 21,600 steps of 1/240 s (`src/rate-audit.test.ts`). It uses `@bg/core` `Game`, `Scene`, `Button`, `MuteButton`, `MusicBed`, `TeachOverlay`, `EndPanel`, `Particles`, `Shake`, `Rng`, `SafeStorage`. Not fixed-step: production is linear in time so frame rate does not change totals, which the rate audit checks at 30, 60, 144 and 240 Hz. Deterministic parts: ore events from a seeded `Rng` (`stepEvent`), but the seed is `hashSeed("colony-events-" + Date.now())` per session, so event order differs between sessions; the simulated player uses a fixed seed.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.7 s to first drawn screen (CPU 4x slow, 4 Mbit/s, 70 ms) | `e2e/perf-report.mjs`, [display-test-perf.md](../display-test-perf.md), 2026-11-25 |
| Frame rate | not set in the repo | Idle first screen median 16.7 ms, p95 33.3 ms on the same setup; with 100 or more machines on screen: not known yet | same; test needed: frame recording at minute 20 of a run |
| Bundle size | 1.5 MB gzip per build | 247.1 KB gzip (827.5 KB raw, 6 files), about 16% of the budget | `npm run perf:bundle`, [performance.md](../performance.md), 2026-11-25 |
| Memory | not set | not known yet | test: heap snapshot after 30 minutes |
| Worst-case entities | not set | Drawn machines capped at 24 per kind, 40 drones, 16 pads; particles pool 300; pop texts 30. Save file: under 1 KB (tested) | `src/render.ts`, `progress.test.ts` |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Tap, 4 machines, launch with +100% bonus, offline earnings | In | The loop |
| Metal and 5 upgrades; 3 tiers of doctrine | In | Add decisions on top of one-click buying |
| 3 ore events, 12 achievements, goal strip | In | Retention and first-session direction |
| Music (generated) and Kenney samples | In (the status log says no music; the code has `MusicBed`) | Added after the log |
| Hand-tuned feel of pops and sound | Not done | Needs a person |
| **Crew** (pool, per-line effects, 4 s retool, rich seam event) | In (#305 step 1, 1 Dec 2026) | Adds a decision that changes during a rock; bot-tested for no dominant allocation, **not yet played by a person** |
| **Pad grid with adjacency bonuses** (step 2) | **Next, not built** | Machines would sit on pads on the rock and neighbours would boost each other, so where you build matters, not only what. One change at a time: wait for cold playtests of Crew first. **Blocked on a design decision (1 Dec 2026):** a bot owns about 55 to 86 Habitats and 92 to 138 Deep Drills at launch (rocks 1 to 3, 3, 1 and 0.3 taps/s, `simulate` with crew on the top line) and buys about 50 and 85 of them in the first 10 minutes. Pads that each hold one machine (8 at the start, 16 at most) would cut those counts about tenfold and ask for 140 placement taps in the first 10 minutes, so it needs either a rebalance of the two lines (about a tenth the machines at about ten times the output and price) or pads that act as zones for a line, which is close to a second crew allocation. Not built until Dan chooses |
| Swipe between panels, 2x speed reward | Cut | Rock and shop fit side by side at 1280 x 720; ad kept to one reward |
| Buy x10 or max button | Not built | Not planned; see 6.4 |
| More rocks with ice or crystal, research tree | Not built | After real players |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden: `pause()` (if playing), `gameplayStop`, save. The economy keeps running while paused (the overlay says "Your colony keeps mining") and on return the time away is credited with `advance`. Events run only in live play. An ad sets `game.paused` and mutes; the economy is not advanced during the ad. Upright phone pauses via `game.blocked` |
| Ad calls | `playBreak` on Play; `commercialBreak` leaving the launch screen; `rewardedBreak` for "Double it"; `gameplayStart` on the tap that starts play; `gameplayStop` on pause and launch |
| Saved data (keys, contents) | `game.storage` namespace `pebble-colony`, key `colony`, save version 5: ore, mined, building counts by id, launches, total mined, taps, `lastSeen` wall clock, metal, metal total, upgrades by id, veins tapped, achievements, doctrine per tier, crew per line by building id. Events and the retool wait are not saved (loaded crew works at once; a crew count above the pool is trimmed). Older saves load with every crew member unassigned (`src/crew.test.ts`). Plus `taught:first-mine` and the audio mute setting. CrazyGames saves through its data module |
| Storage blocked | `SafeStorage` keeps the colony in memory for the session: play and offline credit within the session work, everything is lost on reload, and the player is not told. The page footer still says progress is saved |
| Age rating | Not known yet. Content: no violence, no chat, no purchases. Test: fill in each portal's questionnaire at upload |

## 6. Document quality

### 6.1 Glossary and exact names

- **Ore:** the currency that buys machines; also what is mined from the rock.
- **Metal:** the second resource, made by Smelters, Habitats and Deep Drills; buys upgrades and doctrine.
- **Machine or building:** Drone, Smelter, Habitat, Deep Drill. Counts reset at launch.
- **Rock:** the asteroid being mined; `rockCapacity` ore, 460,000,000 x 6 to the power of launches, times a Deep survey factor of 0.8.
- **Launch:** the prestige: with the rock mined out, buildings and ore reset, launches +1, the permanent multiplier becomes `1 + (1 + relay bonus) x launches`.
- **Launch bonus:** that permanent multiplier on building output and on the base tap.
- **Upgrade:** a one-time metal purchase, kept through launches. **Doctrine:** one of three exclusive options in each of three tiers, cleared at every launch.
- **Event:** vein, meteor shower or rich seam. **Vein:** a tappable glow on the rock for 10 s. **Rich seam:** for 15 s a machine line is named; while crew is working that line all ore and metal are x3.
- **Crew:** the people you assign to machine lines (never the old doctrine "Cheap crews", now "Bulk orders"). **Pool:** crew you have (1, +1 per 15 machines up to +6, +1 per launch, at most 8). **Working crew:** assigned crew whose 4 s **retool** is over. **Free crew:** pool minus assigned.
- **Goal:** a chip on the top strip (23 in `GOALS`); never blocks anything.
- **Away credit:** ore made while the game was not running, capped at 8 hours (`offlineCapSeconds`), shown on the Welcome back screen if 60 s or more.
- **Number format:** 950, 12.4k, 3.1M, rounded down, scientific notation past 12 suffixes (`src/format.ts`).

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | There is no failure. The nearest event is mining the rock out: production stops at the cap, the Launch button pulses, and "Mined out!" appears on taps. Production does not continue past the cap, so launch is the only way to progress |
| Restart mid-run | There is no restart. Launching resets machines and ore. `?reset` (dev only) clears the save. There is no player-facing reset |
| Tab hidden or ad playing | Hidden: pause overlay and save; the time away is credited on return (live, not only on reload). Ad: the game is paused and muted |
| Ad fails to load | Play and the launch break continue; a failed "Double it" gives no bonus and shows "Tap to continue" |
| Storage blocked or save corrupt | Blocked: memory only, progress lost on reload, no warning. Corrupt or wrong-shaped: `fromSave` returns a new colony if the value is not an object; invalid numbers become 0, unknown achievement ids and out-of-range doctrine choices are dropped; v1 to v3 saves load (tested). A clock moved backwards credits 0 s; moved forward credits at most 8 hours |
| Resize or rotate | Letterboxed layout rescales; an upright phone gets the rotate notice and pauses |
| Crew buttons | "+" with no free crew, or "-" with none on the line: `nobuy` sample, nothing changes. Assigned crew survive pause, hidden tab and offline time (they keep working; the retool timer runs during offline time). A launch clears all assignments and the pool is one bigger. A save with more crew than the pool is trimmed on load |
| Double tap or key mash | Each tap mines; there is no tap cap (a fast clicker earns proportionally more, 15% of a second of production per tap). Tapping a shop row twice buys twice if ore allows. Mute taps never mine |
| Soft-lock possible? | None found. With 0 ore and no machines a tap still mines 1 ore. After the rock is mined out the only action is Launch. If every doctrine tier is chosen and every upgrade bought, metal simply piles up with no sink |

### 6.3 Success measures

Shared Stage 3 lines from [game-quality-framework.md](../game-quality-framework.md); no Pebble Colony specific number is set. The status log names next-day return as the number to watch on CrazyGames (10 to 15% is described there as strong).

| Measure | Pass line | How measured |
|---|---|---|
| Cold start | 4 of 5 testers tap the rock without help | `?playtest=1` log (`attachPlaytest("idle-colony")`, itch and local builds) and the `taught:first-mine` flag |
| Second visit | 3 of 5 return for a second session; next-day return 10% or more | Not measurable with the playtest log (it records one page session); portal dashboards after launch |
| Session length | Median 8 minutes or more | `sessionMs` in the playtest summary; itch analytics |
| First goal | "Buy Drone" reached within 10 s of the first tap | Derived about 3 s for the bot; no log event exists for goals, so a person must watch |
| Phone test | No layout break, no accidental scroll or zoom | Real phone in landscape; not done |
| Crew is a decision (new) | At least 3 of 5 cold players change a crew assignment unprompted within 10 minutes of the crew buttons showing; none say they did not understand what the buttons do | `?playtest=1` log has no crew event yet (to add); observe five players |

### 6.4 Status, risks and open questions

Status: as-built, 2026-11-27, commit e9c712f; Crew added 2026-12-01 (#305 step 1). After Crew: `npx vitest run games/idle-colony` passes with the new `crew.test.ts` (balance and rules) and `crew-balance.test.ts`; the pacing, ramp, doctrine and rate-audit tests are unchanged and pass because they run with no crew assigned. Not hand-played by anyone but the author, and the crew screens were only checked in screenshots. `npx vitest run games/idle-colony` (with three other games) passed 223 tests in 22 files on 2026-11-27. Not hand-played by anyone but the author.

**Crew over three rocks (measured 1 Dec 2026, #305, simulated players, upgrades on, events modelled, mean of 3 event seeds, minutes to launch; one-off script, not a test).** The bands in `doctrine.test.ts` run with no crew and are unchanged.

| Player | Policy | Rock 1 | Rock 2 | Rock 3 |
|---|---|---|---|---|
| 3 taps/s | none | 19.0 | 33.6 | 105.4 |
| 3 taps/s | best (all crew on Drones) | 10.2 | 15.1 | 44.8 |
| 1 tap/s | none | 27.3 | 48.4 | 150.0 |
| 1 tap/s | best (spread on rock 1; Drones on rocks 2 and 3) | 17.4 | 29.3 | 90.8 |
| 0.3 taps/s | none | 32.8 | 58.5 | 183.3 |
| 0.3 taps/s | best (top ore line, or chase) | 22.3 | 36.1 | 112.5 |

- Crew cuts rock 1 by 32 to 46%, and rocks 2 and 3 by 38 to 57%: it helps more later, not less. Each rock still takes longer than the one before for every policy, so crew does not make later rocks trivial. With a doctrine as well (Hand mining, Heavy industry, Orbital relay) the 3-taps player with all crew on Drones launches rock 3 at 14.6 minutes against 36.3 with none, so an engaged player now sees three rocks in about half an hour of play.
- Who wins: Drones for the 3 and 1 taps players, the top ore line (or chasing seams) for the 0.3 taps player, spreading for the casual player on rock 1 only. No single policy is best for all three.
- **Weak lines:** staffing only Smelters or only Habitats beats no crew by 9 to 12% on rock 1 but by 1 to 6% on rock 3 (36.0 and 34.3 against 36.3 with the doctrine above). Smelter crew speeds up metal, and once every upgrade and doctrine tier is bought metal has no use; Habitat crew only trims prices. Not tuned: the fix is a design choice (a metal sink, or a stronger cost effect), not a number. Step 2 could supply the sink if clearing a pad cost metal. Open.
- **Rich seam:** before the tune, chasing seams (moving all crew onto the named line) was only 0 to 2% faster than never moving (rock 1: 9.2 against 9.3 minutes for the 3 taps player). Seams were too rare and too small to matter. Tuned: weight 2 to 3 and boost x2 to x3; chasing is now 1 to 4.5% faster. It is still not a reflex: all crew on Drones beats chasing for the tapper (9.8 against 12.7 minutes). Whether a person sees it as a choice is not known.

Differences from the status log: the log says "No music" (code has a generated music bed); says safe-area insets are not handled (the shared `Game` insets the canvas); says only the Welcome back screen has a reward (still true); its "Changed from the plan" line says one resource (ore) only and no metal, which later sections of the same log replace (code: metal, upgrades and doctrine exist); it names a `TODO(sound)` marker in `src/play.ts` that is no longer in the code.

| Risk or question | Test that would answer it |
|---|---|
| The core loop is the same as the nearest competitor (hook check says so); the metal, doctrine, events and crew layers are the only difference | Cold playtest: ask players what is different from other idle games they know |
| Crew might still feel like "tap tap tap with a menu": the best staffing is guessable (put everyone on Drones if you tap, on the top ore line if you do not) | Cold playtest, 5 players: count assignments changed in 10 minutes, ask what they would do differently; success line in 6.3. If most never touch it, step 2 (pad grid) needs to carry the weight, or crew should unlock earlier |
| Crew cuts rock 1 by up to 47% of its time for a bot that uses it, and later rocks were not re-measured; the 6x rock growth was balanced without crew | Run `simulate` with a crew policy for rocks 2 and 3 and compare with the bands in `doctrine.test.ts`; retune `rockGrowth` if rock 3 drops well under an hour |
| A rich seam is the old "power surge" with one extra action; bots gain only 1 to 4.5% by chasing it and the tapper does better to stay on Drones, so it may be too weak to notice rather than a reflex | Cold playtest: count seams answered; if few notice, raise the boost or the pay-off again |
| Crew UI adds a second control row to each shop row at 15 machines, and the rows get wider and move left; not checked on a real phone | Phone playtest at 852 x 393: can a thumb hit "-" and "+" without hitting buy; screenshots were checked at 1280 x 720 and 852 x 393 only |
| Staffing only Smelters or Habitats is only 7 to 12% faster than no crew for the bots, so two of the four lines are weak choices on their own | Watch whether players mix lines; raise `TUNING.crew.lines` for those lines if nobody does |
| Launching gets worse each time: rock 3 takes about 111 minutes with no doctrine and each rock is slower than the one before, even with the best doctrine (`doctrine.test.ts`), so the prestige may feel like a punishment | Play rock 2 and 3 with a person; measure whether they launch again |
| No buy-many button: about 100 purchases in the first 10 minutes means 100 separate taps on shop rows | Count taps per minute in a playtest; compare with a x10 buy button |
| The pause button does not stop the economy and "pause" for a portal still counts production; a portal reviewer may expect pausing to pause | Check CrazyGames and GamePix review notes for idle games; read the pause rule in [crazygames-checklist.md](../crazygames-checklist.md) |
| Blocked storage loses everything on reload with no message, in a game whose point is returning | Open the game in a private window; decide whether to show a banner using `game.storage.persistent` |
| Veins need a pointer tap within 10 s: players who look away miss them and keyboard-only players cannot take them | Cold playtest: count veins tapped per event |
| Tapping adds 15% of a second of production per tap, so an auto-clicker adds a bounded bonus (about +45% at 3 taps/s) but unlimited tapping rates are not capped | Decide whether to cap tap rate; test with 20 taps/s in `simulate` |
| Event order differs between sessions (seeded from the clock), so a rare bug cannot be replayed | Log the seed in `?playtest=1` mode |
| Frame time with 100 or more machines drawn, and memory after 30 minutes, are unmeasured | Frame recording and heap snapshot on a phone |
| Tap and buy sound quality is unlistened | Dan listens, or a cold playtest comment |
| Not known whether the Doctrine tab reads as a decision, or whether the Upgrades button badge is noticed | Cold playtest, count players who open Upgrades by minute 10 |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook is verb-led and names the twist (launch, doctrine); its weakness is stated in 0.3 |
| 0.2 | 1 | Landscape, portals and the 8-hour offline design given, but first-session length and audience are admitted unknown |
| 0.3 | 2 | Three named games, the differences, the link, and the hook-check verdict quoted |
| 1.1 | 2 | 1.1 table with action, feedback, seconds, reward, and tap value formula |
| 1.2 | 1 | Bot evidence of no 60 s dead gap is given; fun for a person is marked not known yet |
| 1.3 | 2 | Machine table, upgrade and doctrine list with costs, the crew rules and per-line effects with numbers, and two balance tests (doctrine and crew) showing no dominant option for bots; crew not yet shown to matter to a person |
| 1.4 | 2 | 1.4 table gives shake, particle, hit area and save numbers; latency honestly unmeasured |
| 1.5 | 2 | 1.5 table by stage, rock growth bands, events and the ramp test figures |
| 2.1 | 1 | Table is built from test bands and the status log; minute 1, 5, 15 are approximate and doctrine timing is not known |
| 2.2 | 1 | First rock and rock 3 are quantified, but only for a bot; hours to see everything is not known yet |
| 2.3 | 2 | 2.3 table with trigger and interval; the 10-building interval is marked unmeasured |
| 2.4 | 2 | 2.4 lists each ad call, who triggers it, the tap after an ad, and what a failed ad does |
| 3.1 | 2 | 2.7 s load measured, taps to first ore, ghost hand and prompt described |
| 3.2 | 2 | Two wireframes with coordinates from the layout code, priorities, text sizes and tap sizes |
| 3.3 | 2 | 3.3 table says what is and is not done, including confetti under reduced motion and no keyboard buying |
| 3.4 | 2 | 3.4 table with phone, desktop and iframe, untested items named |
| 4.1 | 2 | Brief values, Ink sketch (chalk) rules, why the picture is the progress bar, and a passing visual critique |
| 4.2 | 2 | 4.2 table per action with samples and volumes; licence caveat and unlistened music stated |
| 4.3 | 1 | Moments and asset paths listed, but contents of the cover and videos were not checked |
| 5.1 | 2 | 5.1 explains pure economy, shared offline code and the rate audit, and the seeded events caveat |
| 5.2 | 1 | Load, bundle and idle frame measured; no frame target, no memory, no late-game frame figure |
| 5.3 | 2 | 5.3 table with status and a reason per row |
| 5.4 | 2 | 5.4 table: pause behaviour, ad calls, exact save contents, blocked storage, age rating unknown |
| 6.1 | 2 | 6.1 defines every term and unit; no banned words in prose |
| 6.2 | 2 | 6.2 table gives actual behaviour per row including clock changes and the mined-out state |
| 6.3 | 1 | Only shared lines plus next-day return; the first goal and second visit are not measurable with the existing log |
| 6.4 | 2 | Status, date, differences from the log and seventeen risks each with a test (six added with Crew) |

**Total:** 47 of 54 (87%). **Result:** pass. **Crew (#305 step 1, 1 Dec 2026) did not change any score** (scores stay as of 27 Nov except the reasons for 1.3 and 6.4): the new numbers are from bots only, so 1.2 stays 1. **Gaps to close:** 0.2, 1.2, 2.1, 2.2, 4.3, 5.2 and 6.3 need real player data (cold playtests, `?playtest=1`), a late-game frame and memory measurement, and a look at the cover and videos. In the game itself: step 2 of #305 (pad grid with adjacency bonuses, not built); add a buy-x10 or max button; show a banner when storage is blocked; reconsider the 6x rock growth against a +1 bonus (rock 3 at about 111 minutes); give keyboard access to buying and veins; decide whether pause should stop production for portal review.
