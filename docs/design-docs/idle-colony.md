# Pebble Colony design doc

- **Folder:** `games/idle-colony`
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/idle-colony.md](../games/idle-colony.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game. All pacing numbers come from a simulated player (`src/sim/player.ts`) in the unit tests, not from a person. Differences between the status log and the code are listed in 6.4.

## 0. Concept

- **Hook (one sentence, verb-led):** Tap a rock to mine ore, spend it on machines that light up the rock, then launch the colony to a bigger rock and choose a new doctrine for the climb.
- **Audience and session:** Idle and incremental game players who return several times a day; desktop or phone in landscape only (`orientation: "landscape"` in `src/main.ts`, GamePix included). First rock takes 25 to 33 minutes for the simulated 3-taps-a-second player (`src/sim/pacing.test.ts`); how long a person stays is not known yet (test: `?playtest=1` sessions). Offline earnings cap at 8 hours, so the design assumes return visits. Played in a portal iframe (CrazyGames and itch.io are the lead portals in the status log) or itch.io.
- **Nearest live games and the difference:** Asteroid Tycoon (CrazyGames; tap the rock, buy drones, laser drills and stations, works while you are away), Idle Space (idle colony builder), Cosmic Miners. Ours differs by a second resource (metal), three tiers of exclusive doctrines that reset at each launch, timed ore events, and a rock that visibly fills with machines. Hook check: [research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md), section "Pebble Colony": "no real difference in the pitch", "Almost the same core loop". The hook is thin and this doc does not pretend otherwise.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Tap | Taps the rock (or Space) | Rock squashes, "+N" pop, 6 ore particles, shake 0.2, Kenney `tap` sample at volume 0.4 | A tap is worth `1 x launch bonus + 0.15 s of production` ore (`tapValue` in `src/sim/economy.ts`); about 0.3 s between taps at 3 taps/s | Ore in the counter |
| Save up | Watches the ore counter and the shop rows | A shop row lights (accent outline, full opacity) when affordable; the first drone row pulses | First drone costs 10 ore, so about 10 taps (about 3 s at 3 taps/s; the test requires under 30 s at 0.5 taps/s) | A row to tap |
| Buy | Taps a shop row | Burst of 10 particles at the row and 8 on the rock, shake 0.3, `buy` sample; or `nobuy` sample if short of ore | 1 tap per machine; no bulk buy | The machine adds ore per second and appears on the rock (up to 24 drawn per kind) |
| Goal | Reaches the highlighted goal chip | Confetti, shake 0.4, toast "Goal reached: Buy Drone", coin sound | A goal is on the board at every minute of a 20-minute run (`src/sim/ramp.test.ts`) | Next goal appears |
| Event | (every 55 to 110 s) taps a glowing vein on the rock within 10 s, or taps harder during a meteor shower | Banner "Ore vein! Tap the glow", pulsing ring; vein pays 30 s of production | First event at 40 s of live play (`TUNING.events`) | A burst of ore |

### 1.2 Why one loop is fun on its own

The claim is that watching the numbers and the rock fill up is rewarding without the metal and doctrine layers: the first 10 minutes give the simulated player at least 100 purchases (`pacing.test.ts`) with no stretch of 60 s or more without buying something (`ramp.test.ts`), so there is always a next thing to buy. This was checked with a bot only. Not known yet whether a person finds tap, buy, repeat fun. Test: 5 cold players for 10 minutes with `?playtest=1`, count how many are still playing at minute 5 and whether they say what the next goal is.

### 1.3 Choices and risk versus reward

- **What to buy next.** Four machines: Drone (cheap, slow), Smelter, Habitat, Deep Drill (dear, fast), each with its own cost growth (table below). The simulated player buys the item with the shortest payback (`bestValue` in `src/sim/player.ts`); a human can wait for a bigger machine or buy cheap ones.
- **How much to tap.** Taps add 15% of a second of production each, so 3 taps a second add about 45% to income and 1 tap a second about 15%. A player who never taps still finishes (tested at 0.5 taps/s: first rock under 40 minutes).
- **Metal upgrades (5, permanent).** Buy in any order; each is a flat multiplier (Magnetic pick: taps +50% for 160 metal; Hardened bits drones +25% for 600; Furnace tuning smelters +25% for 2,000; Pressure seals habitats +25% for 7,200; Diamond bits drills +25% for 24,000). Source: `UPGRADES` in `src/sim/economy.ts`.
- **Doctrine (3 tiers, exclusive, reset at every launch).** Method (400 metal): Hand mining (taps x2), Automation (all buildings +20%), Prospecting (events twice as often, veins pay triple). Expansion (2,500): Cheap crews (-45% building cost), Heavy industry (habitats and drills +25%), Alloys (metal x3, flat upgrades +50% stronger). Endgame (12,000): Overclock (+40% output, +25% cost), Deep survey (rock 20% smaller), Orbital relay (launches give a double permanent bonus). Risk: metal spent on a doctrine is gone at launch only in the sense that the choice resets; metal itself carries over.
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
| Events | One every 55 to 110 s (weights vein 5, meteors 3, surge 2): vein 10 s, meteor shower 12 s (taps x4), power surge 15 s (buildings x2) | `TUNING.events` |
| Goals | 23 listed goals: first drone, 5 built, first smelter, 15, first habitat, 30, first drill, 60, 1% mined, 100 built, then mined fractions up to "Launch!" | `GOALS` in `src/goals.ts` |

What stops one strategy working for ever: each rock is 6x bigger, so the best machine of the last rock is not enough; doctrines reset at every launch and each has a different best player type. Difficulty curve: [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md): worst gap between purchases in the first 10 minutes is 38, 36 and 28 s for 0.5, 1 and 3 taps/s; over the whole first rock with upgrades, doctrine and events it is 55, 51 and 36 s (test `src/sim/ramp.test.ts`). Whether later rocks stay interesting is not known yet.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

Figures are from the simulated best-value player at 3 taps/s unless stated; no person has timed this.

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Tap, the Drone row, the goal strip ("Buy Drone"); first drone at about 3 s (status log; the test only requires under 30 s); the Smelter row visible but dear (150 ore) | Start of play |
| Minute 5 | Smelters and Habitats bought; metal is being made; the first goal chips (5, 15 buildings) done; the first metal upgrade becomes affordable at some point under 6 minutes (`metal.test.ts`); first ore event at 40 s | Ore for machines; the first Smelter starts metal |
| Minute 15 | At least 100 purchases made by minute 10; all five metal upgrades bought by 21 minutes at the latest; the first doctrine tier (400 metal) timing is not known yet | Metal; test: read the doctrine purchase time from `simulate` with `doctrine` set |
| Launch (about minute 25 to 33, or 18 to 28 with upgrades) | "Launch colony" button, new rock 6x bigger, permanent bonus x2 (x3 with Orbital relay), fresh doctrine choice | Mining the rock out (`canLaunch`) |

### 2.2 Playtime and replay

- **First session:** one rock is 25 to 33 minutes of simulated play; real first-session length is not known yet.
- **Rocks:** each launch is a new run on a rock 6x bigger; rock 3 is about 111 minutes for a casual no-doctrine player (status log, bands in `doctrine.test.ts`). Hours to see everything: not known yet. There are 12 achievements (`src/achievements.ts`), 5 upgrades, 9 doctrine options, and the number formatter runs to 12 suffixes (`src/format.ts`), so the content outlasts the three rocks that have been simulated.
- **Replay drivers:** launch with a new doctrine, achievements, a goal strip that always shows the next goal, offline earnings (up to 8 hours) with a "Welcome back" screen, ore events.
- **Not present:** daily goal, leaderboards, more rocks with different resources, a research tree.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| "+N" pop, particles, sound | Each tap | About every 0.3 s when tapping at 3 per second |
| Machine bought, pop and burst | Each purchase | At least 100 in the first 10 minutes for a 3-taps-a-second player |
| "N buildings!" confetti and win sound | Every 10th building | About once a minute on average in the first 10 minutes (100 purchases in 10 minutes for the bot), then slower |
| Goal toast, confetti and coin sound | Each goal | Under 3 minutes apart (`goals.test.ts`) |
| Achievement toast (12) | Conditions in `src/achievements.ts` | Irregular |
| Ore event (vein, meteors, surge) | Timer, live play only | Every 55 to 110 s |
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
- What teaches the game (no wall of text): the title is two lines ("Tap a rock. Watch a colony light up on it. Launch it to a bigger one."); a prompt "Tap the rock: 10 ore buys a drone (or press Space)"; a ghost hand (`TeachOverlay` key `first-mine`) taps the rock until the player does, with a Skip button; the first shop row pulses when affordable; the goal strip shows the current goal and the next two. The ghost hand and the prompt show once per device (`taught:first-mine`).

### 3.2 Screens and hierarchy

Screens: title (Play), welcome back (Collect, Double it), "ready" prompt (tap the rock), play, pause overlay ("Your colony keeps mining", tap to resume), Upgrades (tabs: Upgrades, Doctrine, Achievements, with Back), launch screen. The layout is a fixed 1280 x 720 design area, letterboxed (no `fit: "expand"` here).

```
Play screen (1280 x 720 design px, letterboxed)
+----------------------------------------------------------------------------------+
| 12.4k ore         [Buy Smelter][  15 built  ][Buy Habitat]      [mute 88][pause 88]|
| +340/s . launch bonus x2     goal chips: 232 x 74 at x 320, 560, 800            |
| Metal 12 . +0.4/s                          "Ore vein! Tap the glow" (centre, y 172) |
|                                                         +--------------------------+
|             .-"""""""-.                                 | Drone  x12         1.4k  |
|           .'  rock      '.        (drones orbit,        | +0.5 ore/s each          |
|          /  r = 220       \        pads and machines    +--------------------------+
|         |   tap anywhere   |       drawn on the rock)   | Smelter  x3         220  |
|          \                /                             | Habitat  x0       2.5k   |
|           '.            .'                              | Deep Drill  x0     30k   |
|             '-.......-'                                 +--------------------------+
|                                                         | Launch                   |
|                                                         | Mine out the rock to     |
| [ Upgrades ]   [=======-----------]  Rock 3.2% mined . | launch                   |
|  (Upgrades! when something is affordable)  about 24m 10s to launch (bar 400 wide)  |
+----------------------------------------------------------------------------------+
Shop rows 460 x 100 at x 790, y 104, 216, 328, 440. Launch button 460 x 110 at y 560.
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

What the player must read, in priority order: (1) the current goal chip and its progress fill, (2) which shop row is affordable (full opacity and outline) and its cost, (3) the ore counter and income per second, (4) the rock progress line with time to launch, (5) the event banner when one is live (a vein lasts 10 s), (6) metal and the "Upgrades!" badge. Text sizes in `src/play.ts`: ore counter 52 px, all other HUD, shop and goal text 31 px or more (shop cost 34). Tap targets: shop rows 460 x 100, pause and mute 88 x 88, Upgrades 220 x 88, Launch 460 x 110, upgrade rows 1200 x 88, doctrine cards 380 x 120. No wireframe of the Welcome back screen is given: it is two lines of text and the Collect and Double it buttons (400 x 88 each).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Affordable rows differ by opacity (1 vs 0.55) and an outline as well as fill; events carry text banners ("Meteor shower! Taps pay more"); upgrades show "Bought" as text | Machine kinds on the rock differ by colour (sand, fire, glow, crystal) and shape cues were not checked; no colour-blind option, not simulated |
| Text size | HUD text is 31 px or more, matching the design-system minimum | No text scale setting. Long goal labels shrink to fit their chip |
| Controls | Mouse, touch, or Space to mine; Esc or P to pause; M to mute | No keyboard way to buy, choose doctrine or open Upgrades; no remapping. A vein needs a pointer tap within 10 s |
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
| Swipe between panels, 2x speed reward | Cut | Rock and shop fit side by side at 1280 x 720; ad kept to one reward |
| Buy x10 or max button | Not built | Not planned; see 6.4 |
| More rocks with ice or crystal, research tree | Not built | After real players |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden: `pause()` (if playing), `gameplayStop`, save. The economy keeps running while paused (the overlay says "Your colony keeps mining") and on return the time away is credited with `advance`. Events run only in live play. An ad sets `game.paused` and mutes; the economy is not advanced during the ad. Upright phone pauses via `game.blocked` |
| Ad calls | `playBreak` on Play; `commercialBreak` leaving the launch screen; `rewardedBreak` for "Double it"; `gameplayStart` on the tap that starts play; `gameplayStop` on pause and launch |
| Saved data (keys, contents) | `game.storage` namespace `pebble-colony`, key `colony`, save version 4: ore, mined, building counts by id, launches, total mined, taps, `lastSeen` wall clock, metal, metal total, upgrades by id, veins tapped, achievements, doctrine per tier. Events are not saved. Plus `taught:first-mine` and the audio mute setting. CrazyGames saves through its data module |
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
- **Event:** vein, meteor shower or power surge. **Vein:** a tappable glow on the rock for 10 s.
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

### 6.4 Status, risks and open questions

Status: as-built, 2026-11-27, commit e9c712f. `npx vitest run games/idle-colony` (with three other games) passed 223 tests in 22 files on 2026-11-27. Not hand-played by anyone but the author.

Differences from the status log: the log says "No music" (code has a generated music bed); says safe-area insets are not handled (the shared `Game` insets the canvas); says only the Welcome back screen has a reward (still true); its "Changed from the plan" line says one resource (ore) only and no metal, which later sections of the same log replace (code: metal, upgrades and doctrine exist); it names a `TODO(sound)` marker in `src/play.ts` that is no longer in the code.

| Risk or question | Test that would answer it |
|---|---|
| The core loop is the same as the nearest competitor (hook check says so); the metal, doctrine and events layers are the only difference | Cold playtest: ask players what is different from other idle games they know |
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
| 1.3 | 2 | Machine table, upgrade and doctrine list with costs, and the doctrine test showing no dominant option |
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
| 6.4 | 2 | Status, date, differences from the log and eleven risks each with a test |

**Total:** 47 of 54 (87%). **Result:** pass. **Gaps to close:** 0.2, 1.2, 2.1, 2.2, 4.3, 5.2 and 6.3 need real player data (cold playtests, `?playtest=1`), a late-game frame and memory measurement, and a look at the cover and videos. In the game itself: add a buy-x10 or max button; show a banner when storage is blocked; reconsider the 6x rock growth against a +1 bonus (rock 3 at about 111 minutes); give keyboard access to buying and veins; decide whether pause should stop production for portal review.
