# Hearthwick design doc

- **Folder:** `games/hearthwick` (built 2026-11-29, ticket #241; the sections below say where the build differs from the first draft)
- **Doc type:** intent (written 2026-11-28), updated after the first build on 2026-11-29. Lines that carry a number from the code name their file; the rest are still targets
- **Last checked against the code:** 2026-12-04, the visual pass (#315: `src/palette-theme.ts`, `src/tiles.ts`, `src/scenery.ts`, `src/board-frame.ts`, `src/juice-fx.ts`, `src/tile-layer.ts`; section 4.1a); 2026-12-03, the "more addictive" pass (#314: `src/combo.ts`, `src/combo-fx.ts`, `src/end-info.ts`, `src/sim/rewards.ts`, `src/decor-draw.ts`, combos in `src/sim/board.ts`) and the village panel rework (#312); the rest 2026-11-29. Dan hand-played the 2 Dec build and found the village panel unclear (fixed in #312) and the game "not very addictive" (#314, bot-proven only). Not on a real phone; every claim about feel is still a target.
- **Owner:** Dan Peck
- **Criteria:** v2
- **Related:** ticket #241 (parent #240). Replaces Tidal Merge; retiring it is #246 and waits for a playable Hearthwick build. Status log: [docs/games/hearthwick.md](../games/hearthwick.md).

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Hearthwick" is a working title and has not been checked on itch.io search. No real player has played this game. Every number below is a **target** set before building unless it names a source file or says "measured". The word "target" is not repeated on each line.

Three inputs are not final yet, and this doc says where each one is assumed:

1. **Shared meta system (#249).** Done: committed in 87900ca, and `games/hearthwick/src/meta.ts` uses it (`recordPlay`, `daily`, `submitDaily`, `claimReward`, `rewardTotal`, `unlock`, `bump`, `setMax`, `share`, `streak`).
2. **`docs/portfolio-matrix.md`** did not exist when this doc was written; it does now (#255) and lists this game as the match-3 restoration slot.
3. **Feel profile, shell variants and art direction (#248, #252, #253) are queued, not built.** 4.1 and 3.2 state the choices this game wants; each is confirmed or changed when its ticket lands.

## 0. Concept

- **Hook (one sentence, verb-led):** Swap tiles to match three or more, and every level you clear mends one piece of a snowed-in mountain village, so the grey map on the right turns to colour and its windows light up as you play.
- **Audience and session:** Casual match-3 players who like home-restoration games, on phone or desktop, in a portal iframe or on itch.io. Landscape 1280 x 720 (the portfolio canvas, [design-system.md](../design-system.md) section 3c) on desktop and by default, and since #318 a portrait layout, 720 wide and 1280 to 1680 tall, on an upright phone (3.2a). One level takes about 90 s including animation. A session is 4 to 8 levels (6 to 12 minutes); the daily board adds about 3 minutes. No lives and no energy: a failed level restarts at once, with no wait.
- **Nearest live games and the difference:** From general knowledge, not from a portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set).
  - *Gardenscapes and Homescapes* (match-3 plus a home to restore): lives, energy timers, an endless level list, and paid boosters. Hearthwick is finite (36 levels, 9 buildings), has no lives or timers, and finishing it is the point.
  - *Royal Match and Candy Crush style browser clones*: a level map with no visible consequence. In Hearthwick the village sits beside the board during play, so each match visibly feeds the repair.
  - *Merge Dock* (our own, kept as the one merge game): drag-merge in a harbour, landscape. Hearthwick is swap-match on a fixed 7 x 7 grid, in a snowed-in alpine village, with a colour-returns look. They share no verb: Merge Dock merges, Hearthwick swaps.
  - *Browser restoration match-3 games* (Runefall and Park Town on CrazyGames, VegaMix Match-3 Village and Gem Valley on Playgama, Magic Jewels Castle): the same idea, found by the hook check of 2026-11-29 ([research/hook-check-hearthwick-2026-11-29.md](../research/hook-check-hearthwick-2026-11-29.md), search summaries only, not play-tested). The idea alone is not a hook. What the summaries do not mention is a finite game, the village on screen during play, and no lives or energy. On itch.io the search found no direct match.
  - Whether that is enough to stand out: no evidence yet. Test: ten minutes in VegaMix Match-3 Village and Runefall before more than the first 12 levels are built (the hook check's task list).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Read | Looks for a pair that is one swap from three | Board of 7 x 7 tiles; the level goal and moves left at the top of the village panel; after 6 s idle one valid swap pulses | 1 to 4 s | None |
| 2. Swap | Taps a tile then an adjacent tile, or drags a tile onto its neighbour | Tiles slide over 0.18 s; soft wooden click | 0.18 s | None |
| 3. Match | Nothing | Matched tiles pop (0.15 s), particles, a note on a pentatonic ladder (one rung per cascade step, 7 rungs), a chain word from step 3, score text | 0.15 s | 10 points per tile; goal counter ticks |
| 4. Fall and refill | Nothing | Tiles above fall at 0.09 s per cell, new tiles drop in from the top | 0.2 to 0.5 s | Cascades give a multiplier of 1 + 0.5 x (step - 1) |
| 5. Cascade check | Nothing | If the fall made a new match it repeats from step 3 after a 0.12 s beat | 0 to 2 s | Bonus tiles (see 1.5) on 4-in-a-line, L or T, and 5-in-a-line |

One move costs 1 of the level's 18 to 30 moves. A full loop is 3 to 5 s with cascades. An invalid swap (makes no match) slides over and back (0.18 s each way) and costs no move.

### 1.2 Why one loop is fun on its own

Intent: every swap has a small question ("which of the valid swaps clears the most, or sets up a bonus tile"), and a cascade is an unplanned reward. The village, stars, daily and unlocks add no part of this loop. Evidence so far: the sim exists as pure logic (`src/sim/board.ts`, no Pixi) and three bot checks pass in `src/levels.test.ts` (numbers in 6.3). They say the level data has a skill gap; they do not say it feels good. Measured on the first build: a greedy bot averages 9.2 tiles cleared per move on level 1 (4 kinds), 6.4 on level 12 and 4.9 on level 25, and 39% of its moves on level 1 carry a cascade. That is more cascading than the first draft assumed ("1 to 2 per level"), so the goal sizes in 1.5 are bigger than the first draft's, and the doc's "cascades are rare" claim is withdrawn. The three checks (targets in 6.3):

- A random-valid-move bot clears level 1 in at least 40% of 100 seeded runs. If it clears nearly always, the level is too easy to show skill.
- A greedy bot (picks the swap clearing the most tiles) clears level 1 to 3 in at least 90% of 100 seeds, which is the ticket's "bot test clears level 1 to 3".
- On level 12, the greedy bot clears at least 20 percentage points more often than the random bot. If not, the game is luck and the design changes.

Bots cannot say it feels good. That is settled by 2 minutes of self-play by the owner, then 5 cold playtests (6.3).

player evidence: Dan hand-played the 2 Dec build on 3 Dec 2026 and said "it works, but it is just not very addictive at the moment". That is the only player data there is, and it is negative. #314 answers it with four changes (1.6, 2.3, 2.5, 4.2); no player has played any of them, so this line stays at 1 until a person does. The test that would settle it: Dan plays 10 minutes of the new build and says whether he wanted one more level; then the 5 cold playtests with the `?playtest=1` log.

### 1.3 Choices and risk versus reward

- **Which swap to make.** The player picks from all valid swaps. Matching low on the board gives few cascades; matching high gives more chance of cascades but wastes tiles that were about to fall into place.
- **Clear for the goal or build a bonus tile.** Making a 4-in-a-line costs the same single move as a 3-match but leaves a Rope tile that later clears a whole row or column. Spending moves to build it risks running out. Using it too early wastes it.
- **Spend a booster or take the risk.** Boosters (Mallet, Shuffle, +3 moves) cost Kindling earned from the daily reward only (2.4). Using one on a level that could be cleared without it is allowed and wasteful.
- **Best known strategy (a prediction, untested):** work from the bottom rows to keep the board settled, aim each move at the level goal first, and save bonus tiles for the last 3 to 5 moves. It is not the only strategy because top-of-board play produces cascades by chance, and the goal types in 1.5 reward different habits (collecting one kind, thawing frost, dropping lanterns). Test: compare the greedy bot against a bottom-first bot on levels 7, 12 and 20; if one wins on all three by more than 15 points, add a rule that breaks it.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Grid | 7 columns x 7 rows, cell 88 design units (616 x 616) | `src/sim/board.ts` (`COLS`, `ROWS`), `src/play.ts` (`CELL`, `BOARD_Y`) |
| Select and swap | Tap tile, tap neighbour; or drag from a tile more than 30 units toward a neighbour. Tapping a non-neighbour moves the selection | `src/play.ts` (`pick`, `dragMove`, `DRAG_START`) |
| Input to response | Selection highlight on the same frame as the tap; swap starts the same frame as the second tap (the sim resolves in the tap's frame, the presenter starts the slide in the next update). Not measured in ms yet | `?playtest=1` frame log still to do |
| Swap animation | 0.18 s linear slide; invalid swap slides over and back in 0.36 s | `src/presenter.ts` (`SWAP_TIME`) |
| Match pop, fall, cascade beat | 0.15 s, 0.09 s per cell, 0.12 s | `src/presenter.ts` (`POP_TIME`, `FALL_PER_CELL`, `BEAT`) |
| Input buffer | One selection can be made while tiles resolve; the swap runs when the board settles. A second buffered tap is dropped | `src/play.ts` (`queued`) |
| Cascade speed-up | After 1.5 s of one resolve, the animation runs at 2x so a long cascade never blocks input for more than 2.5 s | `src/presenter.ts` (`SPEED_UP_AFTER`) |
| Hint | The best valid swap (most tiles cleared) pulses after 6 s idle, and at once on a lesson level. A move or a new level clears it | `src/play.ts` (`HINT_AFTER`, `bestHint`) |
| Shake, hit-stop, flash, slow-mo | A bonus tile firing: `Shake` trauma 0.6 (2.5 units of the 7 unit maximum), hit-stop 40 ms. A cascade step adds shake from step 3 (trauma 0.45 at step 3 up to 0.9 from step 6, 5.7 of the 7 units), a 50 ms freeze and a board flash from step 4, half speed for 0.45 s from step 6. All off in reduced motion; the chain words stay | `src/play.ts` (`chainFeedback`), `src/combo.ts` (`chainFx`), `src/combo-fx.ts`, `packages/core/src/juice.ts` |
| Haptics | `navigator.vibrate(10)` on a bonus tile fire, only where it exists and sound is not muted | `src/play.ts` (`onPresenter`) |
| Keyboard | Arrow keys move a cursor, Space or Enter selects, then arrow plus Space to swap | `src/play.ts` (`keyboard`) |
| Fixed step | None: the game is turn-based. The sim advances by moves, not by time; animation uses real frame time and never changes the outcome (`src/presenter.test.ts` replays games at 60, 144 and 240 Hz, jittered, and with one 5 s frame, and checks the same events and the same final picture) | `src/sim/board.ts`, `src/presenter.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Levels 1 to 2 | 4 tile kinds, no obstacles, 22 to 24 moves, goal: collect 34 to 36 of one kind (measured: a greedy bot clears 8 to 10 tiles of the goal kind per 3 moves; see 1.2) | `src/levels.ts` (`LEVEL_SPECS`) |
| Level 3 | Rope bonus tile (4 in a line makes a rope that clears its row or column), taught by a planted 4-match | `src/levels.ts` (`plant: "rope"`), `src/sim/board.ts` (`plant`) |
| Level 5 | Bell bonus tile (L or T of 5 clears a 3 x 3), taught by a planted L | `src/levels.ts` |
| Level 7 | Frost: a tile under two layers of frost cannot move or match; each step that clears a tile beside it removes a layer. Goal type "thaw all frost" | `src/levels.ts`, `FROST_HITS` in `src/sim/board.ts` |
| Level 9 | 5th tile kind | `src/levels.ts` |
| Level 11 | Hearth bonus tile (5 in a line; swap it with any tile to clear every tile of that kind), taught by a planted 5-line | `src/levels.ts` |
| Level 12 | Two bonus tiles swapped together (Rope + Bell makes a band three rows and three columns wide), taught by a planted rope and bell side by side; the goal went from 25 to 37 because the planted clear is large | `src/levels.ts` (`plant: "combo"`), `comboCells` in `src/sim/board.ts` |
| Level 13 | Drift: a blocked cell that takes two steps beside it to clear; tiles fall around it and refill from just above it | `src/levels.ts`, `DRIFT_HITS` |
| Level 17 | Goal type "bring 3 lanterns down": lantern items start in the middle rows (3 to 4; 4 to 5 when another goal shares the moves), fall to the bottom row and leave | `src/levels.ts` |
| Level 25 | 6th tile kind and two goals at once (a goal size and a thaw or lantern goal) | `src/levels.ts` |
| Levels 33 to 36 | The four clock tower levels: frost, lanterns and drift together, two or three goals, 27 to 32 moves | `src/levels.ts` |

Levels are data (a goal, a move count, a seed, frost, drift and lantern positions drawn from the level's own seed), not code. A level is accepted only if the greedy bot clears it between 55% and 95% of 100 seeds (levels 1 to 3: 90% or more, since the 90% line in 6.3 and a 95% ceiling cannot both hold for a tutorial), so a level with no way to win, or no way to lose, cannot ship. The board with no valid move reshuffles for free (6.2), so a stall never ends a run. What stops one strategy always working: obstacles change which cells matter, and goals change what counts as progress.

Measured clear rates of the greedy bot, 100 seeds per level (`src/levels.test.ts`, run 29 Nov, before #314): levels 1 to 3: 99%, 100%, 100%; 4 to 12 between 72% and 90%; 13 to 24 between 55% and 77%; 25 to 36 between 55% and 70%. Re-run 3 Dec (#314): the greedy bot now takes the special-tile combos, which lifted levels 4 and 5 by 2 to 3 points and pushed the ramp test over its 3x limit, so level 4 went from collect 42 to 43 and level 5 from 44 to 45 (rates 86% and 89%), and level 12, which gained the combo lesson, from collect 25 to 37 (see 6.3 for all 36). The move counts run from 16 to 34, wider than the first draft's 18 to 30: thaw levels needed fewer moves and lantern levels more. "Greedy" is goal-aware (it weights tiles of the goal kind, tiles beside frost and tiles under a lantern), so these are the clear rates of a decent player, not a careless one. Real players will clear fewer; re-tune from the playtest log.

### 1.6 Loss to retry

What a loss is and how fast the player is back in. All numbers are from the code or from bots; no person has lost a level in this build while being watched.

| Measure | Value | How measured |
|---|---|---|
| Seconds from loss to playing again | 0.6 s from the last tile settling to the panel (`endTimer`), then 1 tap on Try again and 0.18 s to a playable board (taps: 1). Same board and same lucky tile every retry (the level seed is fixed and a loss does not advance the save counter) | `src/play.ts`; Chromium, 3 Dec: tap to `Moves` visible in 184 ms on level 36 |
| Near-miss share of losses (lost within 5 moves of the goal, by the bot's own rate of progress) | Greedy bot: 38% of 390 losses (1440 runs over all 36 levels, 40 seeds each); plain bot (never uses a bonus tile): 33% of 708. Mean goal done at the loss: 77% and 71% | `src/sim/pacing.test.ts` (`HW_REPORT=2`), `missInfo` in `src/end-info.ts` |
| Losses that feel unfair (cause not visible to the player) | Bonus tiles and chain steps that make a loss feel random are not explained on the loss panel; a reshuffle with no valid move is free but shows only "Shuffling". The lantern and frost goals can lose with one lantern or one frost left and that is shown in words ("2 lanterns still up") | Reading the code; to be asked of players |
| What the loss screen shows | The goal in words ("So close: 6 Wool short", "Not quite: 2 lanterns still up", joined with "and" for two goals), "About 5 more moves would do it" when that is 5 or fewer (estimated from this run's goal progress per move), a bar with the percentage of the goal done, Try again as the primary button, +3 moves, Home. No timer, no life lost, no ad before a retry in the first 5 minutes | `src/end-info.ts` (tested in `src/end-info.test.ts`), `src/play.ts` (`showEnd`) |

The near-miss share is lower than a "one more try" game would want (a bot that is goal-aware loses by a wide margin as often as by a narrow one), so the "so close" line shows on about a third of losses. Whether it makes a player retry is not known; it is what the first playtest asks.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Level 1: 4 tile kinds, the village in grey, no boosters, no Daily, no Levels button | The first tap on Play (title shows the village at 0% colour) |
| Minute 5 | Levels 3 to 4: the Rope; the Bakery restored (building 1); the Daily board, the Daily reward, Kindling and the three boosters appear; the Levels map appears after level 1 | Clearing level 4 completes building 1 (4 levels per building) (`boostersOpen` and `refreshTitle` in `src/play.ts`) |
| Minute 15 | Levels 9 to 10: 5th tile kind, frost (from level 7), the Bell (from level 5); 2 buildings done, third in progress | Reaching level 9 (5th kind) and clearing level 7 (frost) |
| Level 4 onward | The first lucky tile can appear on level 4 (never on a teaching level: 3, 5, 11, 12), then one every 3 to 5 levels; a decoration can drop on any win (8%); two bonus tiles swapped together is taught on level 12 | `src/sim/rewards.ts`, `src/levels.ts` |

The player never waits to play the next level. Nothing is gated by a timer or by spending.

### 2.2 Playtime and replay

- **First session:** 6 to 12 minutes, 4 to 8 levels, one building lit (target). Re-measured with bots on 3 Dec 2026 (`src/sim/pacing.test.ts`, `HW_REPORT=2`, 100 players each, the first 8 levels in order with a retry until each is won): the greedy bot needs 8.9 attempts and 143 moves for 8 levels, animation 2.1 minutes plus 2.5 s of thinking per move (an assumption) 6.0 minutes, 8.1 minutes in all, about 1 minute per attempt (45 to 50 s on levels 1 to 3, 39 to 69 s on 4 to 8); the smart bot 8.6 attempts, 132 moves, 7.5 minutes; the plain bot (ignores bonus tiles) 10.5 attempts, 190 moves, 10.6 minutes. So a first session of 6 to 8 levels is about 8 minutes for a decent player and about 10 for one who ignores the special tiles; the first building (levels 1 to 4) takes about 3.5 minutes for the greedy bot. Real players will be slower: the think time is a guess. The 90 s per level in section 0 was a target; the bot figure is about 60 s.
- **Whole game:** 36 levels x about 90 s x 1.3 attempts is about 70 minutes to finish once. Replaying for 3 stars adds about 40 minutes. Total to see everything: about 2 hours. All three figures are estimates; the test is the `?playtest=1` log from 5 cold players (6.3).
- **Replay drivers:** the daily board (a fixed seeded board, 25 moves, score race against yourself; boosters are off on it), 3-star replays that unlock one furnishing per building, a streak, and 12 achievements. No procedural endless mode at launch (5.3).
- **What changes on replay:** the same level plays the same each time (fixed seed per level, so a plan can be learned). The daily is a new board every local day.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Pop, particles, note on the ladder | Every match | Every 3 to 5 s |
| Chain word ("Sweet", "Great", "Wonderful") with an "x4" counter, shake, flash, slow-mo | A chain of 3 steps or more (the word), 4 (flash and freeze), 6 (slow-mo) | Greedy bot: a chain of 3 or more on 19% of moves in levels 1 to 3, 7% over all 36 levels; 4 or more on 2.6%; 6 or more on 0.3% (`HW_REPORT=2`, 3 Dec) |
| Two special tiles swapped together (cross, band, 5 x 5 block, colour storm, clean sweep) | The player swaps two bonus tiles | Taught on level 12. The smart bot does it 0.5 to 0.9 times per attempt on levels 1 to 6, 1.3 times on level 12 (the planted pair), and 0.0 to 0.3 times on levels 13 to 36 (`HW_REPORT=1`) |
| Lucky tile (2 moves or 5 Kindling when cleared) | A level offers one: never in the 2 levels after the last, 34% on the 3rd, 50% on the 4th, certain on the 5th (`luckyChance`) | Every 3 to 5 levels (92% of gaps; up to 7 across a teaching level), 4.2 on average (`src/sim/rewards.test.ts`, 4000-level walk) |
| Village decoration (`d1` to `d6`) | A won level, 8% each, never one you own | About 1 win in 12; a full playthrough of 36 levels shows about 3 |
| Bonus tile made, then fired | 4 or 5 in a line, L or T, then a swap | About once per level |
| Cascade multiplier text | A match caused by a fall | Measured: 39% of a greedy bot's moves on level 1 and 17% on level 25 carry a cascade (1.2) |
| Stars (1, 2 or 3) | Goal met; 2 stars at 25% moves left or more, 3 stars at 45% or more | Every level, about 90 s |
| Village piece mended, 1.2 s animation | Clearing a level | Every level, about 90 s |
| Building lit, collection item (`b1` to `b9`) | Clearing the 4th level of a building | Every 4 levels, about 6 minutes |
| Furnishing (`f1` to `f9`) | 3 stars on all 4 levels of a building | Player-driven |
| Daily reward (Kindling, 10 + 2 per streak day, cap 50) | First `claimReward()` of the local day | Daily |
| Streak, grace day every 7 streak days (max 2 held) | `recordPlay()` on a new local day | Daily |
| Achievement | A counter reaches its target (`bump`, `setMax`) | See the list in 2.4 |
| Whole village lit, clock tower tolls | Clearing level 36 | Once, at about 70 minutes |

Short hits (match, cascade) are balanced by one level-sized goal (a building) and one long goal (the whole village).

### 2.4 Monetisation

- **No purchases.** There is no shop and no real-money currency.
- **Kindling** is the soft currency. It comes from the daily reward (`claimReward()`, using the Meta defaults: 10 base, 2 per streak day, cap 50) and, since #314, 5 at a time from a lucky tile that pays Kindling instead of moves. The balance is `meta.rewardTotal()` plus the stat `kindlingBonus` minus the stat `kindlingSpent`, because `Meta` does not expose spending; the game bumps `kindlingSpent` when a booster is used. A booster costs: Mallet (clears one tile) 10, Shuffle 10, +3 moves 15. Every level is clearable with no booster (the greedy bot uses none). Boosters and Kindling show only after the first building (`boostersOpen`), and are off on the daily board. The first-try clear rate target for people is 70% or more for levels 1 to 12 and 45 to 60% after; the greedy bot's clear rates are in 1.5.
- **Stuck help:** after 3 failed attempts in a row on one level, one free +3 moves is offered once for that level. It costs nothing, never expires and is not shown as a timer.
- **Ads, if the portal runs them:** through `RunBreaks`, never by a direct portal call (see the ticket "Route the remaining direct ad calls through RunBreaks"). No ad in the first 5 minutes. After that, at most one break after every third cleared level, and never within 2 minutes of the previous one. One optional rewarded ad on the fail screen gives +3 moves, shown only where the portal has ads (`portal.hasAds`; none on itch.io). In code: `RunBreaks(portal, 3, 120_000)`, with `beforeNextRun()` called only 5 minutes or more into a session (`FIRST_AD_AFTER_MS`). If an ad fails to load, nothing is shown and the player goes straight on.
- **Dark patterns avoided:** no countdown timers, no fake scarcity, no expiry on anything earned, no penalty for missing a day beyond the streak count (the shared meta rule), and a missed day is covered by a grace day when one is held.
- **Achievements (12, `src/meta.ts`):** `matches` 500 and 5000; `levels` 10, 25 and 36; `bestCascade` 4 and 7; `dailies` 7 and 30; `ropes` 25; `hearths` 5; `stars3` 12.

### 2.5 Why come back

| Question | Answer |
|---|---|
| What is left waiting when a player leaves? | The next building, half mended or not started, shown on the title ("Next: Well, level 1 of 4") with its four pips; today's daily board and its Kindling reward if not yet taken; the streak (at risk until they play today); decorations not yet found (six, rare); the three-star replays that unlock each building's furnishing |
| What brings them back on day 1 and day 7? | Day 1: the building they stopped in front of, with the next level one tap away, and the daily reward. Day 7: the 7-day streak (which earns a grace day) and the daily board, plus the chance of a decoration appearing in the village. Named hooks, not measured ones |
| Targets: D1, D7, sessions per player per day | D1 25%, D7 8%, 1.5 sessions per player per day. Guesses for a casual browser game; no data |
| How tracked, and what cannot be measured | Portal dashboards (itch.io, others) for D1 and D7 once the game is live; `?playtest=1` log for levels per session. Cannot be measured yet: anything, because no real player has played this build. Bots cannot return tomorrow |
| Anything that pressures the player? Why it is fair | The streak count falls to 1 after a missed day unless a grace day covers it (the shared `Meta` rule, 2.4). No timers, no lives, no energy, nothing expires; lucky tiles and decorations are never needed to win |

player evidence: none yet. The test that would settle it: five players, then a second session a day later, counted in the playtest log; or the itch.io return-visitor figure once the page has a week of traffic.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 3 s or less on a mid phone, 5 s budget. First reward (the first match): 15 s or less after load, since level 1 opens with the board ready and no menu.
- **What teaches the game (no wall of text):** level 1 is the tutorial. The board has a pre-placed valid swap that the hint pulses at once (not after 6 s) and the `TeachOverlay` hand from `packages/core/src/teach.ts` shows one swap gesture. Level 3 forces a 4-in-a-line and highlights the Rope that appears. Level 5 does the same for the Bell, level 11 for the Hearth, level 7 for frost, level 12 for two bonus tiles swapped together ("Rope plus bell: huge blast"). Each is one gesture and one line of 31-unit text, shown once and saved.

### 3.2 Screens and hierarchy

Screen list as built: title (village at its current colour, Play or Continue, the streak line, Levels, the daily board and reward buttons, a reduced-motion toggle, mute), map (nine building cards with four level buttons each, opened from Levels), play, pause (the shared `PauseMenu`: Resume and Home; there is no Restart in it, the fail screen has Try again and a won level has Replay), level end (win and fail), daily end. The title and the map are two screens; the hub shell from #252 was not used.

```
Play screen (1280 x 720)
+--------------------------------------------------------------+
|  [II]  Level 7: Thaw 9 frost            Moves 14    [mute]   |
| +-------------------------+   +-----------------------------+|
| | 7 x 7 board             |   |   VILLAGE (grey to colour)  ||
| | 88-unit cells           |   |   Bakery  Well   Inn        ||
| |                         |   |   [ruin]  [lit]  [ruin]     ||
| |                         |   |                             ||
| |                         |   |   Goal  [*] 4 / 9 frost     ||
| |                         |   |   Score 1,240   Stars o o o ||
| +-------------------------+   +-----------------------------+|
|  Boosters: [Mallet 10] [Shuffle 10] [+3 moves 15]            |
+--------------------------------------------------------------+
```

```
End-of-level screen (win)
+--------------------------------------------------------------+
|        The Bakery is mended!   * * o                         |
|   [village panel animates the new piece, 1.2 s]              |
|   Moves left 7     Score 2,360                               |
|                                                              |
|     [Replay for 3 stars]      [Next level  >]  (primary)     |
|   Fail: "Out of moves"  [Try again] (primary)  [+3 moves ad] |
+--------------------------------------------------------------+
```

**Village panel rework (#312, 3 Dec 2026).** Dan hand-played the build and said the panel did not relate to the game: nine grey slabs, one with a purple box, three unlabelled stars. What changed, all in the right column of the play screen and on the title:

- **Shapes.** Each building is a recognisable paper cut-out (`src/buildings.ts`): bakery with chimney and loaf sign, well with roof and bucket, inn with big door and hanging sign, chapel with steeple and cross, smithy with anvil and chimney, mill with sails, library with columns and books under the pediment, market with a striped awning and fruit, clock tower with a clock face. Four layers, one per level cleared in it: 1 walls, 2 roof, 3 door and trimmings, 4 lit windows (and smoke, forge glow, lamps, turning sails). An unbuilt layer is grey under snow; the snow thins as the building is mended.
- **Which one and how far.** The building being mended has an accent-tinted card, a frame, a hammer badge, and the header line above the grid reads "Bakery: level 2 of 4" with four pips at its right (cleared level = filled green, level in play = accent ring with a dot, not yet = empty ring, so the three states differ in shape as well as colour). The title shows "Next: Bakery, level 1 of 4", the same four pips under the highlighted building, and its name on an accent tab. In a level the nine names are not drawn under the buildings (a 31 unit name would take half of each 85 unit cell); the header names the one in play and the title and map name all nine.
- **The repair.** On a cleared level the end panel draws the building at 230 x 176 units, filling the new layer in from grey to colour over 1.2 s after a 0.25 s wait (`repairStage`), then the line "Bakery: 3 of 4 mended" fades in (or "Bakery: mended and lit" on the fourth level, with the windows lit and smoke rising). With reduced motion the new state and the line appear at once. The goal bar under it now names the next level ("Next: Bakery, level 4 of 4").
- **Explanation.** The title says "Clear levels to mend the village". On levels 1 and 2 two muted lines sit under the goal: "Clear levels to mend the village" and "More moves left, more stars". The star preview has a label, "Stars if won" (the three stars show what the level would give if it ended now; moves left decide it, 25% for two and 45% for three).
- **Size.** The panel is 540 x 304 units (nine cells of 180 x 85) under the score row and above the boosters; all text in it is 31 units or more. A building is about 100 x 70 units in a level, 118 x 84 on the title.

As built, the play screen differs from the first wireframe in two places: the three boosters sit in the right column under the village (the board is 616 tall, so there is no row below it), and the goal text, score and star preview sit above the village. The end-of-level panel shows the mended building drawing itself over 1.2 s (with any decorations you own on it), the stars, the lines (at most three), the goal bar toward the next building, a small grey silhouette of the next building on the right (230 x 176 on the left, 160 x 122 on the right), and buttons Next level (primary, first), Replay and Home. A lost level shows "So close" or "Not quite" with the goal in words, how many more moves it would have taken when that is 5 or fewer, a bar with the percentage of the goal, and buttons Try again (primary), +3 moves, Home (1.6).

What the player must read, in priority order: (1) the board, (2) the goal and its count, (3) moves left, (4) boosters, (5) the village, which can be ignored mid-level without losing anything, (6) score and stars. Text never goes below 31 design units and tap targets are 88 units or more, per [design-system.md](../design-system.md); boosters and pause are 88 x 88.

### 3.2a Portrait layout (#318, 4 Dec 2026)

Dan decided portal traffic is mostly phones and match-3 is a portrait game, so Hearthwick has a second layout, built the way Merge Dock's was (#286, #290). **Evidence so far is bot and screenshot only (Playwright Chromium with touch emulation at 390 x 844, 360 x 800 and 820 x 1180); nobody has played it on a real phone.**

- **Which layout.** `src/layout.ts` (pure, tested): `?layout=landscape|portrait|auto` in the URL, else the build default `VITE_HEARTHWICK_LAYOUT`, else landscape. `auto` is portrait when the screen is taller than wide and follows rotation and resizes live. Unset is landscape for every build, so no portal bundle changes until a build sets the variable; landscape and desktop keep every number they had (a test holds them). `orientation` is `"any"` unless the mode is landscape, so portrait and auto never show the "turn your device" screen. A layout change mid-level pauses the level and lays every screen out again (the lesson's ghost hand is re-aimed at the cells' new places).
```
Play screen, portrait (720 x 1280)
+------------------------------------+
| Level 15        [Skip] [II] [mute] |
| Moves 24                  Score 0  |
|             Stars if won  * * *    |
| Collect 28 Log   0 / 28            |
| +--------------------------------+ |
| |  7 x 7 board, 98-unit cells    | |
| |                                | |
| +--------------------------------+ |
|  [ Mallet ] [ Shuffle ] [+3 moves] |
|   10 Kindling  10        15        |
| +--------------------------------+ |
| | Chapel: level 3 of 4      o o O| |
| |  village: strip of 9 (3x3 from | |
| |  1559 tall)                    | |
| +--------------------------------+ |
+------------------------------------+
```

- **Stage.** 720 wide; the height follows the screen from 1280 (9:16) to 1680 (about 9:21), so a 390 x 844 phone gets 1559 and a 360 x 800 phone 1600 with no bars. On a wider screen (tablet, desktop window) the stage is 1280 tall, the view expands sideways as in landscape and the portrait content is centred. All scenes read one mutable layout object `L`, as Merge Dock does.
- **Play screen** (y at 1280 tall; every extra unit of height goes a quarter above the board and three quarters to the village panel). Top bar: "Level n", Skip (lessons), pause and mute, both 88 x 88. Row two: Moves (52 units) at the left, Score and "Stars if won" with the three stars at the right. Goals under them (up to two lines of 40). The board: 7 x 7 cells of 98 units, 686 wide, centred (landscape: 88). Under the board, in thumb reach, the three boosters at 200 x 88 with their Kindling price under each (31 units); on levels 1 and 2 the boosters are shut and the two hint lines use that row. Notices ("No match there", "Tap a tile to clear it") sit over the top row of the board on a dark pill. The village panel is at the bottom: a strip of nine buildings with its header and pips at 1280 tall, a 3 x 3 grid of 232 x 100 cells from 1559 up.
- **Title.** Name and tagline centred; the nine-building village grid in the middle (216 x 148 cells, taller on a taller stage); Play or Continue, Levels, Daily board, Claim Kindling and Reduced motion stacked from the bottom edge, 88 tall and 12 apart.
- **Level map.** One row per building (picture and name at the left, the four level buttons 88 x 88 at the right): 9 rows of 100 in 720 x 1280, so all 36 levels show without scrolling.
- **Pause.** The shared `PauseMenu` is built for 720 high; in portrait it is moved down to the centre of the stage and a second dimmer covers the rest, so the menu looks the same. **End panel.** A 680 x 1100 panel centred on the stage: title, stars, the mended building (230 x 176) and the next one (160 x 122) side by side, the mended line, the result lines, the goal bar, the Rate and More games links (itch) and the buttons; Next level on its own row, Replay and Home under it; a lost level has Try again and +3 moves on one row and Home under. Buttons hang from the panel's bottom edge, so Next level or Try again is always where the thumb is.
- **Look.** The dusk look of 4.1a is kept: the backdrop (`scenery.ts`, `ambient.ts`) takes the stage height so the ridges and cottages stay at the bottom and the sky grows.
- **Text and taps.** Nothing below 31 units; buttons 88 tall or more (the layout test checks every portrait height from 1280 to 1680).
- **Files.** `src/layout.ts` (geometry, board hit-testing), `src/map-draw.ts` (the level map in both layouts), `src/layout.test.ts`; `play.ts` reads `L` for every position. The orientation script `scripts/portal-checks/orientation-config.mjs` reads only `VITE_MERGE_DOCK_LAYOUT`, so for Hearthwick it reports "landscape" until it also reads `VITE_HEARTHWICK_LAYOUT` (outside this ticket's files).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Each of the 6 tile kinds has a different silhouette (log: rectangle, wool: cloud, loaf: oval, slate: diamond, pine: triangle, berry: circle with a stalk). Frost is a pattern (cross-hatch), not a colour. Colour is never the only signal. Since #315 `src/palette-theme.test.ts` runs the six tile colours through protanopia and deuteranopia matrices and holds them 45 apart in RGB | No person with colour blindness has looked at it; the simulation is a rough numeric check, not a screenshot review |
| Text size | Nothing the player must read below 31 design units | No user text scale |
| Controls | Tap-tap and drag both work (in portrait too: a 98-unit cell is about 53 px on a 390-wide phone); keyboard cursor works; no timed input, no hold. Boosters, pause, mute, Skip and every menu button are 88 units or more in both layouts (`src/layout.test.ts`) | No remapping |
| Audio cues | Every sound has a visual twin (pop is a burst, a cascade is a counter, a booster is a flash). The game is fully playable muted | No captions needed (no speech) |
| Motion | Shake is up to 7 units for under 0.5 s on bonus tiles and chains of 3 or more, with a flash and a pause from chain 4 and slow-mo from chain 6; a settings toggle turns shake, hit-stop, flash, slow-mo, the banner pop and the village animation to instant or off (`chainFx(step, true)` is tested to return none of them) | The reduced-motion setting has not been designed beyond that list; it is not read from the system setting at launch |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Touch: tap-tap or drag | Landscape by default (a portrait phone shows the rotate notice); with `?layout=portrait` or `auto` (#318, 3.2a) an upright phone plays in portrait with no notice. Uses `safe-area.ts` for notches. At 852 x 393 the scale is about 0.47, so an 88-unit cell is 41 px and the 31-unit text is 14 px. Portrait at 390 x 844: the stage is 720 x 1559, the scale 0.54, a 98-unit cell is 53 px and 31-unit text is 17 px |
| Desktop | Mouse (same as touch) and keyboard (1.4) | Canvas letterboxed to 16:9 |
| Portal iframe | As desktop | Sizes to test: 960 x 540, 800 x 450 and 640 x 360. At 640 x 360 a cell is 44 px, which is the smallest this layout allows |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief ([design-system.md](../design-system.md) five choices, proposed, confirmed by #253): **setting** snowed-in alpine village; **mood** cosy (mood-assigned display font Baloo 2); **mode** dark since #315 (a winter dusk; it was light, snow-day, until then); **energy** low; **shape language** soft rounded cut-paper shapes with a thin outline.

The idea that ties look to mechanic: the village starts as a desaturated blue-grey, and the colour saturation of the village panel equals levels cleared divided by 36, so progress is visible without reading a number. When a building is lit, the windows glow amber over 1.5 s (a lighter tint of the gold material so the glow reads against the paper). The palette that first shipped came from the generator (`src/theme.ts`, brief in `scripts/design/briefs.mjs`: `ice`, `cosy`, `light`, `low`, `hueShift: 30`, `actionShift: 150`): background `#c9eafe`, text `#071822`, primary `#037465`, accent `#7f366a`, tile colours `#5c818c`, `#6d6d63`, `#bf515e`, `#1c6589`. Dan hand-played it and said the colours feel dull and he gets no dopamine from it (#315); the generated look is a pale desaturated wash, so the game now draws with a hand-written palette (4.1a). `src/theme.ts` is unchanged (it is generated and the design checks still read it); the game imports `src/palette-theme.ts`, which spreads it and replaces every colour. Fonts (Baloo 2, Nunito), the type scale and the shape sizes are still the generated ones.

Feel profile (for #248): calm, untimed (a move limit, no clock), session-based, cosy; no background music (removed in #316); sound character wooden and woolly. Fits the "calm untimed" target the ticket asks for.

### 4.1a Visual pass (#315, 4 Dec 2026): dusk and hearth glow

The look is now a warm hearth against a cool winter dusk, so the board and tiles are the brightest, most saturated things on screen. What each part is, with the file that holds it:

- **Palette** (`src/palette-theme.ts`, named `*theme.ts` so `scripts/design/check-source.mjs` counts it as theme, not as raw hex in game code). Backdrop `#1a1450`, panels `#2a2266`, text `#fff3dc` (warm white), muted text `#c3b9f0`, accent (titles, score, Moves) `#ffc43d`, primary button `#c93f08` with white text, secondary button `#41389a`. The sky runs `#0c1446`, `#1d1a66`, `#3a2380`, `#7b2f86`, `#d4584f`, `#ff9a4d` from top to horizon. Tile bodies: Log `#cc6a1e` (orange-brown), Wool `#a35bff` (violet), Loaf `#ffd21a` (yellow), Slate `#2fb8ff` (cyan), Pine `#3be37f` (green), Berry `#ff2d6f` (pink-red). `src/palette-theme.test.ts` holds: text and accent at 4.5 to 1 or better on the backdrop, panels, plate and both cell colours; button labels at 4.5 to 1; every tile colour at 3 to 1 on both cell colours; the six tile colours at least 110 apart in RGB, and at least 45 apart for a simulated protanope and deuteranope (Vienot matrices). The helpers `contrast`, `luminance` and `colourDistance` live in the same file.
- **Tiles** (`src/tiles.ts`, `src/tile-fx.ts`): the six silhouettes are unchanged (log, cloud, loaf, diamond, pine, berry). Each now has a dark rim 3 units wide, a lit top, a shaded underside, a white specular shine, a soft shadow on the cell floor and a faint glow of its own colour. The selected tile lifts 6 units, grows 8%, glows amber (pulsing) and has a double amber ring. Bonus tiles (Rope, Bell, Hearth) have an amber halo that pulses, a gold double ring, a white glyph with a dark rim, two orbiting sparkles and a pale shine bar crossing every 1.6 s. Frost is icy glass with a cross-hatch and a sparkle, drift is a white block with a shade and a gloss, the lantern glows and flickers. With reduced motion the pulses, sparkles and shine hold still (time 0) and the colours stay.
- **Backdrop** (`src/scenery.ts`, `src/ambient.ts`): a 144-band dusk gradient, 70 stars, a warm glow on the horizon, three indigo ridges with a snow rim, nine cottages with lit windows, all drawn once per layout; plus 34 drifting snowflakes and 12 rising embers placed by a pure function of time (46 circles a frame, no per-point state; still, and no embers, with reduced motion).
- **Board and panels** (`src/board-frame.ts`): the board sits in an amber frame (dark orange outer rim, bright amber inner rim, a pale rim-light line along the top) with a warm halo of ten faint rounded rectangles, a dark plate and two-tone cells with a soft shade at the top. Village, level cards and end panel share one panel look: surface colour, a drop shadow, an amber-tinted rim and a lit top edge.
- **Feedback** (`src/juice-fx.ts`, `src/chain-juice.ts`, `src/land-fx.ts`, `src/combo-fx.ts`, `src/play.ts`): a burst in the tile's own colour (with a lighter tint and white; from chain step 3 also gold), 1.6 times the particle count of #314 (at most 130 per step; the pool is 160) and sizes up to 1.25 times larger; an expanding ring of light with a white-hot core on up to five cleared tiles, sized by the chain step (up to step 6); a floating "+score" at the middle of the cleared tiles that grows with the step and turns gold from step 3 (8 pop slots and 14 ring slots, both capped); a floating "+5 Kindling" or "+2 moves" on a lucky tile; squash and stretch on landing (flat to about 0.8 on touchdown, a spring past 1, settled in 0.28 s; 7% tall in the air); an amber screen glow (the board plus two halos past its frame) on any special tile made or fired and from chain 4. Reduced motion: no rings, no particles, no flash, no squash, no shake; pops appear in place and fade, and the colours stay.
- **Cost**: a resting tile is drawn once and kept (`src/tile-layer.ts`: one Graphics per cell, redrawn only when its position, size, squash, kind, bonus, frost or lucky mark changes, and every frame for animated ones: bonus tiles, the lantern, lucky tiles, the selected tile). Without that the new tile art cost about a fifth of the frame rate in headless Chromium (47.7 against 60 fps); with it the rate is 60 fps again, and with the CPU throttled 4x it is 20.3 against 18.3 fps for the old look (one run each, noisy). Not measured on a phone.

Evidence is bot and screenshot only (Chromium at 1280 x 720: title, level 12 mid-play, chain pops, the level-cleared panel and the level map, before and after). **Nobody has hand-played this look**; whether it feels rewarding is what the next hand-play must say.

**Art direction: Paper cut-out (#272, 29 Nov 2026), superseded in part by 4.1a.** Still true: Baloo 2 700, radius 24, panel 30, and the paper-unit building drawings with soft offset shadows (`src/paper.ts`). No longer true: the paper surface for panels and the board, the card ridges and the grain, and the paper-offset tile shadows (all replaced by 4.1a). Original text follows. Brief gains `art: "paper"`: Baloo 2 700 (already this game's mood font), no outlines, radius 24, panel 30, soft offset shadow 6. The backdrop is two ridges of card (the far one paler) with soft offset shadows and a fine seeded grain (520 flecks, drawn once into the static layer); the board plate and panels are paper sheets (`drawPanel` routes to the paper surface: wobbling edge, two offset shadow copies); tiles lose the slate outline and the ellipse shadow becomes two offset copies; each building stands on a soft offset shadow, gable roofs too. Saturation-equals-progress is unchanged. Layout, tap targets, text sizes, sim and levels unchanged. Critique 8 of 12 (`test-results/critique/hearthwick/critique.md`, scored by the drawing agent).

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Select a tile | Tile lifts 6 units, grows 8%, amber glow that pulses (#315), double amber ring | Light tap |
| Swap | Slide 0.18 s | Wooden click |
| Invalid swap | Slide and return, small wobble | Low double tap |
| Match | Pop 0.15 s, particles in the tile's own colour, a lighter tint and white (#315: 10 to 26 per tile, more with the chain, at most 130 per step, gold from chain 3), radius up to 17, an expanding glow ring on up to five tiles, a floating "+score" that grows with the chain, a banner "x2", "Sweet!  x3", "Great!  x4", "Wonderful!  x5" over the board | The match note one rung up a pentatonic ladder per chain step: E4 (330 Hz) then 370, 416, 495, 555, 660, 742 Hz, then stays at 742 Hz (cap 7 steps; `src/combo.ts`, `src/sfx-combo.ts`). All new sounds stay at or below 1 kHz; the music's melody is E3 to B4 |
| A word appears | The banner pops in (0.18 s) and rises and fades over 1.1 s | A rising slide (392 to 588 Hz) at chain 3, 4 and 5 |
| Two bonus tiles swapped | The combo name over the board ("Cross blast", "Triple band", "Big blast", "Colour storm", "Clean sweep"), the cleared area, shake | A low rumble (240 to 55 Hz with noise) |
| Lucky tile cleared | Gold particles, "Lucky!" and "+2 moves" or "+5 Kindling" | A rising slide (523 to 784 Hz) |
| Decoration dropped | A line "New: Cat on the Bakery roof" on the end panel and the prop drawn on the mended building and in the village panel | A rising tone (392 to 784 Hz) |
| Bonus tile made | Tile pulses with an amber halo and orbiting sparkles, ring flash, a short amber glow over the board (#315) | Chime |
| Rope, Bell or Hearth fires | Shake at 4 units, hit-stop 40 ms, more particles, amber glow over the board (#315) | Whoosh (the low thump is not made) |
| Frost hit or thawed | A layer drops (whole hatch to a faint one to none) | Crackle |
| Level cleared | The mended building fills from grey to colour over 1.2 s (instant with reduced motion), then "Bakery: 3 of 4 mended" appears; stars fill | Rising 3-note phrase |
| Building lit | Windows glow with a slow pulse; no chimney smoke | A warm low note (`SFX.lit`), not a chord |
| Fail | Board dims 20%, no shake | A single soft low note |

**Update 4 Dec 2026 (#316): the background music was removed at Dan's request ("the sound effects are enough"). Everything below about the music, `HEARTHWICK_MUSIC`, the music bus and the music-register tests is historical; only the sound effects remain.**

Audio sources and licences: sound effects are generated in code through `packages/core/src/audio.ts` (`SoundSpec`), so there is no sample licence to track. The chain notes are deterministic (the ladder), not randomised with `varyPitch`; the combo sounds sit in `src/sfx-combo.ts`. Music uses the shared music system (`MusicPlayer`) with a preset kept in the game (`HEARTHWICK_MUSIC` in `src/sfx.ts`, 70 bpm, major, a sine pad with a triangle melody and a sine bass), so no core file changed. It was written from music-theory rules. Dan reported "the music is too high pitched" on 3 Dec 2026 (#313): the melody was transposed up two octaves (transpose 24, low-pass 2200 Hz) and the generator's walk reached about MIDI 95 (2.8 kHz). It is now transpose 0 and 1600 Hz, so the melody spans E3 to B4 (165 to 494 Hz) with the shipped seed and never passes E5 (659 Hz) for any of 300 seeds (`src/sfx.test.ts`); pad (sine, 1100 Hz) and bass (sine, 420 Hz) are unchanged and melody gain stays 0.32. A person must still approve it by ear. If a recorded track is chosen by ear it needs a line in the asset licence manifest (see the "asset pipeline and licence manifest" ticket) and a person picks it, so it goes on the board as `needs-human`. Loudness: effect volumes are 0.1 to 0.32 and the music bus 0.16 (`src/sfx.ts`), guesses to be set by ear. The title screen has no music: it starts with a level and stops on Home.

### 4.3 Shareable moments

- A building lighting up (about 2 s, grey to colour, windows glowing) is the cover and GIF moment.
- The final clock tower tolling and the whole village lit at once (about 4 s) is the trailer ending.
- A 5-step cascade with the rising note ladder (about 3 s).
- The daily result text from `meta.share({ title: "Hearthwick Daily", score, extra: ["Best cascade x5"] })`: plain text, no tracking link.
- Cover and preview video are made in `release/itch-covers/` and `release/itch-gif-covers/` on the rules in the project notes.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

- **Renderer:** Pixi through `packages/core` (`game.ts`, `scene.ts`, `loop.ts`, `hud.ts`, `theme.ts`). No physics engine: movement is tweened (`juice.ts` `Tween`, `ease`). Tiles, the village and the lantern are drawn from vector shapes each frame (`src/tiles.ts`, `src/village.ts`, 49 tiles), so there are no image assets to load; the only files are the two fonts.
- **Core parts used:** `Rng` and `hashSeed` (`rng.ts`), `SafeStorage` (`storage.ts`), `Meta` (`meta.ts`, #249), `TeachOverlay` (`teach.ts`), `EndPanel` (`end-panel.ts`), `PauseMenu` and `PauseButton`, `MuteButton`, `Button`, `simulate` and `rampReport` (tests), `MusicPlayer`, `Shake`, `HitStop` and `Particles` (`juice.ts`); `RunBreaks` from `@bg/portal`. Not used: `Analytics`, the shell variants (#252) and `Backdrop`.
- **Separation:** `src/sim/board.ts` is pure logic with no Pixi and no DOM. It takes a level and a seed and applies a swap, returning a list of steps (cleared, made and fired bonus tiles, frost and drift hits, falls, spawns, score). `src/presenter.ts` replays the steps as animation and `src/play.ts` draws it and takes the input. This keeps the sim testable by bot and lets animation speed change nothing.
- **Determinism:** a level uses a fixed seed (stored in the level data) and refills draw from one `Rng` in a fixed order (column left to right, bottom to top). The daily uses `dailySeed("hearthwick", day)` from `meta.daily().seed`. Same seed and same swaps give the same board, which is what lets bots and replays compare runs and what makes the daily fair.
- **Sim adapter:** `SimAdapter<S>` from `sim-harness.ts` with `tick` as one bot move (used in `src/levels.test.ts` on the daily board).

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | Not measured. Chromium headless loads the title in under 4 s in `e2e/layout.spec.ts` (`LOAD_TIMEOUT` 15 s) | The display test and a throttled-network run (to be recorded here) |
| Frame rate | 60 fps on a mid phone; the same animation result at 60, 144 and 240 Hz | The same events and final picture at 60, 144 and 240 Hz, jittered and with one 5 s frame (`src/presenter.test.ts`). After #315: 60 fps in headless Chromium with a GPU, and 20.3 fps against 18.3 for the old look with the CPU throttled 4x (one run each, noisy). Frames per second on a real phone: not measured | `src/presenter.test.ts`; the soak spec (Test T8) for frame-time drift, not run on this game yet |
| Bundle size | 1.5 MB total, no image assets (an assumption; portal limits are checked in `docs/portal-status.md` before upload) | 903 KB JavaScript (256 KB gzip) plus two fonts of about 34 KB each, from `npm run build -w games/hearthwick` on 29 Nov | The build output |
| Memory | Heap stays within 10% over a 10-minute soak | Not measured | Soak spec (Test T8) |
| Entities | At most 49 tiles, 9 village buildings, 160 live particles, 14 rings, 8 score pops, 46 snow and ember circles | 49 tiles (the board), 9 buildings, `Particles(160)` in `src/play.ts`, `RINGS` 14 and `POPS` 8 in `src/juice-fx.ts`, `SNOW` 34 and `EMBERS` 12 in `src/ambient.ts` | Code |

Cells that say "not measured" are filled in when someone runs that check.

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 36 hand-set levels as data, 3 goal types | In | Ticket wants levels, and a finite game is the difference from competitors |
| 3 bonus tiles (Rope, Bell, Hearth), Frost, Drift | In | Enough depth for 36 levels; the sim checks each level |
| Village panel with 9 buildings and 4 stages each | In | The restoration meta; drawn from vector shapes, no art files |
| Daily board, streak, daily reward, 3 boosters | In | Uses the shared meta; no extra systems to build |
| Collection (9 buildings, 9 furnishings) and 12 achievements | In | `Meta.unlock`, `bump`, `setMax` |
| Settings: mute and reduced motion | In | 3.3 |
| Bot tests (levels 1 to 3, level 12 skill gap, level acceptance) | In | The ticket's done condition |
| Second region (levels 37 to 72) | Next | Only after real players finish the first 36 |
| Portrait layout | In (#318, 4 Dec 2026), opt-in per build | `?layout=portrait\|auto` and `VITE_HEARTHWICK_LAYOUT`; landscape stays the default until a build sets it (3.2a). Screenshot and bot evidence only |
| Level editor | Cut | A JSON file is enough for one person |
| Lives, energy timers, paid currency | Cut, never | Not the design |
| Timed levels | Cut | Feel profile is untimed |
| Leaderboards and sharing links | Cut | Plain text share only |
| Localisation | Cut | Not in the portfolio yet |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Animation and the hint timer freeze, input is ignored. The sim has no timers, so nothing in the outcome depends on how long the tab was hidden. Resumes on focus or when the ad ends |
| Ad calls | Only through `RunBreaks` (2.4); nothing in the first 5 minutes |
| Saved data (keys, contents) | `SafeStorage` namespace `hearthwick`. Key `meta` (written by `Meta`, versioned `v: 1`: streak, daily, reward, collection, stats, achievements, last 30 results). #314 added no new field: decorations are collection ids `d1` to `d6`, and the save counter and lucky-tile gap are stats `rolls`, `luckyAt` and `kindlingBonus`, all of which an older save simply lacks (read as 0), so the version stays 1; `src/sim/rewards.test.ts` loads a pre-#314 record and a record with garbage in the new fields Key `progress` (`src/progress.ts`, `v: 1`: stars and best score per level, reduced motion). Lesson flags `taught:hw-swap`, `hw-rope`, `hw-bell`, `hw-frost`, `hw-hearth` (the `TeachOverlay` keys); mute is saved by `GameAudio`. A damaged or future-version `progress` gives a fresh one (`src/meta.test.ts`). No personal data |
| Storage blocked | Play continues and nothing is saved; the title shows a one-line note ("Progress can't be saved in this browser", from `game.storage.persistent`). Save robustness is covered by `e2e/saves.spec.ts` (Test T3) |
| Age rating | All ages. No violence, no chat, no user content, no purchases, no external links except the itch links in `EndPanel` |

## 6. Document quality

### 6.1 Glossary and exact names

- **Board:** the 7 x 7 grid of tiles. **Tile kind:** one of Log, Wool, Loaf, Slate, Pine, Berry (4, 5 or 6 in use). **Move:** one valid swap. **Match:** 3 or more equal tiles in a line.
- **Cascade step:** a match caused by tiles falling, counted from 1 for the player's own match. **Multiplier:** 1 + 0.5 x (step - 1).
- **Bonus tile:** Rope (from a 4-line: clears its row or column), Bell (from an L or T of 5: clears 3 x 3), Hearth (from a 5-line: clears one kind). **Frost:** two layers over a tile that stop it moving or matching; each step that clears a tile next to it (or a bonus blast) removes a layer. **Drift:** a blocked cell needing 2 such steps. **Lantern:** an item that falls and leaves at the bottom row.
- **Level:** one board with a goal and a move count. **Building:** a group of 4 levels; completing it lights that building. **Village:** the 9 buildings. **Stars:** 1 for the goal, 2 for 25% moves left or more, 3 for 45% or more.
- **Chain:** the steps of one move, counted from 1 for the player's own match; the chain words and the pitch ladder follow it. **Combo (special-tile combo):** two bonus tiles swapped together (cross, band, 5 x 5 block, colour storm, clean sweep). **Lucky tile:** a tile with a gold star badge that pays 2 moves or 5 Kindling when cleared. **Decoration:** one of six small props (`d1` to `d6`) that a won level can drop, shown on its building. **Save counter:** the `rolls` stat, levels won so far, used with the level to seed the lucky tile and decoration rolls.
- **Kindling:** the soft currency from the daily reward and lucky tiles. **Booster:** Mallet, Shuffle or +3 moves. **Daily:** the seeded board of the local day, 25 moves.
- **Day:** a local calendar day as `YYYY-MM-DD` (the `Meta` rule). **Streak, grace day:** as defined in `packages/core/src/meta.ts`. Units: design units on a 1280 x 720 canvas; times in seconds.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses (0 moves, goal not met) | The board settles, the fail panel appears (how close, a bar, 1.6) with Try again as the primary button. The level restarts from its fixed seed at once; no cost, no wait. After 3 fails in a row on one level, one free +3 moves is offered |
| Restart mid-run | The shared pause menu has Resume and Home only. Home abandons the level; Continue or the level map starts it again from its fixed seed, so nothing is lost but the moves spent. Stars and best score only change on a win |
| Tab hidden or ad playing | Animation and hint timer pause; resumes on return. Nothing in the outcome depends on time |
| Ad fails to load | No message, no reward withheld that was not offered; the player continues. A rewarded ad that fails shows "No ad available" and offers nothing else |
| Storage blocked or save corrupt | `SafeStorage` and `sanitise` in `meta.ts` fall back to a fresh state and never throw; the player starts at level 1 with the village in grey. A save with a valid shape but a future version is ignored the same way |
| Resize or rotate | Canvas rescales and keeps the aspect ratio; a mid-level rotate to portrait shows the rotate notice and pauses, then resumes at the same state |
| Double tap or key mash | A second tap on the selected tile deselects it; extra taps during resolve are dropped after the one buffered selection (1.4). Booster buttons ignore taps while tiles move |
| Soft-lock possible? | No valid swap on the board: the board reshuffles free (0.6 s, "Shuffling") up to 3 times; the level generator and the sim reject any level whose start has no valid move. If reshuffles cannot find one (checked in the sim), the level counts as failed and restarts. Obstacle layouts that wall off a goal are rejected by the level acceptance test (1.5) |
| Clock moved back | The meta rule: the streak does not change and a second reward is not handed out. The daily keeps its seed for the day it was set |
| Daily played twice | The second attempt can raise the daily best but gives no second streak day or reward (`submitDaily` returns `first: false`) |
| Booster used with no Kindling | The button is disabled and shows the price; the level continues |
| A lucky tile is cleared when the level is already won | It pays anyway (moves add to the stars; Kindling is saved); it never decides the win, since the levels are accepted with no lucky tile on the board |
| A decoration rolled when all six are owned | Nothing drops; the roll still advances the save counter |
| Retry of a lost level | Same board, same lucky tile: the counter only advances on a win |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Greedy bot clears levels 1 to 3 | 90% or more over 100 seeds each | `src/levels.test.ts`. Measured 29 Nov: 99%, 100%, 100%; 3 Dec (#314): 99%, 100%, 100% |
| Random bot clears level 1 | 40% or more | Same. Measured: 55% |
| Greedy minus random on level 12 | 20 points or more | Same. Measured: 86% against 28%, 58 points |
| Every level accepted | Greedy clear rate 55% to 95% from level 4 | `src/levels.test.ts`, one test per building. Measured 3 Dec (#314, 100 seeds each, `HW_REPORT=1`): levels 4 to 12 between 75% and 89%, 13 to 24 between 57% and 78%, 25 to 36 between 55% and 70%; the lowest are levels 30, 35 and 27 at 55% to 56%. Every level is winnable: the smart bot clears every one of the 36 levels in at least 56% of 100 seeds |
| Special tiles are made and used | Both the plain and the smart bot make and fire bonus tiles on the sampled levels; the smart bot makes more | `src/sim/specials.test.ts`. Measured (3600 runs per bot, all 36 levels): per attempt the smart bot makes 4 to 11 bonus tiles and fires 4 to 10 on levels 1 to 12, and makes 3 to 8 and fires 3 to 7 on 13 to 36; the plain bot makes 3 to 9 and fires 2 to 6 on levels 1 to 12 |
| Specials make levels easier for a bot that uses them | Smart clears at least 3 points more than plain over nine levels (test); measured over all 36 | Same. Random 15.8%, plain (never swaps a bonus tile) 50.4%, greedy 72.7%, smart 77.2%: smart is 26.8 points above plain and 4.5 above greedy. On 30 of 36 levels smart is at or above greedy; it is worse on levels 7, 10, 14, 22, 33 and 34 (by 2 to 10 points, sample noise at 100 seeds is about 5) |
| Chain pitch stays in its cap | Every chain step lands on a pentatonic note between 330 and 742 Hz, however long; combo sounds at or below 1 kHz | `src/combo.test.ts`. Passes |
| Reduced motion keeps text, drops motion | `chainFx(step, true)` has no shake, flash, pause or slow-mo and the same words | `src/combo.test.ts`. Passes |
| Lucky tiles and decorations are deterministic | The same level and counter give the same lucky kind, the same cell and the same decoration; a lucky tile every 3 to 5 levels; decorations on 8% of wins (5% to 11% allowed) | `src/sim/rewards.test.ts`. Passes; measured 4000-level walk: a lucky tile every 4.2 levels on average, first at level 4 |
| A lucky tile is never needed | Greedy wins at least as often with a lucky tile on the board as without (levels 4, 13, 20, 40 seeds each, within 4) | `src/sim/rewards.test.ts`. Passes |
| An old save loads | A pre-#314 `meta` record and one with garbage in the new fields give counter 0 and keep everything else | `src/sim/rewards.test.ts`. Passes |
| First-session pacing | 8 levels in under 12 minutes for a decent player | `src/sim/pacing.test.ts` (`HW_REPORT=2`). Measured 3 Dec: greedy 8.1 minutes, smart 7.5, plain 10.6 (think time 2.5 s a move is an assumption) |
| A chain of 3 or more happens often enough to see | At least 1 move in 20 over all levels, 1 in 5 early | Same. Measured: 19.1% of moves on levels 1 to 3, 7.3% over all 36 |
| Ramp, not a wall | Difficulty (100 minus the greedy clear rate), medians of 6 levels: no step above 3x and no dip of more than 35% | `rampReport` in `src/levels.test.ts` |
| Bottom-first does not dominate | Bottom-first does not beat greedy by more than 15 points on levels 7, 12 and 20 all at once | Same |
| Time to first match | 15 s or less after load | `?playtest=1` log, 5 cold players |
| Level 1 cleared by cold players | 4 of 5 | Same |
| Session length | 3 of 5 players play 8 levels or more, or 10 minutes or more | Same; then the portal dashboard on release |
| Restoration understood | 3 of 5 say unprompted that clearing levels repairs the village | Ask after the session |
| Second run | 3 of 5 start a second session or replay a level | Playtest log |
| Desk score on [game-quality-framework.md](../game-quality-framework.md) | 28 of 40 or more (the ticket's line) | Scored before submission |
| Frame rate | 60 fps; the same animation result at 60, 144 and 240 Hz | `src/presenter.test.ts` (the sim has no clock, so `rateAudit` has nothing to vary) |

### 6.4 Status, risks and open questions

Status: built, 2026-11-29 (ticket #241); portrait layout 4 Dec (#318, opt-in, screenshot evidence only); village panel reworked 3 Dec (#312); "more addictive" pass 3 Dec (#314). Sim, 36 levels, daily board, scene, meta and tests exist and pass. Dan hand-played the 2 Dec build ("it works, but it is just not very addictive"). The #314 changes are **bot-proven only**: the bots and the unit tests say the combos, the lucky tile, the decorations and the near-miss lines work and are deterministic, and screenshots in Chromium at 1280 x 720 show the chain banner, the combo, the lucky badge, the decorations, the win panel with its next-building silhouette and the loss panel; nobody has played them, nobody has heard the new sounds, and none of it has been on a phone. Whether the game is now more addictive is not known.

| Risk or question | Test that would answer it |
|---|---|
| The #314 changes are bot-proven only: a player may find the chain banner noisy, the lucky badge unnoticed, or the game no stickier | Dan plays 10 minutes of the new build and says whether he wanted one more level; then 5 cold playtests with the `?playtest=1` log (levels per session, retries after a loss, second session) |
| The chain sounds and the combo sounds were chosen from the music's key, not by ear; the ladder may clash with the melody (E3 to B4) or be too loud against the music bus 0.16 | Listen once with the music on; if it clashes, lower `CHAIN_BASE_HZ` or the note volume in `src/sfx-combo.ts` |
| Slow-mo (chain 6, 0.3% of moves) and the flash (chain 4, 2.6%) are rare; most of the time only the word and pitch rise show | Watch a session; if players never see them, lower the thresholds in `chainFx` |
| The 8% decoration rate and the 3 to 5 level lucky rhythm are guesses (a full playthrough shows about 3 decorations) | Playtest log: how many a player finds in a first session; raise the rate if it is zero for most |
| The combo lesson on level 12 makes that level start with a big free clear, which is why its goal is 37; a player who does not swap the pair gets a much harder level | Playtest log: clear rate on level 12 against its neighbours |
| Match-3 restoration is already on CrazyGames and Playgama (hook check, 29 Nov); the hook may not stand out | Play VegaMix Match-3 Village and Runefall for ten minutes each (energy? village visible during a level? length?). Cover test at 315 x 250 against the others. Release on itch.io first, where no direct competitor was found |
| 36 levels is the largest content job in the portfolio for one person | Build 12 levels first (3 buildings), measure the time per accepted level, then decide whether 36 is right |
| Greedy and random bots may not represent humans, so "clears 55 to 95%" could mean a level is too hard for people | 5 cold playtests with the level clear rate logged against the bot rate for levels 1 to 10 |
| The portrait layout (#318) is untested on a real phone: the 53 px cells, the booster row under the board, the notice pill over the top row and the village strip at 1280 tall are judged from screenshots only | Dan plays `?layout=portrait` on a phone for 10 minutes; check mis-taps on the board edge near the screen edge, whether the boosters are reached with one thumb, and whether the village strip (buildings about 70 units wide at 1280 tall) reads |
| Village panel could be too small to read as a building at phone size | Done 3 Dec 2026 for 852 x 393 (screenshots of title, level 2 and the end panel looked at; buildings read as a house, well, inn, church, smithy, windmill, library, market stall and clock tower, names absent in a level). 640 x 360 not rendered |
| Whether the village is looked at during play, or ignored until the level ends | The playtest asks; the log records taps on the village panel. If ignored, the end-of-level animation carries the meta |
| Spending is not in `Meta`, so Kindling uses a `kindlingSpent` stat (`src/meta.ts`, tested). This works, but a first-party spend method would be cleaner | If a later change to `Meta` adds a spend method, switch to it |
| The shell variants (#252) and art directions (#253) were not used, so the map screen and look may be re-done | Swap to the shell variant when a game needs it; the look follows the generator brief, so a new art direction is a brief change |
| Daily reward of 10 to 50 Kindling may be too small or too large against booster prices of 10 to 15 | Check in a 30-day sim that a player with a streak can use about one booster per 2 to 3 days |
| `docs/portfolio-matrix.md` lists this as the match-3 slot (#255); the fit to the portfolio is not re-judged here | Recheck 0.3 when the matrix changes |
| The greedy bot is goal-aware and strong (it clears 9 tiles per move on level 1), so people will clear far less often than the bot, and levels may be too hard | The 5 cold playtests (6.3), with the clear rate per level logged against the bot's |
| The village panel is 540 x 304 with nine 180 x 85 cells; in a level the names are left off so the buildings can be drawn at 100 units wide (#312) | Does a cold player know which building is which without its name? The first cold playtest asks; if not, name only the one in play (already in the header) or enlarge the panel |
| Whether Tidal Merge players are the same audience, which decides how to retire it (#246) | Portal stats at retirement; not a design question |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`. Self-scored by the writing agent before any review; a reviewer re-scores five lines.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook sentence names the verb (swap) and the twist (the grey village turns to colour as you play) |
| 0.2 | 2 | Audience, phone and desktop, landscape by default and portrait on an upright phone (3.2a), 90 s per level, 6 to 12 minute session, iframe and itch stated |
| 0.3 | 2 | Competitors named with links from the 29 Nov hook check, the difference stated, and the verdict (crowded on portals, open on itch); portfolio fit is in `docs/portfolio-matrix.md` |
| 1.1 | 2 | The loop table gives the five steps with times from 0.12 s to 4 s and the reward for each |
| 1.2 | 1 | The reason is written and the bot checks are measured (random 55% on level 1, greedy 99%, a 57 point gap on level 12), but under criteria v2 a bot run caps this line at 1: Dan's one hand-play (3 Dec) was negative ("not very addictive"). Test: 10 minutes of the new build by Dan, then 5 cold playtests |
| 1.3 | 2 | Three named choices, a predicted best strategy, why it is not the only one, and the test that checks it |
| 1.4 | 2 | Grid, animation times, input buffer, cascade speed-up, hint timing, shake and hit-stop are numbers with files |
| 1.5 | 2 | Table of 11 stages with what changes, the acceptance rule, the measured clear rate of every level, and the three goal sizes that changed in #314 and why |
| 1.6 | 1 | Loss to retry is a table of seconds, taps, near-miss share (38% of the greedy bot's losses, 33% of the plain bot's) and what the panel shows, all from bots and the code; no player has lost a level in this build while watched, and a bot's near miss is not a player's. Test: the first playtest log of retries after a loss |
| 2.1 | 2 | Minutes 1, 5 and 15 each name what is available and what unlocked it |
| 2.2 | 1 | First session, total time and replay drivers are quantified, but all are estimates with no data |
| 2.3 | 2 | 11 rewards with trigger and interval, short balanced against a building and the whole village |
| 2.4 | 2 | No purchases, Kindling source (daily reward and lucky tiles) and prices, ad rules and the dark patterns avoided are all stated |
| 2.5 | 1 | What waits (next building, daily, streak, decorations), the day-1 and day-7 hooks, targets, tracking and why the streak is fair are written; the D1 and D7 targets are guesses and no player evidence exists. Test: five players and a second session a day later |
| 3.1 | 2 | 3 s load and 15 s to first match, level 1 as the tutorial with one gesture, one line per new idea |
| 3.2 | 2 | Screen list, ASCII wireframes (landscape and, since #318, portrait), reading priority, 31 and 88 unit rules named, the portrait stage described screen by screen. Re-scored after #318: still 2; screenshot evidence only |
| 3.3 | 1 | Shapes and visual twins are done; colour-blind is now checked by a simulation test (#315) but not by a person; reduced motion is listed but not fully designed |
| 3.4 | 2 | Three device rows with orientation, safe area, and the iframe sizes with cell size in pixels; the phone row now gives the portrait numbers (390 x 844: cell 53 px). No real phone yet |
| 4.1 | 2 | Five brief choices (mode now dark), the saturation-equals-progress idea, the hand-written palette with hex values, the contrast and colour-blind numbers a test holds, why it replaced the generated one, and the feel profile. Re-scored after #315: still 2; the text is specific, but whether the look pleases a player is unknown (screenshot and bot evidence only) |
| 4.2 | 1 | Ten actions with visual and audio feedback (visual side re-specified in #315 with counts and caps), but loudness values are guesses, the music is not chosen and no player has judged the feel |
| 4.3 | 2 | Four 2 to 4 second moments, the share text call and where the covers live |
| 5.1 | 2 | Pixi through core, named core parts, the pure sim split, seeded determinism and why it matters |
| 5.2 | 1 | Bundle size and the frame-rate-independence check are measured; load time on a phone, fps, memory and soak are still "not measured" |
| 5.3 | 2 | 13 items in or cut or next, each with a reason, all buildable by one person |
| 5.4 | 2 | Pause, ads, save keys and contents, storage blocked and age rating each have a stated behaviour |
| 6.1 | 2 | Glossary with units; numbers throughout; the banned words are absent from the prose |
| 6.2 | 2 | 11 failure situations with actual intended behaviour, including soft-lock, clock back and daily twice |
| 6.3 | 1 | 23 pass lines with how each is measured, and the measured value where a test exists, but the stickiness measures (second run, session length, one more level) have no player data, so under v2 this line caps at 1 |
| 6.4 | 2 | Status and date (bot-proven only, said plainly), 17 risks, each with the test that answers it |

**Total:** 50 of 58 (86%). **Result:** pass. Re-scored 2026-12-04 after the portrait layout (#318): 0.2, 3.2, 3.3 and 3.4 stay as they were (the reasons now name the portrait layout; none of it is player evidence, nobody has played portrait on a phone), so the total is unchanged. Re-scored 2026-12-04 after the visual pass (#315): 4.1 stays 2, 3.3 and 4.2 stay 1 with better reasons; the total is unchanged and none of it is player evidence. Re-scored 2026-11-29 after the first build (1.2 from 1 to 2), 2026-12-03 after the village panel rework (#312; 3.2 and 4.1 stay at 2), and 2026-12-03 after the "more addictive" pass (#314): the doc moved to criteria v2, so 1.2 and 6.3 fell from 2 to 1 because bots are not player evidence, and the new stickiness lines 1.6 and 2.5 score 1; the total fell from 93% of 54 to 86% of 58 although the game changed in the direction the criteria want. It is an honest drop, not a regression. **Gaps to close:** the four stickiness lines (1.2, 1.6, 2.5, 6.3) all need `player evidence:` from a real playtest; 2.2 (cold-playtest timings), 3.3 (colour-blind filter test), 4.2 (set the music, the chain sounds and the loudness by ear), 5.2 (measure load time, fps and memory on a phone and in a soak).
