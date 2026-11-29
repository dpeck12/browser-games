# Hearthwick design doc

- **Folder:** `games/hearthwick` (does not exist yet; no game code is written until #249 is Done and this doc passes the checker)
- **Doc type:** intent (written before building, 2026-11-28)
- **Last checked against the code:** not applicable yet (no code). Repo state when written: commit ddf5f13, with the shared meta system (#249) in the working tree and not yet committed. Rechecked 2026-11-29: #249 is committed (87900ca) and `meta.ts` is unchanged, so section 2 stands.
- **Owner:** Dan Peck
- **Related:** ticket #241 (parent #240). Replaces Tidal Merge; retiring it is #246 and waits for a playable Hearthwick build. Status log `docs/games/hearthwick.md` will be created with the first code commit.

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Hearthwick" is a working title and has not been checked on itch.io search. No real player has played this game and no code exists. Every number below is a **target** set before building unless it names a source file. The word "target" is not repeated on each line.

Three inputs are not final yet, and this doc says where each one is assumed:

1. **Shared meta system (#249).** Method names below (`recordPlay`, `daily`, `submitDaily`, `claimReward`, `rewardTotal`, `unlock`, `bump`, `setMax`, `share`, `streak`) are read from `packages/core/src/meta.ts` as it stands uncommitted on 2026-11-28. If #249 renames anything, section 2 is updated before code starts.
2. **`docs/portfolio-matrix.md`** did not exist when this doc was written; it does now (#255) and lists this game as the match-3 restoration slot.
3. **Feel profile, shell variants and art direction (#248, #252, #253) are queued, not built.** 4.1 and 3.2 state the choices this game wants; each is confirmed or changed when its ticket lands.

## 0. Concept

- **Hook (one sentence, verb-led):** Swap tiles to match three or more, and every level you clear mends one piece of a snowed-in mountain village, so the grey map on the right turns to colour and its windows light up as you play.
- **Audience and session:** Casual match-3 players who like home-restoration games, on phone or desktop, in a portal iframe or on itch.io. Landscape only, 1280 x 720 design size (the portfolio canvas, [design-system.md](../design-system.md) section 3c). One level takes about 90 s including animation. A session is 4 to 8 levels (6 to 12 minutes); the daily board adds about 3 minutes. No lives and no energy: a failed level restarts at once, with no wait.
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
| 3. Match | Nothing | Matched tiles pop (0.15 s), particles, a note on a rising ladder (one step per cascade step), score text | 0.15 s | 10 points per tile; goal counter ticks |
| 4. Fall and refill | Nothing | Tiles above fall at 0.09 s per cell, new tiles drop in from the top | 0.2 to 0.5 s | Cascades give a multiplier of 1 + 0.5 x (step - 1) |
| 5. Cascade check | Nothing | If the fall made a new match it repeats from step 3 after a 0.12 s beat | 0 to 2 s | Bonus tiles (see 1.5) on 4-in-a-line, L or T, and 5-in-a-line |

One move costs 1 of the level's 18 to 30 moves. A full loop is 3 to 5 s with cascades. An invalid swap (makes no match) slides over and back (0.18 s each way) and costs no move.

### 1.2 Why one loop is fun on its own

Intent: every swap has a small question ("which of the 6 to 10 valid swaps clears the most, or sets up a bonus tile"), and a cascade is an unplanned reward that appears 1 to 2 times in a typical level. The village, stars, daily and unlocks add no part of this loop. Evidence so far: none, since no code exists. Plan: write `src/sim/board.ts` as pure logic (no Pixi) and settle it with three bot checks before any art is made (targets in 6.3):

- A random-valid-move bot clears level 1 in at least 40% of 100 seeded runs. If it clears nearly always, the level is too easy to show skill.
- A greedy bot (picks the swap clearing the most tiles) clears level 1 to 3 in at least 90% of 100 seeds, which is the ticket's "bot test clears level 1 to 3".
- On level 12, the greedy bot clears at least 20 percentage points more often than the random bot. If not, the game is luck and the design changes.

Bots cannot say it feels good. That is settled by 2 minutes of self-play by the owner, then 5 cold playtests (6.3).

### 1.3 Choices and risk versus reward

- **Which swap to make.** The player picks from all valid swaps. Matching low on the board gives few cascades; matching high gives more chance of cascades but wastes tiles that were about to fall into place.
- **Clear for the goal or build a bonus tile.** Making a 4-in-a-line costs the same single move as a 3-match but leaves a Rope tile that later clears a whole row or column. Spending moves to build it risks running out. Using it too early wastes it.
- **Spend a booster or take the risk.** Boosters (Mallet, Shuffle, +3 moves) cost Kindling earned from the daily reward only (2.4). Using one on a level that could be cleared without it is allowed and wasteful.
- **Best known strategy (a prediction, untested):** work from the bottom rows to keep the board settled, aim each move at the level goal first, and save bonus tiles for the last 3 to 5 moves. It is not the only strategy because top-of-board play produces cascades by chance, and the goal types in 1.5 reward different habits (collecting one kind, thawing frost, dropping lanterns). Test: compare the greedy bot against a bottom-first bot on levels 7, 12 and 20; if one wins on all three by more than 15 points, add a rule that breaks it.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Grid | 7 columns x 7 rows, cell 88 design units (616 x 616) | `src/sim/board.ts`, `src/layout.ts` (to be written) |
| Select and swap | Tap tile, tap neighbour; or drag from a tile more than 30 units toward a neighbour. Tapping a non-neighbour moves the selection | `src/play.ts` (to be written) |
| Input to response | Selection highlight on the same frame as the tap; swap starts the same frame as the second tap | to be measured with `?playtest=1` frame log |
| Swap animation | 0.18 s ease-out; invalid swap returns in 0.18 s | `src/play.ts` |
| Match pop, fall, cascade beat | 0.15 s, 0.09 s per cell, 0.12 s | `src/play.ts` |
| Input buffer | One selection can be made while tiles resolve; the swap runs when the board settles. A second buffered tap is dropped | `src/play.ts` |
| Cascade speed-up | After 1.5 s of one resolve, the animation runs at 2x so a long cascade never blocks input for more than 2.5 s | `src/play.ts` |
| Hint | A valid swap pulses (0.6 s) after 6 s idle, then every 6 s | `src/hint.ts` (to be written) |
| Shake and hit-stop | Rope or Bell fire: `Shake` 0.2 s at 4 units, hit-stop 40 ms. Match and cascade: none | `packages/core/src/juice.ts` (`Shake`, `HitStop`) |
| Haptics | `navigator.vibrate(10)` on a bonus tile fire, only where it exists and sound is not muted | `src/play.ts` |
| Keyboard | Arrow keys move a cursor, Space selects, then arrow plus Space to swap | `src/play.ts` |
| Fixed step | None: the game is turn-based. The sim advances by moves, not by time; animation uses real frame time and never changes the outcome | `src/sim/board.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Levels 1 to 2 | 4 tile kinds, no obstacles, 22 to 24 moves, goal: collect 12 to 14 of one kind | `src/levels.ts` (to be written) |
| Level 3 | Rope bonus tile (4 in a line clears its row or column), taught by a forced 4-match | `src/levels.ts` |
| Level 5 | Bell bonus tile (L or T of 5 clears a 3 x 3) | `src/levels.ts` |
| Level 7 | Frost: a tile under frost cannot move until one neighbouring match or bonus thaws it. Goal type "thaw all frost" | `src/levels.ts` |
| Level 9 | 5th tile kind | `src/levels.ts` |
| Level 11 | Hearth bonus tile (5 in a line clears every tile of the kind it is swapped with) | `src/levels.ts` |
| Level 13 | Drift: a blocked cell, 2 matches next to it to clear | `src/levels.ts` |
| Level 17 | Goal type "bring 3 lanterns down": lantern items fall to the bottom row and leave | `src/levels.ts` |
| Level 25 | 6th tile kind; moves drop to 18 to 22 with 2 goals at once | `src/levels.ts` |
| Levels 33 to 36 | The four clock tower levels: all obstacle types, 2 goals, tuned so that a first-try clear rate is about 45% | `src/levels.ts` |

Levels are data (a goal, a move count, a seed, a mask of blocked cells, frost positions), not code. A level is accepted only if the greedy bot clears it between 55% and 95% of 100 seeds, so a level with no way to win, or no way to lose, cannot ship. The board has no valid move: it reshuffles for free (6.2), so a stall never ends a run. What stops one strategy always working: obstacles change which cells matter (a bottom-first plan fails on frost at the top), and goals change what counts as progress.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Level 1: 4 tile kinds, the village in grey, no menus | The first tap on Play (title shows the village at 0% colour) |
| Minute 5 | Levels 3 to 4: the Rope; the Well and the Bakery restored; the daily challenge and the daily reward appear | Clearing level 4 completes building 1 (4 levels per building) |
| Minute 15 | Levels 9 to 10: 5th tile kind, frost, the Bell; 2 buildings done, third in progress | Reaching level 9 (5th kind) and clearing level 7 (frost) |

The player never waits to play the next level. Nothing is gated by a timer or by spending.

### 2.2 Playtime and replay

- **First session:** 6 to 12 minutes, 4 to 8 levels, one building lit. Not measured.
- **Whole game:** 36 levels x about 90 s x 1.3 attempts is about 70 minutes to finish once. Replaying for 3 stars adds about 40 minutes. Total to see everything: about 2 hours. All three figures are estimates; the test is the `?playtest=1` log from 5 cold players (6.3).
- **Replay drivers:** the daily board (a fixed seeded board, 25 moves, score race against yourself), 3-star replays that unlock one furnishing per building, a streak, and 12 achievements. No procedural endless mode at launch (5.3).
- **What changes on replay:** the same level plays the same each time (fixed seed per level, so a plan can be learned). The daily is a new board every local day.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Pop, particles, note on the ladder | Every match | Every 3 to 5 s |
| Bonus tile made, then fired | 4 or 5 in a line, L or T, then a swap | About once per level |
| Cascade multiplier text | A match caused by a fall | 1 to 2 per level |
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
- **Kindling** is the soft currency. It comes only from the daily reward (`claimReward()`, using the Meta defaults: 10 base, 2 per streak day, cap 50). The balance is `meta.rewardTotal()` minus the stat `kindlingSpent`, because `Meta` does not expose spending; the game bumps `kindlingSpent` when a booster is used. A booster costs: Mallet (clears one tile) 10, Shuffle 10, +3 moves 15. Every level is designed to be clearable with no booster; the first-try clear rate target is 70% or more for levels 1 to 12 and 45 to 60% after.
- **Stuck help:** after 3 failed attempts in a row on one level, one free +3 moves is offered once for that level. It costs nothing, never expires and is not shown as a timer.
- **Ads, if the portal runs them:** through `RunBreaks`, never by a direct portal call (see the ticket "Route the remaining direct ad calls through RunBreaks"). No ad in the first 5 minutes. After that, at most one break after every third cleared level, and never within 2 minutes of the previous one. One optional rewarded ad on the fail screen gives +3 moves. If an ad fails to load, nothing is shown and the player goes straight on.
- **Dark patterns avoided:** no countdown timers, no fake scarcity, no expiry on anything earned, no penalty for missing a day beyond the streak count (the shared meta rule), and a missed day is covered by a grace day when one is held.
- **Achievements (12, `src/meta.ts` to be written):** `matches` 500 and 5000; `levels` 10, 25 and 36; `bestCascade` 4 and 7; `dailies` 7 and 30; `ropes` 25; `hearths` 5; `stars3` 12.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 3 s or less on a mid phone, 5 s budget. First reward (the first match): 15 s or less after load, since level 1 opens with the board ready and no menu.
- **What teaches the game (no wall of text):** level 1 is the tutorial. The board has a pre-placed valid swap that the hint pulses at once (not after 6 s) and the `TeachOverlay` hand from `packages/core/src/teach.ts` shows one swap gesture. Level 3 forces a 4-in-a-line and highlights the Rope that appears. Level 5 does the same for the Bell, level 11 for the Hearth, level 7 for frost. Each is one gesture and one line of 31-unit text, shown once and saved.

### 3.2 Screens and hierarchy

Screen list: title (village at its current colour, Play or Continue, the streak line, the daily and reward buttons, mute), map (a village overview with the next building highlighted, opened from the village panel), play, pause (Resume, Restart level, Home), level end (win and fail), daily end, settings (reduced motion, mute). The title and the map are one screen if the hub shell from #252 is not ready.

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

What the player must read, in priority order: (1) the board, (2) the goal and its count, (3) moves left, (4) boosters, (5) the village, which can be ignored mid-level without losing anything, (6) score and stars. Text never goes below 31 design units and tap targets are 88 units or more, per [design-system.md](../design-system.md); boosters and pause are 88 x 88.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Each of the 6 tile kinds has a different silhouette (log: rectangle, wool: cloud, loaf: oval, slate: diamond, pine: triangle, berry: circle with a stalk). Frost is a pattern (cross-hatch), not a colour. Colour is never the only signal | Not yet checked with a simulator. Test: render each palette through a deuteranopia and a protanopia filter |
| Text size | Nothing the player must read below 31 design units | No user text scale |
| Controls | Tap-tap and drag both work; keyboard cursor works; no timed input, no hold | No remapping |
| Audio cues | Every sound has a visual twin (pop is a burst, a cascade is a counter, a booster is a flash). The game is fully playable muted | No captions needed (no speech) |
| Motion | Shake is 4 units for 0.2 s and only on bonus tiles; a settings toggle turns shake, hit-stop and the village animation to instant | The reduced-motion setting has not been designed beyond that list; it is not read from the system setting at launch |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Touch: tap-tap or drag | Landscape only; a portrait phone shows the rotate notice, as other games do. Uses `safe-area.ts` for notches. At 852 x 393 the scale is about 0.47, so an 88-unit cell is 41 px and the 31-unit text is 14 px |
| Desktop | Mouse (same as touch) and keyboard (1.4) | Canvas letterboxed to 16:9 |
| Portal iframe | As desktop | Sizes to test: 960 x 540, 800 x 450 and 640 x 360. At 640 x 360 a cell is 44 px, which is the smallest this layout allows |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief ([design-system.md](../design-system.md) five choices, proposed, confirmed by #253): **setting** snowed-in alpine village; **mood** cosy (mood-assigned display font Baloo 2); **mode** light (snow-day); **energy** low; **shape language** soft rounded cut-paper shapes with a thin outline.

The idea that ties look to mechanic: the village starts as a desaturated blue-grey, and the colour saturation of the village panel equals levels cleared divided by 36, so progress is visible without reading a number. When a building is lit, the windows glow amber over 1.5 s. Palette proposal: snow background `#e8eef2`, slate text `#2b3440`, chimney-red accent `#c8553d`, lamp amber `#f4b860`. These are proposals; the final set comes from the design-system generator and must pass `scripts/design/check-portfolio.mjs`, including "no two of the games look alike" against Merge Dock (harbour, landscape, merge) and the retiring games.

Feel profile (for #248): calm, untimed (a move limit, no clock), session-based, cosy; music slow (about 70 bpm), soft plucked and felted piano; sound character wooden and woolly. Fits the "calm untimed" target the ticket asks for.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Select a tile | Tile lifts 6 units, soft glow | Light tap |
| Swap | Slide 0.18 s | Wooden click |
| Invalid swap | Slide and return, small wobble | Low double tap |
| Match | Pop 0.15 s, 6 to 10 paper-scrap particles, score text | A note, one step up the ladder per cascade step (cap 8 steps) |
| Bonus tile made | Tile pulses, ring flash | Chime |
| Rope, Bell or Hearth fires | Line or blast flash, shake 0.2 s at 4 units, hit-stop 40 ms | Whoosh and low thump |
| Frost thawed | Ice cracks and falls | Crackle |
| Level cleared | The village piece rebuilds over 1.2 s, stars fill | Rising 3-note phrase |
| Building lit | Windows glow 1.5 s, chimney smoke | Warm chord |
| Fail | Board dims 20%, no shake | A single soft low note |

Audio sources and licences: sound effects are generated in code through `packages/core/src/audio.ts` (`SOUNDS`, `varyPitch`), so there is no sample licence to track. Music uses the shared music system (`music.ts`, `music-presets.ts`) with a cosy preset; if a recorded track is chosen by ear it needs a line in the asset licence manifest (see the "asset pipeline and licence manifest" ticket) and a person picks it, so it goes on the board as `needs-human`. Loudness: effects at 70% of the music-off level, music at 40%. Silent on purpose: the title screen has music only, and a fail has no jingle.

### 4.3 Shareable moments

- A building lighting up (about 2 s, grey to colour, windows glowing) is the cover and GIF moment.
- The final clock tower tolling and the whole village lit at once (about 4 s) is the trailer ending.
- A 5-step cascade with the rising note ladder (about 3 s).
- The daily result text from `meta.share({ title: "Hearthwick Daily", score, extra: ["Best cascade x5"] })`: plain text, no tracking link.
- Cover and preview video are made in `release/itch-covers/` and `release/itch-gif-covers/` on the rules in the project notes.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

- **Renderer:** Pixi through `packages/core` (`game.ts`, `scene.ts`, `loop.ts`, `hud.ts`, `theme.ts`). No physics engine: movement is tweened (`juice.ts` `Tween`, `ease`). Tile graphics are drawn once into cached textures from vector shapes, so there are no image assets to load.
- **Core parts used:** `Rng` and `hashSeed` (`rng.ts`), `SafeStorage` (`storage.ts`), `Meta` (`meta.ts`, #249), `TeachOverlay` (`teach.ts`), `EndPanel` (`end-panel.ts`), `Analytics` (`analytics.ts`), `simulate` (`sim-harness.ts`), audio and music modules, `Shake` and `HitStop` (`juice.ts`).
- **Separation:** `src/sim/board.ts` is pure logic with no Pixi and no DOM. It takes a level and a seed and applies a swap, returning a list of events (swap, match, spawn, fall, thaw, goal progress). `src/play.ts` plays the events as animation. This keeps the sim testable by bot and lets animation speed change nothing.
- **Determinism:** a level uses a fixed seed (stored in the level data) and refills draw from one `Rng` in a fixed order (column left to right, bottom to top). The daily uses `dailySeed("hearthwick", day)` from `meta.daily().seed`. Same seed and same swaps give the same board, which is what lets bots and replays compare runs and what makes the daily fair.
- **Sim adapter:** `SimAdapter<S>` from `sim-harness.ts` with `tick` as one bot move. `progress` is goal progress, so a bot that cannot progress is flagged as a stall.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | Not built yet | The display test and a throttled-network run (to be recorded here) |
| Frame rate | 60 fps on a mid phone; a rate audit at 60, 144 and 240 Hz must give the same sim result | Not built yet | `rateAudit` in `sim-harness.ts`; the soak spec (Test T8) for frame-time drift |
| Bundle size | 1.5 MB total, no image assets (an assumption; portal limits are checked in `docs/portal-status.md` before upload) | Not built yet | The build output |
| Memory | Heap stays within 10% over a 10-minute soak | Not built yet | Soak spec (Test T8) |
| Entities | At most 49 tiles, 36 village pieces and 120 live particles | Not built yet | Count in the soak spec |

All "Measured" cells are empty because nothing exists to measure. They are filled in when the first playable build lands.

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
| Portrait layout | Next | #252 says to test orientation per game; one orientation at launch |
| Level editor | Cut | A JSON file is enough for one person |
| Lives, energy timers, paid currency | Cut, never | Not the design |
| Timed levels | Cut | Feel profile is untimed |
| Leaderboards and sharing links | Cut | Plain text share only |
| Localisation | Cut | Not in the portfolio yet |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Animation and the hint timer freeze, music pauses, input is ignored. The sim has no timers, so nothing in the outcome depends on how long the tab was hidden. Resumes on focus or when the ad ends |
| Ad calls | Only through `RunBreaks` (2.4); nothing in the first 5 minutes |
| Saved data (keys, contents) | `SafeStorage` namespace `hearthwick`. Key `meta` (written by `Meta`, versioned `v: 1`: streak, daily, reward, collection, stats, achievements, last 30 results). Key `progress` (versioned: per level stars and best score, tutorial flags, reduced motion and mute). No personal data |
| Storage blocked | Play continues and nothing is saved; the title shows a one-line note ("Progress can't be saved in this browser"). Save robustness is covered by Test T3 |
| Age rating | All ages. No violence, no chat, no user content, no purchases, no external links except the itch links in `EndPanel` |

## 6. Document quality

### 6.1 Glossary and exact names

- **Board:** the 7 x 7 grid of tiles. **Tile kind:** one of Log, Wool, Loaf, Slate, Pine, Berry (4, 5 or 6 in use). **Move:** one valid swap. **Match:** 3 or more equal tiles in a line.
- **Cascade step:** a match caused by tiles falling, counted from 1 for the player's own match. **Multiplier:** 1 + 0.5 x (step - 1).
- **Bonus tile:** Rope (from a 4-line: clears its row or column), Bell (from an L or T of 5: clears 3 x 3), Hearth (from a 5-line: clears one kind). **Frost:** an overlay that stops a tile moving. **Drift:** a blocked cell needing 2 neighbouring matches. **Lantern:** an item that falls and leaves at the bottom row.
- **Level:** one board with a goal and a move count. **Building:** a group of 4 levels; completing it lights that building. **Village:** the 9 buildings. **Stars:** 1 for the goal, 2 for 25% moves left or more, 3 for 45% or more.
- **Kindling:** the soft currency from the daily reward. **Booster:** Mallet, Shuffle or +3 moves. **Daily:** the seeded board of the local day, 25 moves.
- **Day:** a local calendar day as `YYYY-MM-DD` (the `Meta` rule). **Streak, grace day:** as defined in `packages/core/src/meta.ts`. Units: design units on a 1280 x 720 canvas; times in seconds.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses (0 moves, goal not met) | The board settles, the fail panel appears with Try again as the primary button. The level restarts from its fixed seed at once; no cost, no wait. After 3 fails in a row on one level, one free +3 moves is offered |
| Restart mid-run | Pause then Restart level: the level restarts from its seed; the move already spent is not refunded and nothing else is lost. Stars and best score only change on a win |
| Tab hidden or ad playing | Animation, hint timer and music pause; resumes on return. Nothing in the outcome depends on time |
| Ad fails to load | No message, no reward withheld that was not offered; the player continues. A rewarded ad that fails shows "No ad available" and offers nothing else |
| Storage blocked or save corrupt | `SafeStorage` and `sanitise` in `meta.ts` fall back to a fresh state and never throw; the player starts at level 1 with the village in grey. A save with a valid shape but a future version is ignored the same way |
| Resize or rotate | Canvas rescales and keeps the aspect ratio; a mid-level rotate to portrait shows the rotate notice and pauses, then resumes at the same state |
| Double tap or key mash | A second tap on the selected tile deselects it; extra taps during resolve are dropped after the one buffered selection (1.4). Booster buttons ignore taps while tiles move |
| Soft-lock possible? | No valid swap on the board: the board reshuffles free (0.6 s, "Shuffling") up to 3 times; the level generator and the sim reject any level whose start has no valid move. If reshuffles cannot find one (checked in the sim), the level counts as failed and restarts. Obstacle layouts that wall off a goal are rejected by the level acceptance test (1.5) |
| Clock moved back | The meta rule: the streak does not change and a second reward is not handed out. The daily keeps its seed for the day it was set |
| Daily played twice | The second attempt can raise the daily best but gives no second streak day or reward (`submitDaily` returns `first: false`) |
| Booster used with no Kindling | The button is disabled and shows the price; the level continues |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Greedy bot clears levels 1 to 3 | 90% or more over 100 seeds each | `simulate` in `sim-harness.ts` |
| Random bot clears level 1 | 40% or more | Same |
| Greedy minus random on level 12 | 20 points or more | Same |
| Every level accepted | Greedy clear rate 55% to 95% | Level check test in `src/levels.test.ts` |
| Time to first match | 15 s or less after load | `?playtest=1` log, 5 cold players |
| Level 1 cleared by cold players | 4 of 5 | Same |
| Session length | 3 of 5 players play 8 levels or more, or 10 minutes or more | Same; then the portal dashboard on release |
| Restoration understood | 3 of 5 say unprompted that clearing levels repairs the village | Ask after the session |
| Second run | 3 of 5 start a second session or replay a level | Playtest log |
| Desk score on [game-quality-framework.md](../game-quality-framework.md) | 28 of 40 or more (the ticket's line) | Scored before submission |
| Frame rate | 60 fps; the same sim outcome at 60, 144 and 240 Hz | `rateAudit` |

### 6.4 Status, risks and open questions

Status: intent, 2026-11-28. No code. #249 is open, so section 2 may change when it lands.

| Risk or question | Test that would answer it |
|---|---|
| Match-3 restoration is already on CrazyGames and Playgama (hook check, 29 Nov); the hook may not stand out | Play VegaMix Match-3 Village and Runefall for ten minutes each (energy? village visible during a level? length?). Cover test at 315 x 250 against the others. Release on itch.io first, where no direct competitor was found |
| 36 levels is the largest content job in the portfolio for one person | Build 12 levels first (3 buildings), measure the time per accepted level, then decide whether 36 is right |
| Greedy and random bots may not represent humans, so "clears 55 to 95%" could mean a level is too hard for people | 5 cold playtests with the level clear rate logged against the bot rate for levels 1 to 10 |
| Village panel at 540 x 460 units could be too small to read as a building at phone size | Render the panel at 852 x 393 and at 640 x 360 and check each building is recognisable without its label |
| Whether the village is looked at during play, or ignored until the level ends | The playtest asks; the log records taps on the village panel. If ignored, the end-of-level animation carries the meta |
| Spending is not in `Meta`, so Kindling uses a `kindlingSpent` stat. This works, but a first-party spend method would be cleaner | Raise on #249 before code. If it adds a spend method, switch to it |
| The hub shell (#252) and art direction (#253) are not built, so the map screen and look may be re-done | Ship the map as part of the title screen first; swap to the shell variant when #252 is Done |
| Daily reward of 10 to 50 Kindling may be too small or too large against booster prices of 10 to 15 | Check in a 30-day sim that a player with a streak can use about one booster per 2 to 3 days |
| `docs/portfolio-matrix.md` is missing, so portfolio fit is judged from the text of #240 | Recheck 0.3 when #255 lands |
| Whether Tidal Merge players are the same audience, which decides how to retire it (#246) | Portal stats at retirement; not a design question |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`. Self-scored by the writing agent before any review; a reviewer re-scores five lines.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook sentence names the verb (swap) and the twist (the grey village turns to colour as you play) |
| 0.2 | 2 | Audience, phone and desktop, landscape, 90 s per level, 6 to 12 minute session, iframe and itch stated |
| 0.3 | 2 | Competitors named with links from the 29 Nov hook check, the difference stated, and the verdict (crowded on portals, open on itch); portfolio fit is in `docs/portfolio-matrix.md` |
| 1.1 | 2 | The loop table gives the five steps with times from 0.12 s to 4 s and the reward for each |
| 1.2 | 1 | The reason and three bot checks are written, but no evidence exists because there is no code |
| 1.3 | 2 | Three named choices, a predicted best strategy, why it is not the only one, and the test that checks it |
| 1.4 | 2 | Grid, animation times, input buffer, cascade speed-up, hint timing, shake and hit-stop are numbers with files |
| 1.5 | 2 | Table of 10 stages with what changes, and the level acceptance rule (55 to 95% greedy clear) |
| 2.1 | 2 | Minutes 1, 5 and 15 each name what is available and what unlocked it |
| 2.2 | 1 | First session, total time and replay drivers are quantified, but all are estimates with no data |
| 2.3 | 2 | 11 rewards with trigger and interval, short balanced against a building and the whole village |
| 2.4 | 2 | No purchases, Kindling source and prices, ad rules and the dark patterns avoided are all stated |
| 3.1 | 2 | 3 s load and 15 s to first match, level 1 as the tutorial with one gesture, one line per new idea |
| 3.2 | 2 | Screen list, two ASCII wireframes, reading priority, 31 and 88 unit rules named |
| 3.3 | 1 | Shapes and visual twins are done; reduced motion is listed but not fully designed and colour-blind is not tested |
| 3.4 | 2 | Three device rows with orientation, safe area, and the iframe sizes with cell size in pixels |
| 4.1 | 2 | Five brief choices, the saturation-equals-progress idea, palette proposal and feel profile |
| 4.2 | 1 | Ten actions with visual and audio feedback, but loudness values are guesses and the music is not chosen |
| 4.3 | 2 | Four 2 to 4 second moments, the share text call and where the covers live |
| 5.1 | 2 | Pixi through core, named core parts, the pure sim split, seeded determinism and why it matters |
| 5.2 | 1 | Targets are given, but every "Measured" cell is empty because nothing is built |
| 5.3 | 2 | 13 items in or cut or next, each with a reason, all buildable by one person |
| 5.4 | 2 | Pause, ads, save keys and contents, storage blocked and age rating each have a stated behaviour |
| 6.1 | 2 | Glossary with units; numbers throughout; the banned words are absent from the prose |
| 6.2 | 2 | 11 failure situations with actual intended behaviour, including soft-lock, clock back and daily twice |
| 6.3 | 2 | 11 pass lines with how each is measured |
| 6.4 | 2 | Status and date, 10 risks, each with the test that answers it |

**Total:** 49 of 54 (91%). **Result:** pass. **Gaps to close:** 1.2 (the bot results once `src/sim/board.ts` exists), 2.2 (cold-playtest timings), 3.3 (colour-blind filter test and the reduced-motion design), 4.2 (pick the music preset and set loudness by ear), 5.2 (measure every budget on the first build).
