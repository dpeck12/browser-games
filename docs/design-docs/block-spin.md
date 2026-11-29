# Block Spin design doc

- **Folder:** `games/block-spin`
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-29, meta layer added for #251 (daily board, streak with grace days, shape book, achievements and share text on the shared `Meta`, `src/meta.ts`). The rest of the doc was last checked on 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/block-spin.md](../games/block-spin.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Block Spin" is a working title: it has not been searched on itch.io or the portals, and the status log expects it to clash with other names. No real player has played the game. The only evidence is the unit tests and two bots. Differences between the status log and the code are in 6.4.

## 0. Concept

- **Hook (one sentence, verb-led):** Drop block pieces on an 8 by 8 board where only full rows clear, and after every third piece the whole board turns a quarter turn, so a column you build becomes a row.
- **Audience and session:** Block-puzzle players (the Block Blast style, named in [game-types-universe.md](../game-types-universe.md) as the top mobile download in April 2026) on phone or desktop in landscape (`orientation: "landscape"`, `fit: "expand"` in `src/main.ts`). A run has no timer and ends when no piece fits: a random-placement bot lasts a median of 8 to 40 pieces (test band, `src/sim/board.test.ts`), a careful one-move bot longer. How long a person plays is not known yet. Planned for itch.io first, other portals later (comment in `src/main.ts`).
- **Nearest live games and the difference:** Block Blast, 1010! and Tetris-style line clearers (names from [game-types-universe.md](../game-types-universe.md), Part 4; not re-checked live). In those, rows and columns both clear. Here only rows clear and the board rotates, so the turn changes which lines can fill. No hook check has been done for this game ([research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) does not cover it). Test that would settle it: the second-set hook check procedure, plus a cold playtest question "is the turn clever or confusing?".

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Pick | Presses one of the three tray pieces (right column) | Piece fades to 25% in the tray and a copy floats 130 design px above the pointer | Not timed; thinking time | Sees the piece at full board scale |
| Aim | Drags over the board | A white 30% ghost shows where it will land (only if it fits); the small "After the turn" board in the left column redraws with the piece placed, rows that would clear glow | Instant | Sees the landing and the post-turn board |
| Drop | Releases over the board | Thunk sound, piece appears; if a row filled it flashes for 0.3 s then clears with 6 particles per cell and a rising chime | Input is locked 0.1 s (plain drop) or 0.44 s (row clear) | 1 point per cell; row clears add points |
| Turn | (every third piece) the board turns | Whole board rotates a quarter turn clockwise over 0.48 s with a whoosh; music dips; rows made full by the turn flash and clear with "Turn clear!" | 0.82 s locked with no clear after the turn, up to 1.61 s with clears before and after | Bonus points for clears |
| Refill | Uses the last piece | Three new pieces are drawn; at least one fits | Instant | New options |

The lock times are summed from the step delays in `queueSteps` in `src/play.ts`.

### 1.2 Why one loop is fun on its own

The claim is that placing three pieces and then watching the board turn is a small planning puzzle with no meta around it: the player must decide which cells will line up after the turn. Evidence is machine-only. `board.test.ts` shows a one-move-ahead bot lasts at least 2x as long and scores at least 2x as much as a random bot, and its runs include more than 3 turns. That shows thinking pays; it does not show that thinking about the turn pays. The careful bot (`carefulBot` in `board.test.ts`) ignores the turn entirely, so no test shows the rotation matters to good play. Not known yet whether a person finds it clever or confusing. Test: 5 cold players for 10 minutes, ask afterwards what the turn does, and compare scores of players who say they plan for the turn with those who do not.

### 1.3 Choices and risk versus reward

- **Where to put each piece.** Three pieces per tray, any order, any legal cell. Placing near filled cells keeps the board compact; leaving a column open to fill by vertical pieces sets up a row after the turn.
- **Risk versus reward.** Only full rows clear, a row is 8 cells wide, and the longest piece is 5 cells, so a row takes at least two pieces. Stacking a column on purpose scores nothing until the turn arrives, while an untidy board leaves fewer places for the next tray. The run ends when no unused piece fits (`over` in `place`). Rewards: combos (a clearing placement after a clearing placement multiplies the row points).
- **Score:** 1 point per cell placed; for cleared rows `rows x 10 x rows x combo` (`rowPoints` in `src/sim/board.ts`), where combo counts consecutive clearing placements. One row at combo 1 is 10, two rows 40, three 90, four 160. A turn that makes rows full adds its own row points, with the combo raised by one if the same placement also cleared rows.
- **Best strategy:** not known. The status log says a turn-aware human should beat the bot and calls that the hook to check by hand. No dominant strategy has been found or ruled out. Pieces cannot be rotated or held, which limits planning.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Board | 8 x 8 cells of 80 design px (640 px), top at y 40, centred | `SIZE`, `CELL`, `BOARD_Y` in `src/sim/board.ts` and `src/play.ts` |
| Tray | 3 slots of 250 x 150 px at x 995 and y 120, 284 and 448 on a 1280 px view; piece cells drawn at 32 px | `slotRect`, `TRAY_CELL` in `src/play.ts` |
| Drag lift | Piece floats 130 px above the pointer, drawn at 92% opacity | `LIFT` in `src/play.ts` |
| Landing cell | Piece centre rounded to the nearest cell; it lands only if every cell fits | `anchorFor`, `fits` |
| Invalid drop | Nothing happens: no sound, no message, the piece stays in the tray | `update` in `src/play.ts` |
| Placement lock | 0.1 s plain; 0.44 s with a row clear; 0.82 s with a turn; up to 1.61 s with clears and a turn | `queueSteps` in `src/play.ts` |
| Turn animation | 12 steps of 0.04 s (0.48 s) eased in and out | `queueSteps` |
| Shake | Max offset 14 px, decay 2.2 per second; clear adds `0.15 + 0.12 x rows`; turn adds 0.35 | `new Shake(14, 0, 2.2)` |
| Particles | Pool of 400; 6 per cleared cell | `Particles(400)` |
| Input to response | Pointer read once per frame; the floating piece follows the pointer in the same frame (about 16.7 ms at 60 Hz). Not measured end to end | `draw` in `src/play.ts` |
| Result screen tap guard | Buttons ignored for 0.6 s | `update` |
| Undo, hold, rotate piece, pause, timer | none | not applicable |

### 1.5 Challenge and variety

There is no authored difficulty curve. The only variation is the random tray.

| Stage | What changes | Where defined |
|---|---|---|
| Whole run | The 23 shapes are drawn by weight from the first tray to the last; nothing speeds up or gets harder except the board filling | `SHAPES`, `drawShape` in `src/sim/board.ts` |
| Shape mix | Total weight 28: dot 1; h2, v2, h3, v3, sq2 and the two T shapes 2 each; h4, v4, h5, v5, sq3, the four 3-cell L shapes, the four 4-cell L shapes, S and Z 1 each | `SHAPES` |
| Tray fairness | A tray is redrawn up to 40 times until at least one piece fits; if that fails, one fitting shape replaces slot 0 | `drawTray` |
| Balance | Random bot median 8 to 40 pieces; careful bot at least 2x the random bot on pieces and score, median under 400 pieces | `board.test.ts` (30 seeds each) |

What stops one strategy working for ever: nothing designed. The pieces are random and the board turns, but the careful bot (not turn-aware) already lasts far longer than random play, and a stronger player may be able to play without a game over for a very long time. The test only bounds the one-move bot at under 400 pieces. There is no difficulty-curve test for this game ([difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md) covers other games). Status log figures (earlier measurements, not re-run here): random placement lasts a median 14 pieces (score 61, 4 turns), the one-move bot 44 pieces (score 358, 14 turns).

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

No rule unlocks: the first piece and the 500th piece use the same rules. The meta layer (#251, `src/meta.ts` on the shared `Meta` in `packages/core/src/meta.ts`) adds goals around the run and changes nothing in the first minute: a first-time player taps Play and is placing pieces at once, with the same title as before. After the first run (`isReturning`), the title shows a Daily board button beside Play and one extra line ("3-day streak · Daily board open").

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | The full game: 23 shapes, rows-only clears, the turn, a best-score line | Nothing |
| Minute 5 | The same; a first-time player has probably seen the first turn within the first 3 placements (a turn happens after every third piece). Shapes begin to enter the shape book as they take part in a cleared row | Nothing |
| Minute 15 | The same; whether a person is still alive at minute 15 is not known yet. After the first run ends: the Daily board button, the streak line and the meta lines on the result (daily best, shapes added to the book, one achievement) | Finishing a run |
| Day 2 to 7 | The streak grows by finishing a run on consecutive days; "Ten runs", "Score 500", "Twelve shapes in the book" and similar achievements arrive | The date; play |
| Day 7 | One grace day is earned at every 7th streak day, at most 2 held: a single missed day keeps the streak and the result says "(grace day used)" | A 7-day streak |

### 2.2 Playtime and replay

- **First session:** not known yet. A run lasts from about 8 pieces (random play) to well over 40 (careful play).
- **Runs per session, hours to see everything:** not known yet. There is nothing to "see": all shapes appear in the first runs.
- **Replay drivers:** a best score saved on the device and a "New best!" line; a daily board (the piece stream is seeded by the date through `Meta.daily().seed`, so every player starts with the same tray and draws the same stream; it only diverges when a tray would have no placeable piece and `drawTray` redraws), a streak with grace days, a shape book (23 entries: a shape enters when it is part of a cleared row), ten achievements (10 runs, 500 pieces, score 500 and 2000, 10 turns in one run, 10 clears made by the turn, 12 and all 23 shapes, 7 and 30 dailies) and a spoiler-free share text. No unlocks and no modes. Counters cannot be farmed: a daily counts once per date for "dailies"; the shape book and the counters reward play, not retries of the same run. A daily can be played again for a better score (best per date is kept).

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Place sound, score rises by the piece's cells | Each drop | Per piece |
| Row flash, particles, chime pitched up for each extra row, shake | A row filled by a drop | Not timed; depends on play |
| Turn whoosh, rotation, shake 0.35 | Third piece of the tray | Every third piece |
| "Turn clear!" notice for 1.5 s | The turn makes a row full | Not timed |
| "New best!" and win sound | Game over with a score above the best | Per run |
| Daily best, streak line, shape-book line, achievement line | Game over | Per run; at most two meta lines are shown on the result (daily best or shapes, then streak or achievement) |

Short-term hits are each drop and each clear; the long-term goal is the best score, shown on the HUD and the title.

### 2.4 Monetisation

- **Ads:** `RunBreaks` (`packages/portal/src/run-breaks.ts`): a finished run counts (`runEnded` in `gameOver`); on "Play again" (`playAgain` in `src/play.ts`) a commercial break is requested only when runs is 2, 4, 6 and so on and 90 s have passed since the last break. Never before the first run is over. No ad during play, none on Menu.
- **After an ad:** if the break ran, the game returns to the title so the player taps Play for a fresh start; if not, the next run starts at once. This satisfies portals that need a tap after an ad.
- **Failed ad:** `beforeNextRun` returns false on error and the run starts.
- **itch.io:** no ads (status log).
- No rewarded ads and no purchases.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: load time has not been measured for this game (it is not in [display-test-perf.md](../display-test-perf.md)); size-based estimate about 1.5 s on slow 4G by the formula in [performance.md](../performance.md) (231.9 KB gzip), not a measurement. Then one tap on Play, then the first drag. A layout test on four phone and tablet landscape sizes passed ([display-test-findings.md](../display-test-findings.md), 2026-11-26).
- First reward: the place sound and the score changing on the first drop; the first row clear needs at least two pieces on the same row, so it is not before the second or third drop. The first turn comes with the third drop.
- What teaches the game (no wall of text): the title has a four-line rules paragraph; a ghost hand (`TeachOverlay` key `first-place`) drags the first tray piece to a cell near the board centre, shown only on a fresh save (no best score and no `seenHint`) and hidden while dragging, with a Skip button; a notice under the board "Only full rows clear. The board turns after every 3 pieces." stays until 3 pieces have been placed once on the device (`seenHint`); the "Board turns after N more pieces" counter with dots is always on screen; the "After the turn" mini board previews the rotation.

### 3.2 Screens and hierarchy

Screens: title (rules, Best, Play), play, anim (play screen with input locked), game over. No pause screen and no settings screen.

```
Play screen (1280 x 720 design px; board centred, columns widen on wider screens)
+----------------------------------------------------------------------------------+
|                                                                         [mute 88] |
|   1240          +------------------------------------+     +------------------+  |
|  (score 84 px)  | . . . . . . . .                    |     |  tray slot 0     |  |
|   score         | . . . . . . . .                    |     |  250 x 150       |  |
|   Best 3100     | . . . . . . . .                    |     +------------------+  |
|                 | . . . . . . . .   8 x 8 cells      |     |  tray slot 1     |  |
|   Board turns   | . . . . . . . .   of 80 px         |     |                  |  |
|   after         | . . . . . . . .                    |     +------------------+  |
|   2 more pieces | . . . . . . . .                    |     |  tray slot 2     |  |
|   ●●○           | . . . . . . . .                    |     |  (used = dim)    |  |
|                 +------------------------------------+     +------------------+  |
|   After the turn  "Only full rows clear..." (notice, y 702, until 3 pieces placed) |
|   [mini 8x8,                                                                      |
|    14 px cells]                                                                   |
|   [ Menu 230 ]                                                                    |
+----------------------------------------------------------------------------------+
Dragged piece floats 130 px above the pointer; a white ghost shows the landing cells.
Rows that would be full after the turn glow on the mini board.
```

```
End-of-run screen (overlay over the dimmed board)
+----------------------------------------------------------------------------------+
|                                                                         [mute]    |
|                              NO ROOM LEFT           <- title, y 130               |
|                                                                                   |
|                      Score 412   .   Best 650                                     |
|                      57 pieces . 18 turns                                         |
|                      New best!                       <- body, y 330 (last line    |
|                                                         only on a new best)       |
|                                                                                   |
|                 [ Play again 300 ]       [ Menu 300 ]          (y 520)            |
+----------------------------------------------------------------------------------+
```

The title screen shows the title (y 130), the four rules lines with "Best N" if there is one (y 330) and a 340 px Play button at y 540.

What the player must read, in priority order: (1) the board and the dragged piece's ghost, (2) the tray pieces, (3) "Board turns after N more pieces", (4) the "After the turn" mini board (14 px cells, display only, not checked on a phone), (5) score and best, (6) notices. Text sizes (`src/play.ts`): score 84 px, other HUD text `S.caption` (31 px), notices `S.body` (32 px). Tap targets: tray slots 250 x 150, board cells 80 x 80 (drop targets, not buttons), Menu 230 x 88, game over buttons 300 x 88, mute 88 x 88.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Piece identity is carried by shape, not only colour; seven fill colours were checked for pairwise OKLab distance of at least 0.1 (comment in `src/play.ts`); the turn counter is dots and words | No colour-blind option or simulation; a filled cell has no pattern, so two shapes with similar colours on the board look alike |
| Text size | Score 84 px, other text 31 px or more | No text scale setting. The mini board has 14 px cells |
| Controls | Pointer drag only (mouse or touch); `M` mutes | No keyboard play, no tap-to-select then tap-to-place alternative, no remapping; a drag needs continuous contact |
| Audio cues | Place, clear, turn and game-over sounds each have a visual twin | No cue at all for an invalid drop. Mute button and `M` only |
| Motion | Shake max 14 px, a 0.48 s board rotation, particles | No reduced-motion setting and no `prefers-reduced-motion` check; the rotation cannot be turned off |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Press a tray piece, drag, release over the board | Landscape only: an upright phone gets the rotate notice (`game.blocked`). Canvas is inset by the safe area. The piece floats 130 px above the finger so the finger does not hide it. Layout test passed on iPhone 15 and SE landscape. Not tested on a real phone (status log); legibility of 32 px tray cells is not known yet |
| Desktop | Mouse drag, `M` | Board centred; tray right, score left |
| Portal iframe | Same as desktop | Layout test passed at 800 x 450 landscape; smaller sizes not known yet |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy): workshop, calm, dark, medium, art direction **Ink sketch** in its chalk-on-slate form (#268), hue shift 170 and action shift 120 (`scripts/design/briefs.mjs`, applied to `src/theme.ts`). This moves it out of the dark-purple cluster: a blue-green slate board (`#132a34`) with chalk text, pink chalk primary and Patrick Hand (display) with Nunito (body). Seven piece colours from theme materials (water, fire, grass, crystal, gold, primary, metal); every placed cell is a washed ink square with a wobbling outline and a hatched lower edge, the board has a chalk frame and a faint chalk grid, tray slots have a thin chalk outline, and a ghost of the piece is an outline only (`inkRect` in `packages/core/src/art-ink-neon.ts`, called from `src/play.ts`). The picture supports the mechanic by keeping the turn visible: the whole grid is one container that rotates, and a second small board always shows the post-turn layout. Text stays at 31 units or more and buttons at 88; layout, rules and first-minute flow are unchanged.

Visual critique (`node scripts/design/critique-shots.mjs block-spin`, 29 Nov 2026, rubric in `docs/visual-quality-rubric.md`): hierarchy 2, depth 2, cohesion 3, thumbnail 2, total 9 of 12. Scored by the agent that drew the art, because no second agent was available. Screenshots and `critique.md` are kept in `test-results/critique/block-spin/` (not committed). Phone-size check at 852 x 393 and 315 x 250 done; text 31 units or more and 88 unit buttons come from the unchanged type scale and `Button`.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Pick up a piece | Tray copy dims, piece floats | none |
| Drag over the board | Landing ghost; mini board redraws | none |
| Drop | Piece appears | `place` (triangle 240 to 130 Hz, 0.09 s, volume 0.35, noise 0.25) |
| Row clear | White flash 0.3 s, 6 particles per cell, shake | `clear` (sine 660 to 990 Hz, 0.2 s), pitched up 0.12 for each extra row |
| Turn | 0.48 s rotation, shake 0.35 | `turn` (sine 180 to 480 Hz, 0.3 s, noise 0.6); music dips |
| Turn clear | "Turn clear!" notice, flash and particles | `clear` |
| Game over | Overlay with score | `win` if a new best, else `lose` (triangle 360 to 110 Hz, 0.55 s) |
| Music | none | `blockSpin` preset (F major, 92 bpm); starts with a run, stops at game over and the menu |

Audio sources and licences: effects are synthesised in `src/sfx.ts` (nothing to license, "edit by ear at sfxr.me"); music is generated from theory rules in `packages/core/src/music-presets.ts`. Nobody has listened to either (status log). Fonts under SIL OFL. Loudness not measured. Silent on purpose: dragging, hover, the title.

### 4.3 Shareable moments

- A turn that completes a row ("Turn clear!") with the board mid-rotation and particles; a multi-row clear.
- Assets that exist: `release/itch-covers/block-spin-cover-16x9-1280x720.png`, `-1x1-1080x1080.png`, `-2x3-1080x1620.png`, `-630x500.png`; preview videos `release/preview-videos/webm/block-spin-16x9-1280x720.webm`, `-1x1-1080x1080.webm`, `-2x3-1080x1620.webm`; zips `release/block-spin-itch-2026-11-26.zip` and `-polish.zip`. What the images and videos show was not checked for this doc.
- A daily run has a share text, built by `dailyShare` in `src/meta.ts` through `Meta.share`: `Block Spin daily 2026-12-03`, `Score: 321`, `40 pieces · 1 turn`, plus `Streak: N days` above 1. It never shows the moves. The Copy result button is the third button on a daily result (Play again, Menu, Copy result); on a phone it opens the Web Share sheet, elsewhere it copies and reads "Copied!" for 1.8 s, and if both fail it reads "Not copied". A normal run has no share button.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS `Graphics` and `Text`, no physics. The sim (`src/sim/board.ts`) is pure: grid, shapes, placement, row clearing, rotation, tray drawing, a turn preview and scoring. Each run is seeded from `Math.random` in the scene (`seed()`), so the sim is deterministic for a given seed but runs differ and there is no daily board. Determinism matters here because the tests replay bots on fixed seeds and `previewTurn` must match `place()` (a test checks that). The sim resolves a whole placement at once and returns grid snapshots (`PlaceResult`); the scene animates them, so the visible board cannot disagree with the score. Core pieces used: `Game`, `Scene`, `Button`, `MuteButton`, `MusicPlayer`, `Particles`, `Shake`, `TeachOverlay`, `Rng`, `SafeStorage`, `ease`; `RunBreaks` from `@bg/portal`.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | not measured for this game; about 1.5 s on slow 4G estimated from size alone (not a measurement) | formula in [performance.md](../performance.md); test needed: add the game to `e2e/perf.spec.ts` |
| Frame rate | not set in the repo | not known yet; the scene redraws 64 board cells, three tray pieces and a 64-cell mini board per frame | test: frame recording on a phone during a turn animation with clears |
| Bundle size | 1.5 MB gzip per build | 231.9 KB gzip (832.6 KB raw, one JS file) from the existing `games/block-spin/dist` build dated 2026-11-26, measured on 2026-11-27 with `gzip -9`; about 15% of the budget | not in `npm run perf:bundle`; measured by hand |
| Memory | not set | not known yet | test: heap snapshot after 200 pieces |
| Worst-case entities | not set | 64 cells, 3 tray pieces, 64 mini cells, particle pool 400 (a full 8-row clear at 6 per cell is 384). Tray draw: at most 40 redraws of 3 pieces, each checked against 64 anchor cells; the fallback checks all 23 shapes | `src/play.ts`, `src/sim/board.ts` |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 8 x 8 board, 23 shapes, tray of three, rows-only clears, quarter turn every third piece | In | The hook |
| "After the turn" mini board | In | The turn must be plannable, not a surprise |
| Best score saved, combos, "Turn clear!" | In | Minimum reward loop |
| Ghost-hand demo, rules paragraph and first-run notice | In | Teaches without a wall of text |
| Synthesised sounds, generated music, mute button | In | No licensing; unlistened |
| Run ad cadence (every second run, 90 s gap) | In | Same rule as Blast Chain |
| Hand-play, real phone test, listening, hook check, title check | Not done | Needs a person |
| Daily board, streak with grace days, shape book, achievements, share text (`src/meta.ts`, 10 tests) | In (#251) | A reason to come back and a way to compare scores; no first-minute change |
| Daily reward currency, cosmetics for the shape book | Not built | Nothing to spend or unlock yet |
| Pause, piece rotation or hold, keyboard play, rate test | Not built | No evidence they are needed (turn-based, no timer) |
| Saving a run in progress | Not built | See 6.2 |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | No pause. The game is turn-based with no timer; an ad sets `game.paused` and mutes audio via `createPortal` in `src/main.ts`; core audio also mutes while the tab is hidden. `gameplayStop` is called on the title, at game over and on Menu, not on blur, so the portal still thinks a run is going while the tab is hidden |
| Ad calls | `commercialBreak` through `RunBreaks` on "Play again" (see 2.4); `gameplayStart` when a run begins, `gameplayStop` at game over and title. No `playBreak`, no rewarded ad |
| Saved data (keys, contents) | `game.storage` namespace `block-spin`: `best` (highest score), `seenHint` (true after 3 pieces have been placed once), `taught:first-place` (ghost-hand flag), `meta` (the shared versioned `Meta` record: streak, grace days, daily best, shape book, counters, achievements, a 30-entry history); the mute setting is saved by `GameAudio` (key not checked). A run in progress is not saved |
| Storage blocked | `SafeStorage` keeps best and flags in memory for the session; they are lost on reload with no message, and the ghost hand shows again |
| Age rating | Not known yet. Content: coloured blocks, no violence, no chat, no purchases. Test: fill in each portal's questionnaire at upload |

## 6. Document quality

### 6.1 Glossary and exact names

- **Board:** the 8 x 8 grid (`SIZE`); a cell is empty (0) or filled with a colour number.
- **Piece or shape:** one of 23 cell patterns (`SHAPES`), in one fixed orientation; it cannot be rotated.
- **Tray:** the three pieces on offer (`TRAY`); a piece is "used" once placed.
- **Row:** a horizontal line of 8 cells. Columns never clear.
- **Turn:** a quarter turn of the whole board clockwise, after the third piece of a tray (`rotateClockwise`); the left column becomes the top row.
- **Turn clear:** rows that are full after the turn; they clear at once.
- **Combo:** the number of consecutive placements that cleared at least one row; it multiplies row points.
- **Game over:** no unused tray piece fits anywhere (`over`).
- **Best:** the highest score on this device (`best`), saved only at game over.
- **Anchor:** the top-left cell of a piece when it lands; **lift:** the 130 px the dragged piece floats above the pointer.
- **Design px:** the 1280 x 720 layout units.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | When no unused piece fits: `gameOver` stops music, records the run for ads, saves `best` if beaten (win sound) else lose sound; overlay "No room left" with score, best, pieces and turns, buttons Play again and Menu |
| Restart mid-run | Menu during play returns to the title and drops the run: the score is discarded and `best` is not saved even if the score beats it (it is written only at game over). There is no confirmation and no saved run; Play starts a new game |
| Tab hidden or ad playing | Hidden: nothing pauses, audio mutes, animations only advance with frames; there is no timer so nothing is lost. Ad: game paused and muted |
| Ad fails to load | The next run starts at once |
| Storage blocked or save corrupt | Blocked: memory only; best and flags are lost on reload. Corrupt: `SafeStorage.get` returns the fallback (best 0, `seenHint` false) if the stored value has the wrong type |
| Clock moved | `Meta` ignores a clock earlier than the last played day (no streak change, no second daily count); a jump forward past the grace days resets the streak and the result says "(was N)". The daily seed follows the device date |
| Resize or rotate | `resize()` re-lays out and restarts the ghost hand if active. Upright phone shows the rotate notice. Resize during a drag: not tested |
| Double tap or key mash | A press on a used or empty slot starts no drag; input is ignored while an animation is playing; the result buttons ignore taps for 0.6 s; mute and Skip taps never start a drag. A release off the board or on a cell where the piece does not fit does nothing, silently |
| Soft-lock possible? | None found. A tray always has a piece that fits unless no shape fits at all, in which case the run ends. The ghost hand needs a fitting cell and shows nothing if there is none |

### 6.3 Success measures

Shared Stage 3 lines from [game-quality-framework.md](../game-quality-framework.md); no Block Spin specific number is set. `?playtest=1` is not available: `src/main.ts` does not call `attachPlaytest`.

| Measure | Pass line | How measured |
|---|---|---|
| Cold start | 4 of 5 testers place a piece without help | Observation; add `attachPlaytest("block-spin", portal)` to `src/main.ts` to log it |
| Second run | 3 of 5 testers play a second run | Observation now; the playtest summary once wired |
| Session length | Median 8 minutes or more | Playtest summary once wired; itch analytics |
| The turn is understood | Most testers can say what the turn does after 3 runs | Post-session question; no log |
| Phone test | No layout break, drag works with a thumb, mini board readable | Real phone in landscape; not done |

### 6.4 Status, risks and open questions

Status: as-built, 2026-11-27, commit e9c712f. `npx vitest run games/block-spin` (with three other games) passed 223 tests in 22 files on 2026-11-27. Not hand-played by anyone but the author.

Differences from the status log: the log says covers were missing at the 25 Nov review and calls the zip unverified (four covers, three webm previews and two zips exist in `release/`; the zip contents were not checked); it lists the storage key prefix as unverified (namespace `block-spin`); it gives balance numbers (random 14 pieces, careful 44) from earlier measurements that the current test only bounds loosely (8 to 40 and under 400). The rules, scoring, shape count and teach description match the code.

| Risk or question | Test that would answer it |
|---|---|
| The turn may not matter to good play: the balance bot ignores it, so no test shows turn-aware play beats turn-blind play | Write a turn-aware bot using `previewTurn` and compare medians with `carefulBot` over 30 seeds |
| A strong player may never lose (the careful bot is only bounded under 400 pieces), giving runs with no end and no saved progress | Run `carefulBot` for 200 seeds and print the longest run; add a turn-aware bot |
| Menu abandons the run with no confirmation and without saving a best that was already beaten | Playtest: watch for accidental Menu taps (it sits at the bottom left, 88 px tall); decide whether to save `best` on Menu |
| An invalid drop does nothing at all, with no sound or message, so a player may think the drop failed | Cold playtest: count releases on illegal cells; add a short "no" sound and ghost tint |
| The "After the turn" mini board has 14 px cells and may be unreadable on a phone | Real phone at arm's length; compare with a 24 px version |
| Pieces cannot be rotated, so the random tray can deal an unplaceable piece even with free cells | Count games ended with 20 or more empty cells in a bot run |
| The daily board shares only the piece stream, not the whole game: the tray is redrawn when no piece fits, and a player's own moves change the board, so scores compare as "the same start", not "the same puzzle" | Compare daily scores of 20 testers against their random-seed scores; see whether the spread narrows |
| The shape book fills as a side effect of play and unlocks nothing; players may ignore it | Cold playtest, second session: ask about the book |
| Three result buttons on a daily (Play again, Menu, Copy result) and up to five lines of text sit close to the panel edge | Layout test at 852 x 393 and 1280 x 720 (`e2e` layout spec) |
| No pause and no `gameplayStop` on blur | Check the portal rule for gameplay events on a hidden tab |
| Load time, frame time and memory are unmeasured | Add the game to `e2e/perf.spec.ts`; frame recording on a phone during a turn with clears |
| No reduced-motion option, no keyboard play, no tap-to-place alternative | Add them, or accept and document |
| Sounds and music have not been listened to | Dan listens; replace with Kenney samples if poor |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook is verb-led, names the rows-only rule and the turn |
| 0.2 | 1 | Genre audience and landscape devices stated, but session length is not known and nothing is measured |
| 0.3 | 1 | Rivals named only from game-types-universe.md and not re-checked live; no hook check exists |
| 1.1 | 2 | 1.1 table with lock times summed from the step delays, feedback and reward |
| 1.2 | 1 | Bot result given, but the doc says the turn's value is untested and fun is not known |
| 1.3 | 1 | Choices and scoring formula exact, but the best strategy is stated as not known |
| 1.4 | 2 | 1.4 table with cell, lift, locks, shake, particle pool and the silent invalid drop; latency unmeasured |
| 1.5 | 1 | Shape weights and bot bands given, but there is no difficulty curve and the doc says nothing is designed |
| 2.1 | 2 | States that nothing unlocks and fills the three time rows; honest about the absence |
| 2.2 | 1 | Replay drivers now listed (daily, streak, shape book, achievements, share) with the anti-farming rule; first session and runs per session are not known (re-scored for #251: still 1) |
| 2.3 | 2 | 2.3 table with trigger and interval, including the every-third-piece turn and the meta lines |
| 2.4 | 2 | 2.4 gives the exact run rule, the return to the title after an ad, and failed-ad behaviour |
| 3.1 | 1 | Load time is not measured (estimate only); the teaching devices and the first reward are exact |
| 3.2 | 2 | Two wireframes from the layout code, priority list, text and tap sizes |
| 3.3 | 2 | 3.3 table of done and not done, including no keyboard play, no reduced motion, no invalid-drop cue |
| 3.4 | 2 | 3.4 table; thumb legibility and real phone not tested and said so |
| 4.1 | 2 | Brief values, colours, Ink sketch rules, why the rotating container and mini board serve the mechanic, and a passing visual critique |
| 4.2 | 2 | 4.2 table with sound parameters and shake values; unlistened audio stated |
| 4.3 | 1 | Moments, asset paths and the exact daily share text and fallbacks listed; contents of assets still not checked (re-scored for #251: still 1) |
| 5.1 | 2 | Pure sim, snapshots for animation, seed use, why determinism matters here |
| 5.2 | 1 | Bundle measured by hand; load, frame and memory not measured and no frame target |
| 5.3 | 2 | 5.3 table with status and a reason per row |
| 5.4 | 2 | 5.4 table: no pause on blur, exact save keys, blocked storage, unknown age rating |
| 6.1 | 2 | 6.1 defines board, piece, tray, row, turn, combo and the units |
| 6.2 | 2 | 6.2 table with actual behaviour per row including the Menu-loses-best case |
| 6.3 | 1 | Only shared lines; `?playtest=1` is not wired so most measures are manual |
| 6.4 | 2 | Status, date, differences from the log and thirteen risks each with a test |

**Total:** 44 of 54 (81%). **Result:** pass. **Gaps to close:** 0.2, 0.3, 1.2, 1.3, 1.5, 2.2, 3.1, 4.3, 5.2 and 6.3 need a hook check, a turn-aware bot, real players, load and frame measurements and `attachPlaytest` wired in `src/main.ts`. In the game itself: prove (or change) that the turn matters to good play; save `best` when leaving mid-run or confirm Menu; give an invalid drop a cue; add a daily seed and share text if the rule holds up; add a reduced-motion setting and a tap-to-place alternative.
