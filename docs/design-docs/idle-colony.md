# Pebble Colony design doc

> **ARCHIVED 3 Dec 2026 (Dan: too complex, parked), code in retired/idle-colony**

- **Folder:** `retired/idle-colony` (was `games/idle-colony`)
- **Doc type:** as-built, rewritten 2026-12-02 for the factory grid (#305, commit in the status log). Sections not about the board, Marks, events or saves were last checked against the code on 2026-11-27 (commit e9c712f) and 2026-12-01.
- **Last checked against the code:** 2026-12-02, the commit that adds the factory grid and removes Crew (ticket #305)
- **Owner:** Dan Peck
- **Related:** status log [docs/games/idle-colony.md](../games/idle-colony.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game. All pacing numbers come from simulated players (`src/sim/player.ts`) in the unit tests, not from a person. Differences between the status log and the code are listed in 6.4.

**Why the redesign (#305, 2 Dec 2026).** Dan played it and said "the game mechanics need to be redesigned, I don't like that it just requires the user to mindlessly tap." Before this change the only decisions were which machine to buy (the bot's rule is "shortest payback", so a person could do the same by rote), a doctrine from 400 metal, and, from 1 Dec, which machine line to put the crew on. Crew was step 1 of a two-step plan and its own risk list said it might still feel like "tap tap tap with a menu". Dan chose the direction **factory grid**: replace tap-and-buy with a small placement puzzle where the thinking is WHERE things go. Crew is removed (6.4 says why), tapping stays as a minor extra, and the idle and prestige layers (launch, doctrines, metal upgrades, offline earnings) stay.

**How the old blocker was resolved.** The 1 Dec doc found that a bot owned about 55 to 86 Habitats and 92 to 138 Deep Drills at launch, so one machine per pad would cut those counts tenfold and ask for 140 placement taps in the first 10 minutes. Choice made: **rebalance, do not zone.** About a tenth the machines, each far stronger and dearer: the board has 20 tiles on rock 1 (24 to 48 on later rocks), prices rise by x1.5 to x1.6 per machine of a kind (they were x1.08 to x1.15), and a **Mark** (a better version of a whole machine kind, bought with ore) lets income keep growing on a board of fixed size. The simulated player now makes about 63 placements and Marks in the first 10 minutes, not 100 or more, and the bots own 20 machines at most (`pacing.test.ts`). Zones (a pad that acts as a field for one line) were rejected because they are a second crew allocation under another name: the choice "which line gets this area" has no shape on the screen and no number a tile can show.

## 0. Concept

- **Hook (one sentence, verb-led):** Place machines on a rock where neighbours, power lines and ore veins decide what they make, grow the colony until the rock is mined out, then launch it to a bigger rock with a bigger board and choose a new doctrine for the climb.
- **Audience and session:** Idle and incremental game players who like a small optimisation puzzle and return several times a day; desktop or phone in landscape only (`orientation: "landscape"` in `src/main.ts`, GamePix included). First rock takes 25 to 35 minutes for the simulated player at any of 3, 1 and 0.3 taps a second (`src/sim/pacing.test.ts`); how long a person stays is not known yet (test: `?playtest=1` sessions). Offline earnings cap at 8 hours and use the board as you left it, so a good layout also pays while you are away. Played in a portal iframe (CrazyGames and itch.io are the lead portals in the status log) or itch.io.
- **Nearest live games and the difference:** Asteroid Tycoon (CrazyGames; tap the rock, buy drones, laser drills and stations, works while you are away), Idle Space (idle colony builder), Cosmic Miners. Ours differs in that the machines go on a board and WHERE they go changes the output by about 2x (proved with a bot that places at random, 1.4), a second resource (metal), three tiers of exclusive doctrines that reset at each launch, and timed ore events. Hook check: [research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md), section "Pebble Colony": "no real difference in the pitch", "Almost the same core loop". That verdict was written before the board existed; it has not been re-run, and whether the board is a real difference to a person is not known yet (6.4).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Pick | Taps a machine row in the shop (Drone, Smelter, Habitat, Deep Drill) | The row gets an accent outline; every tile on the board shows "+N" (green) or "-N" (red): the ore per second the machine would add or lose there, the best tile has a pulsing white ring, and the line above the board states the kind's rules; `tap` sample at volume 0.3 | One tap | A map of where it pays most |
| Place | Taps a tile | Puff of 10 particles on the tile, shake 0.2, `buy` sample at volume 0.6; the machine appears with a multiplier badge such as "x2.4" (green above x1, red below); the kind stays picked so the next tap places another | One tap; no hold or drag | More ore per second, and the numbers on the neighbours change |
| Mark | Taps the "Mk2" button on a shop row (any time) | 10 particles at the row, shake 0.15, `buy` sample; the row now says Mk2 | One tap; the price is shown on the button | Every machine of that kind makes 2x |
| Fix | Taps a machine, then Sell or Move; or Undo within 8 s | Sell pays half the price of the last machine of that kind; Move costs 20% of it and needs an empty tile; Undo gives the last action back | Two taps | A better layout |
| Mine | Taps Mine (or Space) | "+N" pop, 6 ore particles, shake 0.2, `tap` sample at 0.4; a tap is worth `1 x launch bonus + 0.06 s of production` ore (`tapValue` in `src/sim/economy.ts`) | About 0.3 s between taps at 3 taps/s | A little ore; the first 10 ore buy the first Drone |
| Goal | Reaches the highlighted goal chip | Confetti, shake 0.4, toast "Goal reached: Buy Drone", coin sound | A goal is on the board at every minute of a 20-minute run (`src/sim/ramp.test.ts`) | Next goal appears |
| Event | (every 55 to 110 s) taps the glint beside the board within 10 s, or taps harder during a meteor shower | Banner "Ore glint! Tap the glow" or "Meteor shower! Taps pay more"; pulsing ring | First event at 40 s of live play (`TUNING.events`) | A burst of ore (30 s of production), or taps x4 for 12 s |

### 1.2 Why one loop is fun on its own

The claim is that choosing a tile from a map of numbers, then watching the badge and the income change, is rewarding without the metal and doctrine layers: the first 10 minutes give the simulated player 63 placements and Marks, none more than 90 s after the last (`ramp.test.ts`), so there is always a next thing to place or buy. The numbers on the tiles mean a new player does not have to understand the rules before playing: the best tile glows. That is also the weakness: if the glow always says the same thing, placement is a lookup, not a decision. Section 1.3 says why it is not (a tile that is best for a Drone is poor for a Drill, and the best tile moves every time the board changes). Checked with a bot only. Not known yet whether a person finds it fun. Test: 5 cold players for 10 minutes with `?playtest=1`; the log writes `place_best` (the tile the preview ranked first) and `place_other`; a pass is at least 2 of 5 players choosing a tile other than the highlighted one on purpose and at least 3 of 5 still playing at minute 5.

### 1.3 Choices and risk versus reward

**What a decision is.** On every turn the player picks one of: a kind (4), a tile (20 on rock 1, up to 48), or a Mark (4 kinds, up to 14 steps). Three things set the answer, all visible on the board:

| Rule | Numbers | Source |
|---|---|---|
| **Neighbours** (the four tiles that share an edge; diagonals do not count). Each kind is boosted by a different neighbour kind, in a ring | Drone +40% per Habitat beside it; Smelter +40% per Drone; Deep Drill +40% per Smelter; Habitat +40% per Deep Drill. A Deep Drill loses 30% per Deep Drill beside it. A machine never falls below 25% of its plain output | `adj` and `TUNING.grid.floor` in `src/sim/economy.ts` |
| **Power lines.** A Habitat runs a line along its whole row and column | Every machine of a different kind in that row or column gets +20% per Habitat, at any distance. Habitats do not power each other. Two Habitats on one machine's row and column give +40% | `line` in `TUNING.buildings` |
| **Ore veins.** Gold diamonds on 20% of the tiles (4 of 20 on rock 1), the same tiles every time that rock is played | A machine standing on one makes 2x | `TUNING.grid.veinMult`, `veinTiles` |

Because the neighbour boosts form a ring (Habitat to Drone to Smelter to Drill to Habitat), no kind can fill the board: a board of 20 Drills earns the plain rate less 30% crowding, and the best board is a mix with Habitats on the lines, Smelters beside Drones, and Drills on veins beside Smelters. A tile that is best for a Drone (beside a Habitat) is poor for a Drill (needs a Smelter), and the best tile changes every time a neighbour is placed, sold or moved. The tradeoffs a person weighs:

- **Take the vein now or build the neighbourhood first.** A vein doubles any machine, but the machine that gains most from a vein is the biggest one, which is the dearest and is wanted next to a Smelter.
- **Spread Habitats or stack them.** Two Habitats cross on a tile to give +40%, but each also costs x1.6 more and does little ore itself (20 per second at Mk1, against 224 for a Drill).
- **Replace or add.** The board is 20 tiles, filled in about 3 minutes by the bots. After that every purchase replaces a machine (refund 50% of the last price paid for that kind) or is a Mark. Selling a Drone for a Smelter is a loss of half its price; the preview shows the net gain.
- **Which Mark.** A Mark doubles every machine of one kind, so it pays most for the kind you own most of; the cost is `baseCost x 30 x 2.2^m`, so a Mark of the cheap kinds is cheap and also worth little late.
- **Move or live with it.** Moving costs 20% of the machine's price.

**How much to tap.** A tap adds 6% of a second of production, so 3 taps a second add about 18% to income and 1 tap a second about 6%. A player who barely taps still finishes: 0.3 taps/s launches rock 1 in 33.6 minutes against 28.5 for 3 taps/s, 18% more (`pacing.test.ts`). Tapping is a minor extra by design; Hand mining (taps x4, 400 metal) is the doctrine that makes it a strategy.

**Proof that placement is a real decision (`src/sim/placement.test.ts`, bots only).** Two simulated players with the same taps, ore, rules and way of choosing which kind to buy; the smart one picks the tile with the shortest payback (`smartMove`), the naive one drops the machine on a random free tile (`naiveMove`, seeded):

| Measure | Smart | Naive (mean or run) | Ratio |
|---|---|---|---|
| Same 20 machines (8 Drones, 5 Smelters, 3 Habitats, 2 Drills), ore per second, mean of 20 random shuffles | 1,910 | 938 | 2.04 |
| Same, 10 / 5 / 2 / 1 and 6 / 6 / 4 / 4 | 918 and 3,462 | 486 and 1,835 | 1.89 and 1.89 |
| First rock launch, 3 taps/s, no upgrades | 28.5 min | 69.9 min | 2.45 |
| First rock launch, 1 tap/s | 32.2 min | 76.2 min | 2.37 |
| First rock launch, 0.3 taps/s | 33.6 min | 78.3 min | 2.33 |

The required margin in the tests is 25%; the smart layout also beats the best of 20 random layouts. The naive bot is not stupid about kinds (it picks by plain payback); it only ignores the board. A person who ignores the tile numbers should expect to be about twice as slow, and the highlight is there to stop a new player being that person.

**Marks (new, ore).** Each kind has a Mark from Mk1 to Mk14; Mk m makes every machine of the kind 2^(m-1) times as much; the step from Mk m to m+1 costs `baseCost x 30 x 2.2^m` ore (`TUNING.marks`). Each launch lifts the top Mark by 3. Marks reset at launch with the board. They are there so income can keep growing on a board of fixed size (without them the first bot filled the board at minute 2 and then had nothing to buy for 20 minutes, see 6.4).

**Metal upgrades (5, permanent).** Buy in any order; each is a flat multiplier (Magnetic pick: taps +50% for 160 metal; Hardened bits drones +25% for 600; Furnace tuning smelters +25% for 2,000; Pressure seals habitats +25% for 7,200; Diamond bits drills +25% for 24,000). Source: `UPGRADES` in `src/sim/economy.ts`. Metal comes from Smelters (0.05 per second each), Habitats (0.4) and Deep Drills (4), each times its tile multiplier, so placement pays here too.

**Doctrine (3 tiers, exclusive, reset at every launch).** Method (400 metal): Hand mining (taps x4, was x2 before taps were cut to 6%), Automation (all buildings +20%), Prospecting (events twice as often, glints pay triple). Expansion (2,500): Bulk orders (-25% on machine and Mark prices, was -45%), Heavy industry (habitats and drills +50%, was +25%), Alloys (metal x3, flat upgrades work twice as well, was 50% better). The numbers moved because Marks made price cuts worth more than they were: with -45% Bulk orders launched rock 1 up to 36% sooner than Heavy industry (ratio 1.36), with the new numbers every option is within 20% of the others for every player type (`doctrine.test.ts`). Endgame (12,000): Overclock (+40% output, +25% cost), Deep survey (rock 20% smaller), Orbital relay (launches give a double permanent bonus). Balance measurements are in 1.5 and 6.4.

| Machine | First price (ore) | Price growth per machine of the kind on the board | Plain ore/s at Mk1 | Metal/s | Source |
|---|---|---|---|---|---|
| Drone | 10 | x1.5 | 0.4 | 0 | `TUNING.buildings`, `TUNING.metalPerSecond` in `src/sim/economy.ts` |
| Smelter | 120 | x1.55 | 3.2 | 0.05 | same |
| Habitat | 1,200 | x1.6 | 20 | 0.4 | same |
| Deep Drill | 14,000 | x1.6 | 224 | 4 | same |

Plain rates are in proportion to price (a payback of 25 to 60 s for a machine on its own on a plain tile), so no kind is a trap. The old table had 150 and 2,800 ore per second for Habitat and Deep Drill at x1.12 and x1.08 growth; the new Habitat is a tenth of the old plain output and its value is its power line.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Loop | Variable timestep, economy integrates rate x seconds each frame; `dt` capped at 0.1 s by `Game` | `src/play.ts`, `packages/core/src/game.ts` |
| Input to response | Pointer read once per frame; a tap on a tile places in the same frame (about 16.7 ms at 60 Hz). Not measured end to end | `update` in `src/play.ts` |
| Tile size | 112 design px on the 5 x 4 board, 76 on 8 x 6 (about 61 and 41 px on an 852 x 393 phone, 0.55 scale). Tap areas are the whole tile | `boardGeometry` in `src/board.ts` |
| Shop rows | 556 x 88, with a Mark button 128 x 72 inside each row | `SHOP` in `src/play.ts` |
| Action buttons | Mine / Sell 270 x 88, Undo / Move 270 x 88 | `ACTION_A`, `ACTION_B` |
| Undo window | 8 s after a place, sell, move; needs the ore it paid out (for a sale) | `TUNING.grid.undoWindow` |
| Glint hit area | 56 design px radius, on an ellipse around the board | `handlePlayClick` |
| Shake | Max offset 14 px, rotation 0.008 rad, decay 1.8 per second; adds: tap 0.2, place 0.2, mark 0.15, event start 0.25, goal 0.4, launch 1.0; strength 0 when `prefers-reduced-motion: reduce` | `new Shake(14, 0.008, 1.8, ...)` in `src/play.ts` |
| Particles | Pool of 300; tap 6, place 10, launch 90 | `Particles(300)` in `src/play.ts` |
| Pop texts | At most 30 at once, rise at 90 px/s for 1 s | `popAt` in `src/render.ts` |
| Save interval | Every 10 s, on tab hidden, `pagehide`, pause, launch, each placement and Mark, and a new achievement | `SAVE_EVERY_S` in `src/play.ts` |
| Buy-many, hold to repeat, coyote time, input buffer | none | not applicable |

### 1.5 Challenge and variety

There are no enemies. Challenge is how well the board is laid out and how long the next purchase takes.

| Stage | What changes | Where defined |
|---|---|---|
| Rock 1 | 5.5 billion ore; 5 x 4 board, 4 veins. Bots: 28.5, 32.2 and 33.6 minutes at 3, 1 and 0.3 taps/s with no upgrades; 22.3 and 26.4 minutes (3 and 1 taps/s) with metal upgrades and no doctrine; 10.9 to 18.4 with upgrades, events and the doctrine Hand mining, Bulk orders, Overclock | `TUNING.rockSize`; `pacing.test.ts`, `doctrine.test.ts` |
| Rocks 2 to 6 | Rock size x100 per launch; boards 6 x 4, 6 x 5, 7 x 5, 8 x 5, 8 x 6 (the biggest); veins on a different set of tiles each rock; the permanent bonus +1 (+2 with Orbital relay); the top Mark +3 per launch. Casual bot with upgrades, half the glints, no doctrine: rock 1 about 20.5 minutes, rock 2 15.1, rock 3 25.0, rock 4 138.7. With Hand mining, Heavy industry and Orbital relay: 10.3, 4.4, 6.5 and 32.6 | `gridDims`, `rockGrowth`, `markMax`, `launchMultiplier`; `doctrine.test.ts` |
| Machines | Deep Drill needs 14,000 ore; prices grow x1.5, x1.55, x1.6, x1.6 per machine of the kind | `TUNING.buildings` |
| Metal | Starts with the first Smelter; first upgrade affordable within 6 minutes and all five within 27 for 3 and 1 taps/s (bots: the first at 2.0 and 2.6 minutes, the fifth at 19.1 and 22.2) | `metal.test.ts` |
| Events | One every 55 to 110 s (weights glint 5, meteors 3): glint 10 s, meteor shower 12 s (taps x4). The rich seam (needed crew) and the old power surge are gone | `TUNING.events` |
| Goals | 28 listed goals: first drone, 3 built, first smelter, 6, first habitat, 10, first drill, 15, First Mark, 20 built (a full 5 x 4 board), Mk5, 0.01% mined, Mk8, 0.03%, Mk11, then mined fractions (0.1% to 95%) up to "Launch!"; Mark goals fill the first 12 minutes, when almost nothing has been mined yet | `GOALS` in `src/goals.ts` |

What stops one strategy working for ever: the ring of neighbour rules (no kind fills the board), a new vein layout and a bigger board on every rock, the rocks growing x100 so the best board of the last rock is not enough, and doctrines that reset at every launch and each suit a different player. Rocks 2 and 3 take less time than rock 1 for the bots (the permanent upgrades, the bigger board and the launch bonus carry over and the ramp from nothing is the long part), and rock 4 on is the long haul; that is a change from before the grid, when each rock took longer than the last. Whether later rocks stay interesting is not known yet.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

Figures are from the simulated best-value player at 3 taps/s unless stated; no person has timed this.

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Mine, the Drone row; first Drone at about 3 s (test requires under 30 s); the board shows 4 gold vein tiles; the Smelter row visible but dear (120 ore) | Start of play |
| Minute 5 | Smelters, Habitats and the first Drills placed (the bot has 17 to 20 machines); the board is nearly full; Marks being bought; metal being made; first metal upgrade affordable by minute 6 (`metal.test.ts`); first glint at 40 s | Ore; the first Smelter starts metal |
| Minute 15 | Marks of the two main kinds at Mk8 to Mk10; three or four upgrades bought; the first doctrine tier (400 metal) is usually affordable by minute 4 to 6 and the second by about 12 (measured only through the bot's doctrine option; not timed on its own) | Metal and ore |
| Launch (about minute 28 to 34 with no upgrades, 11 to 27 with upgrades and a doctrine) | "Launch colony" button, new rock 100x bigger, a bigger board, permanent bonus x2 (x3 with Orbital relay), fresh doctrine choice | Mining the rock out (`canLaunch`) |

### 2.2 Playtime and replay

- **First session:** one rock is 25 to 35 minutes of simulated play; real first-session length is not known yet.
- **Rocks:** each launch is a new run on a rock 100x bigger on a bigger board; rock 4 is about 139 minutes for a casual no-doctrine player (`doctrine.test.ts`). Hours to see everything: not known yet. There are 12 achievements (`src/achievements.ts`), 5 upgrades, 9 doctrine options, 6 board sizes and the number formatter runs to 12 suffixes (`src/format.ts`).
- **Replay drivers:** a new vein layout and a bigger board on each rock, a new doctrine, achievements, a goal strip that always shows the next goal, offline earnings (up to 8 hours) with a "Welcome back" screen, ore events.
- **Not present:** daily goal, leaderboards, more rocks with different resources, a research tree.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| "+N" pop, particles, sound | Each tap on Mine | About every 0.3 s when tapping at 3 per second |
| Machine placed, puff and badge | Each placement | About 63 placements and Marks in the first 10 minutes for a 3-taps-a-second bot, at most 90 s apart (`ramp.test.ts`) |
| "N machines!" confetti and win sound | Every 5th machine added to the board | Four times on rock 1 (5, 10, 15 and 20 machines), all in the first 3 minutes for the bot |
| Goal toast, confetti and coin sound | Each goal | Under 3 minutes apart (`goals.test.ts`) |
| Achievement toast (12) | Conditions in `src/achievements.ts` | Irregular |
| Ore event (glint, meteors) | Timer, live play only | Every 55 to 110 s |
| Launch screen: confetti 90, shake 1.0, rocket | Rock mined out | Once per 15 to 35 minutes or more |
| Welcome back screen | Returning after 60 s or more with ore gained | Per return visit |

Short-term hits (placements, Marks, goals) are constant; the long-term goal is the launch and the next rock. The launch screen's progress bar points at the cheapest upgrade not yet bought (`src/goal.ts`).

### 2.4 Monetisation

- **Ads:** `playBreak()` on Play (GameDistribution pre-roll, no-op elsewhere); `commercialBreak()` on leaving the launch screen, "the one natural break in an idle game" (`toNewRock`); `rewardedBreak()` for "Double it" on the Welcome back screen only. No ad during play and none on the pause screen.
- **After an ad:** `showReady` always asks for a tap before play resumes, so portals that require a tap after an ad are covered.
- **Rewarded:** optional; a player can press "Collect" instead. Doubling credits the same ore once more (`mine(state, away.gained)`, capped by what is left in the rock). Free on itch.io (no ads, `hasAds` false: the video icon is hidden).
- **Ad fails:** `rewardedBreak` returns false: no bonus, "Tap to continue". The other two never block.
- No purchases and nothing sold for real money. The 2x speed boost planned earlier was not built.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.7 s to the first drawn screen on a simulated low-end phone (CPU 4x slow, 4 Mbit/s, 70 ms), [display-test-perf.md](../display-test-perf.md) (2026-11-25; measured before the board existed, not repeated). Then one tap on Play, then (if the player was away 60 s or more) one tap on Collect or Double it, then the first tap on Mine, which starts play and mines in the same tap. First reward: the first "+1" pop on that tap; first Drone about 3 s later at 3 taps/s (10 taps), placed with two taps (the Drone row, then a tile).
- What teaches the game (no wall of text): the title is two lines ("Place machines on a rock. Neighbours, power and veins decide what they make. Launch it to a bigger one."); a prompt "Tap Mine: 10 ore buys a drone (or press Space)"; a ghost hand (`TeachOverlay` key `first-mine`) taps the Mine button until the player does, with a Skip button; the line above the board then says "Tap Drone, then a tile", then, until 5 machines are down, "Pick a machine, then a tile: gold diamonds make x2"; once a machine is picked the tiles show what it would add and the best tile glows. The ghost hand and the prompt show once per device (`taught:first-mine`). The old crew hand and its `taught:crew` key are gone.

### 3.2 Screens and hierarchy

Screens: title (Play), welcome back (Collect, Double it), "ready" prompt (tap Mine), play, pause overlay ("Your colony keeps mining", tap to resume), Upgrades (tabs: Upgrades, Doctrine, Achievements, with Back), launch screen. The layout is a fixed 1280 x 720 design area, letterboxed (no `fit: "expand"` here).

```
Play screen (1280 x 720 design px, letterboxed)
+----------------------------------------------------------------------------------+
| 12.4k ore         [Buy Smelter][  goal chips: 232 x 74 at x 320, 560, 800  ]  [m][p]|
| +340/s . launch bonus x2                                                          |
| Metal 12 . +0.4/s                                                                  |
|        "Drone: +40% per Habitat beside it, ... vein x2" (coach line, y 160)        |
|  +--------------------------------------+   +--------------------------------------+
|  |  rock slab, 5 x 4 tiles of 112 px    |   | Drone  x7  Mk1           10   [ Mk2 ]|
|  |  [ ]  [H]  [D]  [<>] [ ]             |   | +40% per Habitat beside it    [ 1.2k]|
|  |  [S]  [D]  [x2.4] [ ] [ ]            |   +--------------------------------------+
|  |  [ ]  [<>] [ ]  [K]  [ ]             |   | Smelter  x3  Mk1        120   [ Mk2 ]|
|  |  [ ]  [ ]  [H]  [ ]  [S]             |   | Habitat  x1  Mk1      1.2k    [ Mk2 ]|
|  |  (<> = vein, [H] power line row/col) |   | Deep Drill x0 Mk1      14k    [ Mk2 ]|
|  +--------------------------------------+   +--------------------------------------+
|  [=========================------] 40% | [   Mine   ]   [   Undo   ]  (or Sell / Move)|
|  Rock 3.2% mined . about 24m 10s to launch  [Upgrades]       [ Launch colony ]      |
+----------------------------------------------------------------------------------+
Board area x 24 to 664, y 184 to 640. Shop rows: x 700, y 108, 204, 300, 396, each 556 x 88; pick area 420 wide, Mark button 128 x 72 at the right.
Mine and Undo: 270 x 88 at (700, 500) and (986, 500). Upgrades 220 x 88 at (700, 612). Launch 320 x 104 at (936, 604).
Rock bar 640 wide at y 650; the progress line at (24, 668).
```

```
Launch screen (the end of a rock: overlay over the dimmed play screen)
+----------------------------------------------------------------------------------+
|                                                                       [mute]      |
|                          COLONY LAUNCHED!            <- title 72 px, y 170       |
|                  Permanent bonus: x3 production (was x2)                           |
|                  Next rock: 550B ore                  <- body, y 330              |
|                   [=====--------] Next upgrade: Diamond bits  310 / 24000 metal    |
|                              (rocket animation, y about 505 to 545)                |
|                                                                   [Rate]          |
|                                                                   [More games]    |
|                                                         (itch only, right column) |
|                       Tap to land on the new rock       <- prompt, y 640          |
+----------------------------------------------------------------------------------+
```

What the player must read, in priority order: (1) the tile numbers while a machine is picked ("+N" and the glowing best tile), (2) the multiplier badges on placed machines, (3) the current goal chip and its progress fill, (4) which shop row is affordable (full opacity) and its price, (5) the ore counter and income per second, (6) the rock progress line with time to launch, (7) the event banner when one is live, (8) metal, the Mark buttons and the "Upgrades!" badge. Text sizes in `src/play.ts`: ore counter 52 px, all other HUD, shop and goal text 31 px or more (shop price 34), tile labels 31 px shrunk to fit the tile (they stay readable on 76 px tiles; the smallest is about 24 px). Tap targets: tiles 76 to 112 (about 41 to 61 px on a phone), shop pick area 420 x 88, Mark buttons 128 x 72 (below the 88 rule, about 40 px on a phone; the 8 px gap is kept), Mine 270 x 88, pause and mute 88 x 88, Upgrades 220 x 88, Launch 320 x 104, upgrade rows 1200 x 88, doctrine cards 380 x 120. No wireframe of the Welcome back screen is given: it is two lines of text and the Collect and Double it buttons (400 x 88 each).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Veins are gold diamonds (shape), gains and losses carry a sign and a number as well as green or red, machine kinds differ by shape (circle, box with chimney, ringed circle, triangle) as well as colour, affordable rows differ by opacity and an outline, events carry text banners, upgrades show "Bought" as text | The shapes were not checked with a simulated colour-blind view; no colour-blind option |
| Text size | HUD text is 31 px or more, matching the design-system minimum; tile labels shrink to fit down to about 24 px on 8 x 6 boards | No text scale setting. Long goal labels shrink to fit their chip |
| Controls | Mouse, touch, or Space to mine; Esc or P to pause; M to mute | No keyboard way to place, mark, sell, choose doctrine or open Upgrades; no remapping. A glint needs a pointer tap within 10 s |
| Audio cues | Every sound has a visual twin (pops, banners, toasts, badges); mute button and M key | No separate music control |
| Motion | `prefers-reduced-motion: reduce` sets shake strength to 0 (`src/play.ts`) | Confetti, particles and rocket animation still play under reduced motion; no in-game switch |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Tap a shop row, then a tile; tap Mine, Mark, Sell, Move, Undo | Landscape only: an upright phone shows the rotate notice and sets `game.blocked`, which pauses play. Canvas is inset by the safe area (`packages/core/src/safe-area.ts`). Tiles of 41 px or more on an 852 x 393 phone; Mark buttons about 40 px. Not tested on a phone with this board |
| Desktop | Mouse click, Space to mine, Esc or P to pause, M to mute | Fixed 16:9 letterbox with the background colour around it. No drag; hover does nothing (the numbers show as soon as a kind is picked) |
| Portal iframe | Same as desktop | Footer strip with a privacy line under the canvas. Behaviour at the smallest portal iframe sizes: not known yet (display tests used `iphone-15-landscape` only) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy): fire, calm, dark, medium, with the material set stone, fire, glow, gold, art direction **Ink sketch** in its chalk-on-slate form (#268), hue shift 40 and action shift -60 (`scripts/design/briefs.mjs`, applied to `src/theme.ts`): dark warm umber slate background (`#302412`), chalk-white text, sage primary (`#9dc494`), Patrick Hand 400 for titles and buttons and Nunito 600 for body. Every shape has a wobbling chalk outline drawn twice with a softened colour wash inside; the wobble is seeded, so a shape keeps its outline from frame to frame. The mechanic is "the rock is a factory floor", so the picture is the board: a lumpy stone slab on a star field with a grid of tiles cut into it, gold diamond veins, fire-coloured smelters, glow habitats with a faint power line along their row and column, crystal drills and sand drones, each machine carrying its multiplier. Upgrade cards, tabs and the launch button are ink boxes. Text stays at 31 units or more and buttons at 88 where space allows; the old picture of a rock filling with machines and orbiting drones is gone (`ColonyView` in `src/render.ts`).

Visual critique: the 9 of 12 score of 29 Nov 2026 was for the round rock with orbiting drones and does not apply to the board. Not re-scored: no browser tool was used for this change (`node scripts/design/critique-shots.mjs idle-colony` needs a build and a browser). Phone-size check at 852 x 393 and 315 x 250: not done for the board.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Pick a machine | Row outline, tile numbers, best-tile ring | Kenney `tap` sample, volume 0.3 |
| Tap Mine | "+N" pop, 6 particles, shake 0.2 | Kenney `tap` sample, volume 0.4 |
| Place a machine | 10 particles on the tile, shake 0.2, badge | Kenney `buy` sample, volume 0.6 |
| Buy a Mark | 10 particles at the row, shake 0.15 | Kenney `buy` sample, volume 0.6 |
| Sell, Undo | "+N" pop (sell) | Kenney `nobuy` sample at 0.5 (a soft thud) |
| Cannot afford or place | none | Kenney `nobuy` sample, volume 0.5 |
| Every 5th machine | Confetti, shake 0.55, toast "N machines!" | Synth "win", volume 0.5 |
| Goal or achievement | Confetti, shake 0.4 or 0.3, toast | Synth "coin" |
| Event starts | Glint glow or ring and streaks; shake 0.25 | Synth "coin" (glint) or "win" (meteors), volume 0.4 |
| Launch | 90 confetti, shake 1.0, rocket animation | Kenney `launch` sample, volume 0.7 |
| Music | none visible | Generated loop `pebbleColony` preset, on while playing and on the Upgrades screen |

Audio sources and licences: four Kenney Interface Sounds in `public/sfx/` (CC0 per the status log; [audit-2026-11-25.md](../audit-2026-11-25.md) item R3 notes no credits file to verify this), synth fallbacks from `GameAudio`, music generated from theory rules in `packages/core/src/music-presets.ts` and not yet approved by ear. Fonts under SIL OFL. Loudness not measured. Silent on purpose: title and paused screens (music off). Placement sounds were not given a sound of their own; the `buy` sample is reused (listening check needed).

### 4.3 Shareable moments

- The launch: confetti, rocket and the "x3 production" line; a full board where every machine shows a green multiplier and the power lines glow; a meteor shower with streaks.
- Assets that exist: `release/itch-covers/pebble-colony-cover-630x500.png` and preview videos `release/preview-videos/webm/idle-colony-16x9-1280x720.webm`, `-1x1-1080x1080.webm`, `-2x3-1080x1620.webm`. They were made for the round rock and the old tap-and-buy loop, so they do not show the game as it is now and have not been checked; the preview-video and screen-review scripts (`scripts/preview-videos/scripts.mjs`, `scripts/screen-review/screens.mjs`) still tap where the rock used to be.
- No share button or share text in the game.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS `Graphics` and `Text`, no sprites and no physics. The economy (`src/sim/economy.ts`) is pure functions of state and seconds, so offline earnings call the same `advance` as live play and a 90 s step equals 21,600 steps of 1/240 s (`src/rate-audit.test.ts`). The board is a flat array of machine kinds (`grid`); `computeLayout` turns it into a multiplier per tile (neighbours, power lines, veins) and a sum per kind, and `refreshLayout` caches that on the state whenever the board changes, so the per-frame rate is four multiplications. Placement helpers (`place`, `sellAt`, `moveMachine`, `undo`, `buyMark`, `previewPlace`) are all in `economy.ts` and tested without a browser (`src/sim/grid.test.ts`); the tile geometry, previews and rule text are in `src/board.ts` (`board.test.ts`); `src/render.ts` only draws. It uses `@bg/core` `Game`, `Scene`, `Button`, `MuteButton`, `MusicBed`, `TeachOverlay`, `EndPanel`, `Particles`, `Shake`, `Rng`, `SafeStorage`. Not fixed-step: production is linear in time so frame rate does not change totals, which the rate audit checks at 30, 60, 144 and 240 Hz. Deterministic parts: ore events from a seeded `Rng` (`stepEvent`), but the seed is `hashSeed("colony-events-" + Date.now())` per session, so event order differs between sessions; vein tiles come from a small seeded shuffle per rock number, the same in every build; the simulated players use fixed seeds (the naive player's seed is an option).

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.7 s to first drawn screen (CPU 4x slow, 4 Mbit/s, 70 ms), before the board | `e2e/perf-report.mjs`, [display-test-perf.md](../display-test-perf.md), 2026-11-25 |
| Frame rate | not set in the repo | Not measured with the board. Per frame the board draws at most 48 tiles, 48 labels, a few glyphs and up to 2 power lines per Habitat; when a kind is picked it also computes 48 previews (about 48 x 48 x 20 steps, under 1 ms in a plain Node run, not timed in a browser) | test needed: frame recording at minute 20 of a run |
| Bundle size | 1.5 MB gzip per build | 247.1 KB gzip before this change (827.5 KB raw, 6 files); 256.7 KB gzip (900.9 KB raw main chunk) from `vite build` after it, about 17% of the budget (the portal bundle script was not run) | `npm run perf:bundle`, [performance.md](../performance.md), 2026-11-25 |
| Memory | not set | not known yet | test: heap snapshot after 30 minutes |
| Worst-case entities | not set | 48 tiles and 48 labels at most; particles pool 300; pop texts 30. Save file: under 1.5 KB (tested; it grew from 1 KB with the board, Marks and kinds built) | `src/render.ts`, `progress.test.ts` |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Mine, 4 machines on a board, launch with +100% bonus, offline earnings | In | The loop |
| **Factory grid**: tiles, neighbour rules, Habitat power lines, ore veins, tile previews, sell, move, undo | In (#305, 2 Dec 2026) | Makes WHERE the decision; bot-tested at about 2x; **not yet played by a person** |
| **Marks** (ore, per kind, up to Mk14, +3 per launch) | In | Income that keeps growing on a fixed board |
| Metal and 5 upgrades; 3 tiers of doctrine | In | Add decisions on top of placement |
| 2 ore events (glint, meteors), 12 achievements, goal strip | In | Retention and first-session direction |
| Music (generated) and Kenney samples | In | Added after the original log |
| Hand-tuned feel of pops and sound | Not done | Needs a person |
| **Crew** (pool, per-line effects, rich seam event) | Removed (2 Dec 2026) | It was the stopgap for the missing board. With the board, a second place to allocate people split a thin screen and a thin decision budget across two systems; the numbers in 6.4 show crew was worth 32 to 46% of rock 1 time, which the board and Marks now supply. Saves from before drop their crew |
| Pad zones for a line, or one-machine-per-pad | Rejected | See the top of this doc |
| Drag from the shop to a tile | Not built | Tap-to-pick, tap-to-place works with a thumb and needs no drag state; revisit if cold players try to drag |
| Machines bigger than one tile | Not built | A 1 x 1 footprint keeps tiles at 41 px or more on a phone and keeps the adjacency rules about the four edges; the choice of position already comes from the rules |
| Swipe between panels, 2x speed reward | Cut | Board and shop fit side by side at 1280 x 720; ad kept to one reward |
| Buy x10 or max button | Not built | A machine goes on one tile; Marks are one tap per step |
| More rocks with ice or crystal, research tree | Not built | After real players |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden: `pause()` (if playing), `gameplayStop`, save. The economy keeps running while paused (the overlay says "Your colony keeps mining") and on return the time away is credited with `advance`. Events run only in live play. An ad sets `game.paused` and mutes; the economy is not advanced during the ad. Upright phone pauses via `game.blocked` |
| Ad calls | `playBreak` on Play; `commercialBreak` leaving the launch screen; `rewardedBreak` for "Double it"; `gameplayStart` on the tap that starts play; `gameplayStop` on pause and launch |
| Saved data (keys, contents) | `game.storage` namespace `pebble-colony`, key `colony`, **save version 6**: ore, mined, launches, total mined, taps, `lastSeen` wall clock, metal, metal total, upgrades by id, glints tapped (key `veins`, kept), achievements, doctrine per tier, **the board** (one building id or "" per tile, reading order), **the Mark of each kind** (by id), and which kinds have been built on this rock (goals). The cached layout, the undo window and events are not saved. v1 to v5 saves load through `migrateCounts` (below). Plus `taught:first-mine` and the audio mute setting. CrazyGames saves through its data module |
| Save migration v5 to v6 | Old saves had about 10x as many machines and 460 million ore in rock 1. Each kind becomes `ceil(count / 10)` machines, placed dearest kind first, on vein tiles first and then in reading order; what does not fit on the board is dropped, cheapest kind first (a late-game v5 colony with 60 Drones, 25 Smelters, 70 Habitats and 100 Drills becomes 10 Drills, 7 Habitats and 3 Smelters, the Drones dropped). Ore and rock progress are scaled by the new rock size over the old one, so the share of the rock mined is kept; metal, upgrades, achievements and doctrine are kept; crew is dropped; Marks start at Mk1. Income after migration is lower than before for a late-game save (the player has the metal and upgrades but fewer machines) and the player re-lays the board. Tested in `progress.test.ts`. No real v5 save from a person was loaded |
| Storage blocked | `SafeStorage` keeps the colony in memory for the session: play and offline credit within the session work, everything is lost on reload, and the player is not told. The page footer still says progress is saved |
| Age rating | Not known yet. Content: no violence, no chat, no purchases. Test: fill in each portal's questionnaire at upload |

## 6. Document quality

### 6.1 Glossary and exact names

- **Ore:** the currency that buys machines and Marks; also what is mined from the rock.
- **Metal:** the second resource, made by Smelters, Habitats and Deep Drills; buys upgrades and doctrine.
- **Machine or building:** Drone, Smelter, Habitat, Deep Drill. They stand on tiles. Counts reset at launch.
- **Board:** the grid of tiles on the rock (5 x 4 on rock 1, 8 x 6 at most). **Tile:** one square; holds one machine or none. **Vein:** a gold-diamond tile that makes the machine on it 2x. Not the same as a **glint**.
- **Neighbour:** a machine on a tile that shares an edge. **Power line:** the +20% a Habitat gives to other kinds in its row and column. **Multiplier (badge):** what a tile's rules give the machine on it, for example "x2.4".
- **Mark (Mk):** the version of a machine kind, Mk1 to Mk14 and more with launches; Mk m makes every machine of the kind 2^(m-1) times as much.
- **Preview:** the "+N" or "-N" on a tile while a kind is picked: the change in ore per second a placement would make.
- **Rock:** the asteroid being mined; `rockCapacity` ore, 5.5 billion x 100 to the power of launches, times a Deep survey factor of 0.8.
- **Launch:** the prestige: with the rock mined out, machines, Marks and ore reset, the board grows, launches +1, the permanent multiplier becomes `1 + (1 + relay bonus) x launches`.
- **Launch bonus:** that permanent multiplier on machine output and on the base tap.
- **Upgrade:** a one-time metal purchase, kept through launches. **Doctrine:** one of three exclusive options in each of three tiers, cleared at every launch.
- **Event:** glint or meteor shower. **Glint:** a tappable glow beside the board for 10 s. Before 2 Dec 2026 this was called a vein.
- **Goal:** a chip on the top strip (28 in `GOALS`); never blocks anything.
- **Away credit:** ore made while the game was not running, capped at 8 hours (`offlineCapSeconds`), shown on the Welcome back screen if 60 s or more.
- **Number format:** 950, 12.4k, 3.1M, rounded down, scientific notation past 12 suffixes (`src/format.ts`).

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | There is no failure. The nearest event is mining the rock out: production stops at the cap, the Launch button pulses, and "Mined out!" appears on taps. Production does not continue past the cap, so launch is the only way to progress |
| Restart mid-run | There is no restart. Launching resets machines and ore. `?reset` (dev only) clears the save. There is no player-facing reset |
| Tab hidden or ad playing | Hidden: pause overlay and save; the time away is credited on return (live, not only on reload). Ad: the game is paused and muted |
| Ad fails to load | Play and the launch break continue; a failed "Double it" gives no bonus and shows "Tap to continue" |
| Storage blocked or save corrupt | Blocked: memory only, progress lost on reload, no warning. Corrupt or wrong-shaped: `fromSave` returns a new colony if the value is not an object; invalid numbers become 0, unknown achievement ids, unknown building ids on the board and out-of-range doctrine choices are dropped; a board of the wrong length is read as far as it goes; v1 to v5 saves load (tested). A clock moved backwards credits 0 s; moved forward credits at most 8 hours |
| Resize or rotate | Letterboxed layout rescales; an upright phone gets the rotate notice and pauses |
| Picking and placing | Placing with too little ore, or the same kind already on the tile: `nobuy` sample, nothing changes (the preview is still shown, dimmed, so a player can plan ahead). Placing on a different kind replaces it and pays out half its last price. The kind stays picked until the same row is tapped again or empty background is tapped |
| Sell, Move, Undo | Sell works on any placed machine (refund 50% of the last price paid for that kind; selling the last Drone for 5 ore is allowed). Move needs an empty destination and 20% of the price in ore; tapping an occupied tile while moving selects that machine instead. Undo covers only the last action, for 8 s of game time, and a sale cannot be undone if the refund has been spent. The undo window is not saved |
| Launch with things picked | A launch clears the pick, the selection and any move in progress; the new board is empty and bigger |
| Marks at the top | The Mark button reads "Mk max" and does nothing until a launch lifts the cap by 3 |
| Double tap or key mash | Each tap on Mine mines; there is no tap cap (a fast clicker earns proportionally more, 6% of a second of production per tap). Tapping a tile twice with the same kind picked places once and then does nothing (the kind is already there). Mute taps never mine |
| Soft-lock possible? | None found. With 0 ore and no machines a tap still mines 1 ore. A full board still allows replacing, Marks and Mine. After the rock is mined out the only action is Launch. If every doctrine tier is chosen and every upgrade bought, metal simply piles up with no sink |

### 6.3 Success measures

Shared Stage 3 lines from [game-quality-framework.md](../game-quality-framework.md); no Pebble Colony specific number is set beyond the rows below. The status log names next-day return as the number to watch on CrazyGames (10 to 15% is described there as strong).

| Measure | Pass line | How measured |
|---|---|---|
| Cold start | 4 of 5 testers tap Mine without help | `?playtest=1` log (`attachPlaytest("idle-colony")`, itch and local builds) and the `taught:first-mine` flag |
| Second visit | 3 of 5 return for a second session; next-day return 10% or more | Not measurable with the playtest log (it records one page session); portal dashboards after launch |
| Session length | Median 8 minutes or more | `sessionMs` in the playtest summary; itch analytics |
| First goal | "Buy Drone" reached within 10 s of the first tap | Derived about 3 s for the bot; no log event exists for goals, so a person must watch |
| Phone test | No layout break, no accidental scroll or zoom; a thumb hits one tile at a time on the 8 x 6 board and a Mark button without hitting the row | Real phone in landscape; not done |
| Placement is a decision (new) | At least 3 of 5 cold players place at least 5 machines, and at least 2 of 5 place a machine on a tile other than the highlighted best one, or sell, move or undo, within 10 minutes; none say they do not know what the numbers on the tiles mean | `?playtest=1` log events `place_best`, `place_other`, `sell`, `move`, `undo`, `mark` (detail: building id); observe five players |

### 6.4 Status, risks and open questions

Status: as-built, 2026-12-02 (#305, the factory grid). After this change `npx vitest run games/idle-colony` passes with the new `grid.test.ts` (rules, placement, marks), `placement.test.ts` (smart against naive), `board.test.ts` and migration tests in `progress.test.ts`; the pacing, ramp, doctrine, metal and rate-audit tests were re-banded to the new economy and say so in their comments. Not hand-played by anyone but the author, and the board, previews and shop rows were only checked by typecheck, tests and the build, not in a browser by an agent. The `docs/idle-colony-crew-playtest.md` protocol is superseded.

**What was measured on the way (2 Dec 2026, simulated players, one-off scripts, not tests).** The first version of the grid (no Marks) had the bot fill the 20 tiles by minute 3 and then sit with 4.8 million ore per second flat, because a board of fixed size has a ceiling and nothing to buy. Two tries at per-tile levels (each machine upgradable on its own) were dropped: the greedy bot sank money into the cheap kinds' upgrades and never bought Drills (a level-5 Habitat beat a level-1 Drill), and swapping a machine lost its levels. Marks per kind fixed that. Marks scaled by x3 made a stair (10 minutes between purchases late on); x2 with a x2.2 price step per Mark gives a wait of at most 3 minutes (`ramp.test.ts` allows 180 s over the whole rock and 90 s in the first 10 minutes). With plain rates in proportion to price, no kind dominated by rate; with a neighbour bonus of a kind on itself (Drones beside Drones) the bot built a board of one kind, so the bonuses were made a ring across kinds. Habitats powering each other made a board of 18 Habitats the best, so a Habitat only powers other kinds.

**Rock pacing after the change** (3 taps/s, upgrades on, half the glints tapped, mean of one seed; minutes to launch; `doctrine.test.ts` bands):

| Doctrine | Rock 1 | Rock 2 | Rock 3 | Rock 4 |
|---|---|---|---|---|
| None | 20.5 | 15.1 | 25.0 | 138.7 |
| Hand mining, Heavy industry, Orbital relay | 10.3 | 4.4 | 6.5 | 32.6 |
| Automation, Bulk orders, Deep survey (`[1,0,1]`) | 14.6 | 9.9 | 16.1 | 92.7 |

Rock growth is x100 because (measured before the metal and doctrine retune, so the figures are rough) at x25 the board and Marks (caps rising by 3 per launch) outran the rock from rock 2 on (8.7 minutes for rock 4); at x200 rock 4 took 1,042 minutes. Rocks 2 and 3 shorter than rock 1 is a consequence, noted in 1.5.

Differences from the status log: the log says "No music" (code has a generated music bed); says safe-area insets are not handled (the shared `Game` insets the canvas); its "Changed from the plan" line says one resource (ore) only and no metal, which later sections of the same log replace; its Crew section (1 Dec) describes a feature that no longer exists, and its first-session goals list is the old one (5, 15, 30, 60 buildings); the pitch ("the rock fills up with little moving machines") now means the board.

| Risk or question | Test that would answer it |
|---|---|
| The core loop may still be "tap tap tap" with a different noun: pick, tap, pick, tap, with the glow telling you where | Cold playtest, 5 players: count `place_other`, sell, move and undo in 10 minutes; ask what they would do differently; success line in 6.3. If everyone follows the glow, the best tile is too obvious and the rules need a second axis that the preview cannot see (for example a rule that depends on a machine's Mark) |
| The preview only shows the immediate gain of one placement, so it says nothing about two-step plans (build the Smelter now so the Drill pays next); a good player may out-think the glow, a new player may never need to | Watch whether a cold player ever places a machine for the plan rather than the glow; bots (`smartMove`) are one-step greedy too |
| The bots are one-step greedy, so they prove placement matters (about 2x) but not that a human finds good plans; a human may find a layout the bots cannot, or a dominant one | Let a person play 3 rocks with `?playtest=1`; compare the board with `layoutRate(..., "smart")` for the same machines |
| Sell, Move and Undo are the only forgiveness and a refund is 50%; a new player who places badly early may feel punished or may never learn to re-lay | Cold playtest: do players use Undo? Does anyone sell? If nobody does, lower the move fee or make the first Move free |
| Marks are a second source of one-tap upgrades: 4 kinds x 14 steps is 56 taps on a rock for the bot, which is the "mindless" part again if the player buys them in rotation | Count Mark taps in the playtest log; compare with placements. If Marks dominate, make them rarer (bigger step, fewer) or tie them to a choice (a Mark that rewards a layout) |
| The 8 x 6 board has 76 px tiles (about 41 px on a phone) and the Mark buttons are 128 x 72 inside a 88 px row, below the 88 px rule | Phone playtest at 852 x 393: can a thumb hit one tile and a Mark button without hitting its neighbour; screenshots at 852 x 393 and 315 x 250 were not taken |
| Rocks 2 and 3 are shorter than rock 1 and rock 4 is long (139 minutes with no doctrine): the prestige curve is not "each rock longer" any more | Play rocks 2 to 4 with a person; if rock 2 feels like a rerun, raise `rockGrowth` to 150 and re-band; the bot figures move with it (x80: 16, 18 and 74 minutes; x200: 20, 71 and 1,042) |
| Old saves lose machines when they do not fit (60 Drones become 10 Drills at most; Drones are dropped on a late-game save) and income falls | Load a real v5 save from a person (none exists in the repo); if the loss is felt, give the dropped machines back as ore |
| Taps are 6% of a second of production now (they were 15%), so a tapper is worth 18% at 3 taps/s and the game may read as "idle with a Mine button"; Hand mining (x4) is the way back to tapping | Cold playtest; compare time on Mine with time on the board |
| The same neighbour ring is read from a table; a player may never learn it because only the first rule of each kind shows on its row | Watch whether players read the coach line above the board; add a "?" if they do not |
| Glints need a pointer tap within 10 s: players who look away miss them and keyboard-only players cannot take them | Cold playtest: count glints tapped per event |
| Tapping adds 6% of a second of production per tap, so an auto-clicker adds a bounded bonus (about +18% at 3 taps/s) but unlimited tapping rates are not capped | Decide whether to cap tap rate; test with 20 taps/s in `simulate` |
| Event order differs between sessions (seeded from the clock), so a rare bug cannot be replayed | Log the seed in `?playtest=1` mode |
| Frame time with a full 8 x 6 board and 48 previews, and memory after 30 minutes, are unmeasured | Frame recording and heap snapshot on a phone |
| Tap and buy sound quality is unlistened; placement reuses the `buy` sample | Dan listens, or a cold playtest comment |
| Not known whether the Doctrine tab reads as a decision, or whether the Upgrades button badge is noticed | Cold playtest, count players who open Upgrades by minute 10 |
| The blocked-storage case loses everything on reload with no message, in a game whose point is returning | Open the game in a private window; decide whether to show a banner using `game.storage.persistent` |
| The pause button does not stop the economy and "pause" for a portal still counts production; a portal reviewer may expect pausing to pause | Check CrazyGames and GamePix review notes for idle games; read the pause rule in [crazygames-checklist.md](../crazygames-checklist.md) |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`. Re-scored 2026-12-02 by the agent that wrote the change (no second reviewer available): scores for sections the grid did not touch are kept from 27 Nov.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook is verb-led and names the twist (placement on a board, launch, doctrine); its weakness is stated in 0.3 and 6.4 |
| 0.2 | 1 | Landscape, portals and the 8-hour offline design given, but first-session length and audience are admitted unknown |
| 0.3 | 2 | Three named games, the differences, the link, and the hook-check verdict quoted with the note that it predates the board |
| 1.1 | 2 | 1.1 table with action, feedback, seconds, reward, and tap value formula |
| 1.2 | 1 | Bot evidence of no 90 s gap is given and the "glow makes it a lookup" objection is stated; fun for a person is marked not known yet |
| 1.3 | 2 | Rules table with numbers, the ring argument, the five tradeoffs, the smart against naive table (2.0x same machines, 2.3 to 2.5x first launch), Marks, the machine table; no person has played it |
| 1.4 | 2 | 1.4 table gives tile size, button sizes, undo window, shake, particle, hit area and save numbers; latency honestly unmeasured |
| 1.5 | 2 | 1.5 table by stage with bot times per rock and board sizes, events, goals, and the change in the rock-time curve stated |
| 2.1 | 1 | Table is built from test bands and bot runs; minute 5 and 15 are approximate and doctrine timing is not measured on its own |
| 2.2 | 1 | First rock and rock 4 are quantified, but only for a bot; hours to see everything is not known yet |
| 2.3 | 2 | 2.3 table with trigger and interval; counts given for the bot |
| 2.4 | 2 | 2.4 lists each ad call, who triggers it, the tap after an ad, and what a failed ad does |
| 3.1 | 2 | Load measured before the board, taps to first Drone, ghost hand and the coach line described |
| 3.2 | 2 | Two wireframes with coordinates from the layout code, priorities, text sizes and tap sizes, and the one size that is below the rule |
| 3.3 | 2 | 3.3 table says what is and is not done, including shape-coded veins and no keyboard placing |
| 3.4 | 2 | 3.4 table with phone, desktop and iframe, untested items named |
| 4.1 | 1 | Brief values and the board identity are described, but the visual critique no longer applies and was not re-run |
| 4.2 | 2 | 4.2 table per action with samples and volumes; licence caveat and unlistened music stated |
| 4.3 | 1 | Moments listed, and the existing cover and videos are said to be out of date; contents never checked |
| 5.1 | 2 | 5.1 explains the pure economy, the cached layout, where each part lives, the rate audit and the seeded events and veins |
| 5.2 | 1 | Load, bundle and idle frame measured before the board; no frame target, no memory, no late-game frame figure |
| 5.3 | 2 | 5.3 table with status and a reason per row, including why Crew was removed and why zones were rejected |
| 5.4 | 2 | 5.4 table: pause behaviour, ad calls, exact v6 save contents, the v5 migration with an example, blocked storage, age rating unknown |
| 6.1 | 2 | 6.1 defines every term and unit, and the two words that changed meaning (vein, glint); no banned words in prose |
| 6.2 | 2 | 6.2 table gives actual behaviour per row including picking, undo, marks at the top and a launch mid-pick |
| 6.3 | 1 | Only shared lines plus next-day return and the new placement row; first goal and second visit are not measurable with the existing log |
| 6.4 | 2 | Status, date, what was tried and dropped, rock table, differences from the log and seventeen risks each with a test |

**Total:** 46 of 54 (85%). **Result:** pass. **Changes from 27 Nov and 1 Dec:** 4.1 drops from 2 to 1 (the visual critique was for the round rock); every other score is unchanged. The rock board does not change the bot-only evidence limit: 1.2, 2.1, 2.2, 6.3 stay 1. **Gaps to close:** 0.2, 1.2, 2.1, 2.2, 4.1, 4.3, 5.2 and 6.3 need real player data (cold playtests, `?playtest=1`), a visual critique of the board with phone-size screenshots, a frame and memory measurement with the board, and a look at the cover and videos. In the game itself: check on a phone that 41 px tiles and 40 px Mark buttons are tappable; give keyboard access to placing and glints; decide whether pause should stop production for portal review; show a banner when storage is blocked.
