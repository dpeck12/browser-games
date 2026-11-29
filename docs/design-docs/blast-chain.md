# Blast Chain design doc

- **Folder:** `games/blast-chain`
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-29, meta layer added for #251 (streak with grace days, weekday badges, achievements and share text now go through the shared `Meta`, `src/meta.ts`). The rest of the doc was last checked on 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/blast-chain.md](../games/blast-chain.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Blast Chain" is a working title: it has not been searched on itch.io or the portals. No real player has played the game; the only evidence is unit tests, a proved solver and a greedy bot. Differences between the status log and the code are in 6.4.

## 0. Concept

- **Hook (one sentence, verb-led):** Drop sparks on a 7 by 7 board of numbered bombs so one chain reaction clears everything, and finish in as few sparks as the proved minimum.
- **Audience and session:** Players of daily puzzles (a new board each calendar day, the same for everyone on that date, with a streak) on phone or desktop in landscape (`orientation: "landscape"`, `fit: "expand"` in `src/main.ts`). A puzzle is 2 to 5 sparks, so a session is a few minutes to solve plus any retries; how long people actually stay is not known yet. Planned for itch.io first; other portals after the page is live (comment in `src/main.ts`).
- **Nearest live games and the difference:** No hook check has been done for this game and no live game has been verified as a nearest rival (it is not in [research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md)). The genre is chain-reaction puzzles and daily-puzzle games with a share text. The claimed difference is free spark placement (see 1.3) so that a proved minimum exists and "tap the biggest chain" fails on some days. Test that would settle it: run the same hook check used for the second set (search CrazyGames and itch.io for chain-reaction and daily bomb puzzles, list 3 rivals, state the difference).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Look | Reads the board: 10 to 12 bombs, each with a number 1 to 3 | Bombs in three colours by number (digit also drawn on each bomb); counter "sparks", "par N", "M bombs left" | Not timed; thinking time is the loop | Plan for a square |
| Aim | Mouse: hovers a square. Touch: presses a square and slides | The 3 by 3 block a spark would touch lights (centre 20% white, neighbours 10%) | Instant | Sees what the spark touches |
| Spark | Clicks, or on touch lifts the finger on the board | Ring at the square, then bombs go off in waves 0.17 s apart: ring per bomb, particles (14 + 6 x number each), shake `0.18 + 0.12 x bombs in the wave` capped at 0.9; boom sound, then chain sounds rising 0.08 in pitch per wave up to +0.6 | Taps are ignored for `(waves - 1) x 0.17 + 0.55` s (0.55 s for a single wave) | Bombs vanish, counter drops |
| Miss | (if the square touches nothing) | Ring only, notice "Nothing touching that square", short low "dud" sound | Instant; it still costs a spark | None |
| Clear | The last bomb goes off | "Perfect!" or "Cleared!", win sound, burst of 50, shake 0.6, music dips | After the chain ends | Stars, streak, share |

### 1.2 Why one loop is fun on its own

The claim is that finding the square set is a small set-cover puzzle with a provable answer: `solve()` in `src/sim/chain.ts` is exact (iterative deepening), a test compares it with brute force on random small boards, and Friday to Sunday boards only exist when the greedy player ("spark the biggest blast every time") needs more sparks than par (`chain.test.ts`). The status log's own risk applies: it may be a perception task with a modest optimisation gap. On Monday boards more than half of random boards are solved at par by the greedy bot (the test requires more than 10 of 20). Not known yet whether a person enjoys it. Test: 5 cold players, record how many solve a Monday board and how many replay after seeing "There is a way with fewer".

### 1.3 Choices and risk versus reward

- **The choice:** which of 49 squares to spark, in which order (order does not change the result, see the comment above `solve`). A spark sets off every bomb on or next to its square (diagonals count); a bomb numbered N then sets off every bomb within N squares of it (diagonal steps count as one square), in waves.
- **Why free placement:** the first version let the player tap a bomb. Tests showed the bomb with the biggest chain is always part of an optimal answer, so "tap the biggest" solved every board (status log, History and decisions). Free placement makes blasts overlap in awkward ways.
- **Risk versus reward:** there is almost none. A wasted spark costs a star, but the player can press Reset at no cost and a daily result records only the best (fewest) sparks. Unlimited retries mean par can be found by trial. This is a design weakness, recorded in 6.4. The reward is the star rating (3 at par, 2 at par + 1, 1 otherwise) and the streak.
- **Best strategy:** play the proved answer (par sparks). It is not the only winning line: any clearing sequence wins, only the star count changes. Greedy is a valid first guess on Monday to Thursday and often wrong Friday to Sunday.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Cell size, board | 88 design px, 7 x 7 = 616 px, top at y 52, centred | `CELL`, `boardRect` in `src/play.ts` |
| Mouse | Click fires; hover shows the 3 x 3 preview | `update` in `src/play.ts` |
| Touch (`pointer: coarse`) | Press arms and previews; slide adjusts; lift on the board fires; lift off the board cancels | `armed` logic in `src/play.ts` |
| Input lock during a chain | `(waves - 1) x 0.17 + 0.55` s | `WAVE_DELAY`, `fire` |
| Result screen tap guard | Buttons ignored for the first 0.5 s | `update` in `src/play.ts` |
| Shake | Max offset 14 px, decay 2.5 per second | `new Shake(14, 0, 2.5)` |
| Particles | Pool of 300; win burst 50 | `Particles(300)` |
| Sound pitch rise | +0.08 per wave, capped at +0.6 | `runChain` |
| Input to response | Pointer read once per frame; the spark ring appears the same frame (about 16.7 ms at 60 Hz). Not measured end to end | `fire` |
| Undo, hint, pause, timer | none (Reset restarts the board; there is no clock) | not applicable |

### 1.5 Challenge and variety

Difficulty is set by weekday (Monday = 0), not by player skill. Table from `WEEKDAY_TUNING` in `src/sim/chain.ts`:

| Day | Bombs | Par band | Trap board (greedy needs more than par) |
|---|---|---|---|
| Monday | 10 | 2 | no |
| Tuesday | 10 | 2 to 3 | no |
| Wednesday | 11 | 3 | no |
| Thursday | 12 | 3 | no |
| Friday | 12 | 3 to 4 | yes |
| Saturday | 12 | 4 | yes |
| Sunday | 11 | 4 to 5 | yes |

Bomb numbers: 80% are 1, 17% are 2, 3% are 3 (`candidate`): big numbers flatten a board into one spark. More bombs does not mean harder (a crowded board chains as one), which the status log records from measuring random boards. The generator makes up to 2500 random boards per day and keeps the first that fits the band; if none does it falls back to the closest (`generatePuzzle`), so it always returns. Tests: `src/sim/chain.test.ts` (every weekday's board inside its band over many seeds, Friday to Sunday are traps, a year of dailies generates within 150 ms a day on the dev machine). No human difficulty curve exists, and the shared `rampReport` does not cover this game ([difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md) lists five other games). What stops one strategy working for ever: the trap rule on three days of the week. Practice boards use `Math.random` for both seed and weekday, so a practice board can be any day's difficulty with no choice offered.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

No board or mode unlocks: everything is available at once and the daily board changes at local midnight. What grows is the meta layer (`src/meta.ts`, on the shared `Meta` in `packages/core/src/meta.ts`): a streak, seven weekday badges and six achievements. A first-time player sees the same title as before and goes straight to a board; the streak line, badges and achievement lines appear only after the first clear.

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Today's puzzle, Practice board, Reset, Menu, mute, share after a daily clear | Nothing (no unlocks exist) |
| Minute 5 | The same. A first-time player has probably cleared one board (not known yet). The result screen shows one meta line if an achievement or badge was earned (the first clear earns none: the first is "Ten boards cleared") | Nothing |
| Minute 15 | The same, plus a streak of 1 and a saved best for today; further days need another calendar day | The date |
| Day 2 to 7 | The streak line on the title ("N-day streak"); a Monday to Sunday badge row fills as each weekday's daily is cleared at par; "Beat a trap board at par" on a Friday to Sunday board | Clearing a daily on each date; par on that weekday |
| Day 7 | One grace day is earned at every 7 streak days (at most 2 held): a single missed day keeps the streak and the result says "(grace day used)" | A 7-day streak |

### 2.2 Playtime and replay

- **First session:** not known yet. One daily is 2 to 5 sparks at the proved minimum; add thinking and Reset retries. Test: `?playtest=1` is not wired for this game (see 6.3), so a person has to time sessions.
- **Runs per session, hours to see everything:** a clear counts as a run for ad cadence. The daily is one board per date, so the designed daily playtime is a few minutes; Practice is unlimited. There is no "see everything".
- **Replay drivers:** one daily per date, a streak with grace days (alive if the last clear was today or yesterday, or a missed day covered by an earned grace day), best sparks per day (newest 30 days kept in the board save), seven weekday badges (par on that weekday's daily), six achievements (10 and 50 boards cleared, 10 clears at par, a trap board at par, 7 and 30 dailies), stars against par, a spoiler-free share text, unlimited Practice boards. Retries cannot farm the counters: a daily counts once for "boards" and once for "par" per date; Practice clears count each time. The old streak fields in the `daily` save are dropped (`DailySave` is now `{ done }`); nobody has played a live build, so no migration.
- **Puzzle numbering:** counts from 2026-12-01 (`LAUNCH_DAY`); on any earlier date the number shown is #1, so until launch every day's board is labelled "Puzzle #1" and shares as "#1" (today, 2026-11-27, is before that).

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Boom, rings, particles, shake, bombs vanish | Every spark that touches a bomb | 2 to 5 per puzzle, plus misses |
| Dud sound and notice | A spark that touches nothing | When it happens |
| Stars (1 to 3), "Perfect!", win sound, burst | Board cleared | Per puzzle |
| "Nobody can do better than that." | A new best for the day at 3 stars | Rare |
| Streak line | A daily cleared on consecutive days | Once per day |
| Weekday badge, achievement line | Par on that weekday's daily; a counter reaches its target | At most one line shown per clear; 7 badges, 6 achievements in total |
| Share text | Share button after a daily clear | Per daily |

Short-term hits are every spark; the long-term goal is the streak, shown on the title and the result screen.

### 2.4 Monetisation

- **Ads:** `RunBreaks` (`packages/portal/src/run-breaks.ts`): a cleared puzzle counts as a run (`runEnded`), and a commercial break is requested in `startPuzzle` and `retry` only when `runs > 0`, `runs % 2 === 0` and 90 s have passed since the last break. So never before the first puzzle is cleared, then before every second clear's next start. Reset does not trigger a break. No ad during a chain or on the board.
- **After an ad:** play resumes immediately; there is no "tap to continue" (the code comment says the tap already happened). Portals that require a fresh tap after an ad (GameDistribution, see [second-set.md](../second-set.md)) would not be satisfied. Recorded in 6.4.
- **Failed ad:** `beforeNextRun` catches errors and returns false; play continues.
- **itch.io:** no ads (`hasAds` false in that build, status log).
- No rewarded ads and no purchases.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: load time has not been measured for this game (it is not in [display-test-perf.md](../display-test-perf.md)); the gzip size estimate is about 1.5 s on slow 4G by the formula in [performance.md](../performance.md) (232.4 KB gzip). Then one tap on "Today's puzzle" (or "Practice board"), then the first spark. A display layout test on 4 phone and tablet landscape sizes passed for tap size, safe area, text size and off-screen ([display-test-findings.md](../display-test-findings.md), 2026-11-26).
- First reward: the first spark's boom, in the same frame as the tap (later waves follow 0.17 s apart).
- What teaches the game (no wall of text): the title has three lines of rules (a short paragraph, not a diagram); a ghost hand (`TeachOverlay` key `first-spark`) taps the best square of the solver's answer on a new save, with a Skip button that never fires a spark; the first-puzzle hint line ("Tap any square to drop a spark" or, on touch, "Press a square to preview, lift to drop a spark") stays until the first spark of each puzzle; the 3 x 3 preview shows what a spark touches before it is dropped.

### 3.2 Screens and hierarchy

Screens: title (Today's puzzle, Practice board), play, chain (play screen with input locked), result. There is no pause screen and no settings screen.

```
Play screen (1280 x 720 design px; the board is centred and the sides widen on wider screens)
+----------------------------------------------------------------------------------+
| Puzzle #12        [ notice line, centre top, y 28: "Nothing touching that square" ] [mute]|
|                                                                                       |
|                       +--------------------------------+                              |
|     3                 | .   .   .   .   .   .   .      |                              |
|   sparks              | .  (2)  .   .  (1)  .   .      |                              |
|   par 3               | .   .   .  (1)  .   .   .      |        [   Reset   ]         |
|   9 bombs left        | .   .  (1)  .   .  (3)  .      |        260 wide              |
|                       | .   .   .   .   .   .   .      |                              |
|   (counter 84 px)     | .  (1)  .   .  (2)  .   .      |        [   Menu    ]         |
|                       | .   .   .   .   .   .   (1)    |                              |
|                       +--------------------------------+                              |
| [Skip] (first run only, bottom left)    7 x 7 cells of 88 px, board 616 px wide       |
+----------------------------------------------------------------------------------+
Bomb: circle 34 px radius, the number drawn on it, colour by number (1, 2, 3).
Preview: hovered square and its 8 neighbours shaded.
```

```
End-of-run screen (overlay over the dimmed board; the result of one puzzle)
+----------------------------------------------------------------------------------+
|                                                                         [mute]    |
|                               PERFECT!            <- title 76 px, y 130           |
|                                                                                   |
|                              ★★★                                                  |
|                       3 sparks  .  par 3                                          |
|                  Nobody can do better than that.   (or "There is a way with       |
|                       4-day streak                  fewer. Try again?")           |
|                                                      <- body, y 330               |
|                                                                                   |
|              [ Share 280 ]    [ Try again 280 ]    [ Menu 280 ]     (y 520)       |
+----------------------------------------------------------------------------------+
Share shows only after a daily; a Practice result has Try again and Menu.
```

The title screen shows the three rules lines, "Today's puzzle #N: solved in K." or "Puzzle #N is waiting.", the streak, and two 380 px buttons at y 560.

What the player must read, in priority order: (1) the bombs and their numbers, (2) the preview of what a spark touches, (3) the spark counter against par, (4) bombs left, (5) notices. Text sizes (`src/play.ts`): counter 84 px, bomb numbers 40 px, caption lines `S.caption` (31 px), notice 31 px. Tap targets: the board cells are 88 x 88; Reset and Menu are 260 x 88; the mute button is 88 x 88; result buttons 280 x 88.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Blast radius is also written as a digit on every bomb, so colour is not the only carrier of meaning; the star result is written as stars and a number of sparks | No colour-blind palette option, not simulated; the preview shading is opacity only |
| Text size | Counter 84 px, other text 31 px or more | No text scale setting |
| Controls | Mouse click, or touch press, slide and lift (lift outside the board cancels); `M` mutes | No keyboard play at all; no one-tap alternative to press-and-lift on touch; no remapping |
| Audio cues | Every sound has a visual twin (rings, notice text, banner) | Mute button and `M` only; no separate music control (status log notes the same) |
| Motion | Shake max 14 px, particles | No reduced-motion setting and no `prefers-reduced-motion` check |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Press, slide, lift on a board cell; tap buttons | Landscape only: an upright phone gets the rotate notice (`game.blocked`) but this scene does not read `blocked` (turn-based, nothing runs). Canvas inset by safe area. Layout test passed on iPhone 15 and SE landscape (2026-11-26). Not tested on a real phone: the status log says phone emulation only |
| Desktop | Click, hover preview, `M` | Board centred; Reset and Menu sit to the right of it |
| Portal iframe | Same as desktop | Layout test passed at 800 x 450 landscape (CrazyGames mobile size); smaller sizes not known yet |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy): neon, playful, dark, high, art direction **Dark neon** (#267), hue shift -180 and action shift 135 (`scripts/design/briefs.mjs`, applied to `src/theme.ts`). Near-black green board (`#001001`) with a thin line grid and scanlines instead of a checker, hot pink primary (`#ff9af6`), lime accent (`#a4ea49`), Chakra Petch and Nunito. Bombs are neon circles coloured by number from theme materials (glow, fire, crystal) with a dim tint, a bright number and an accent fuse tip, and rings are glowing lines (`src/play.ts` through `artCircle`, `artLine`, `artTexture`). The shapes carry the mechanic: the ring drawn when a bomb goes off has the bomb's blast radius, so the player learns what a 2 and a 3 reach by watching. Text stays at 31 units or more and buttons at 88; layout, rules and first-minute flow are unchanged.

Visual critique (`node scripts/design/critique-shots.mjs blast-chain`, 29 Nov 2026, rubric in `docs/visual-quality-rubric.md`): hierarchy 2, depth 2, cohesion 3, thumbnail 2, total 9 of 12. Scored by the agent that drew the art, because no second agent was available. Screenshots and `critique.md` are kept in `test-results/critique/blast-chain/` (not committed). Phone-size check at 852 x 393 and 315 x 250 done; text 31 units or more and 88 unit buttons come from the unchanged type scale and `Button`.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Hover or press a square | 3 x 3 shading | none |
| Spark on a bomb | Ring at the square; per bomb a radius ring, particles, flash; shake | `boom` (sawtooth 180 to 45 Hz, 0.45 s, volume 0.5) for wave 1; `chain` (260 to 70 Hz, 0.3 s) for later waves, pitched up |
| Spark on nothing | Ring, notice "Nothing touching that square" | `dud` (square wave 300 to 220 Hz, 0.07 s, volume 0.18) |
| Clear | Burst of 50, shake 0.6, title "Perfect!" or "Cleared!" | `win` (triangle 520 to 1040 Hz, 0.55 s); music dips |
| Music | none | `blastChain` preset (D dorian, 76 bpm); starts with a puzzle, stops on the menu |

Audio sources and licences: all effects are synthesised in `src/sfx.ts` (nothing to license, "edit by ear at sfxr.me"); music is generated from theory rules in `packages/core/src/music-presets.ts`. Nobody has listened to either: the status log asks for a listen and possibly Kenney samples. Fonts under SIL OFL. Loudness not measured. Silent on purpose: hover, menu, title.

### 4.3 Shareable moments

- A long chain: bombs going off in waves 0.17 s apart with expanding rings and rising pitch. This is the clip moment.
- The share text, built by `clearShare` in `src/meta.ts` through `Meta.share`, for example: `Blast Chain #3 2026-12-03`, then `Score: ⭐⭐☆ 4 sparks (par 3)`, then one 💥 per spark (up to 8), with `Streak: N days` added when the streak is above 1. It shows sparks against par and never where the bombs were. On a phone it opens the Web Share sheet; elsewhere it copies to the clipboard and the button reads "Copied!" for 1.8 s; if both fail the text is shown on screen.
- Assets that exist: `release/itch-covers/blast-chain-cover-16x9-1280x720.png`, `-1x1-1080x1080.png`, `-2x3-1080x1620.png`, `-630x500.png`; preview videos `release/preview-videos/webm/blast-chain-16x9-1280x720.webm`, `-1x1-1080x1080.webm`, `-2x3-1080x1620.webm`; zips `release/blast-chain-itch-2026-11-26.zip` and `-polish.zip`. What the images and videos show was not checked for this doc. The status log quotes an earlier review that found no cover; the files exist now.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS `Graphics` and `Text`, no physics. The sim (`src/sim/chain.ts`) is pure: bombs, reach, waves, an exact solver, a seeded generator and a greedy bot. Deterministic by seed: the daily seed is `hashSeed("blast-chain:" + local date)` plus the weekday (`src/daily.ts`), so everyone with the same local date gets the same board; Practice uses `Math.random`. Determinism matters because par must be identical for everyone and the share text compares sparks against it. Core pieces used: `Game`, `Scene`, `Button`, `MuteButton`, `MusicPlayer`, `Particles`, `Shake`, `TeachOverlay`, `Rng`, `SafeStorage`; `RunBreaks` from `@bg/portal`. The sim resolves a whole chain at once and the scene animates it afterwards, so a tab switch cannot desync the result. Bombs are capped at 30 so a coverage mask fits an integer.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | not measured for this game; about 1.5 s on slow 4G estimated from size alone (not a measurement) | formula in [performance.md](../performance.md); test needed: add the game to `e2e/perf.spec.ts` |
| Frame rate | not set in the repo | not known yet; the scene redraws a few graphics objects per frame with at most 12 bombs | test: frame recording on a phone during a 6-wave chain |
| Bundle size | 1.5 MB gzip per build | 232.4 KB gzip (834.2 KB raw, one JS file) from the existing `games/blast-chain/dist` build dated 2026-11-26, measured on 2026-11-27 with `gzip -9`; about 15% of the budget | not in `npm run perf:bundle` (it builds five games); measured by hand |
| Memory | not set | not known yet | test: heap snapshot after 20 puzzles |
| Worst-case entities | not set | 12 bombs at most; particles pool 300; 40 bomb label texts; generation up to 2500 candidate boards run on the main thread when a puzzle starts (budget 150 ms a day on the dev machine in `chain.test.ts`; phone time not known yet) | `src/sim/chain.ts`, `src/play.ts` |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Daily puzzle, streak with grace days, stars against proved par, share text, Practice | In | The retention and sharing loop |
| Weekday badges and achievements on the shared `Meta` (`src/meta.ts`, 10 tests) | In (#251) | A reason to come back on a particular weekday, and a goal beyond the star count |
| Daily reward currency | Not built | Nothing to spend it on; `Meta.claimReward` is unused |
| Exact solver and weekday difficulty with trap boards | In | Gives par meaning and a difficulty curve across the week |
| Touch preview (press, slide, lift) | In | Touch has no hover |
| Ghost-hand demo | In | Replaces reading the rules |
| Own synthesised sounds, generated music, mute button | In | No licensing; unlistened |
| Hand-play, real phone test, listening | Not done | Needs a person |
| Hook check and title check on itch.io | Not done | Needs a browser and a person |
| Separate music toggle, `?playtest=1` wiring, rate test | Not done | Not planned yet |
| Hint, undo, difficulty choice, pause | Not built | No evidence they are needed |
| Daily streak code moved into `packages/core` | Done (#251) | The streak is `Meta` from `packages/core/src/meta.ts`; the game's own copy is removed. Beam Blend's copy is removed too |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | No pause. The game is turn-based with no timer; an ad sets `game.paused` and mutes audio via `createPortal` in `src/main.ts`; the core audio also mutes while the tab is hidden. `gameplayStop` is called on the title and on a clear, not on blur, so the portal still thinks a puzzle is running while the tab is hidden |
| Ad calls | `commercialBreak` through `RunBreaks` (see 2.4); `gameplayStart` on each puzzle start or Reset, `gameplayStop` on title and clear. No `playBreak`, no rewarded ad |
| Saved data (keys, contents) | `game.storage` namespace `blast-chain`: `daily` holds `{ done: { "YYYY-MM-DD": best sparks } }` (newest 30 days kept), `meta` is the shared `Meta` record (versioned: streak, grace days, daily best, badges, counters, achievements, a 30-entry history), `taught:first-spark` is the ghost-hand flag; mute setting saved by `GameAudio` (key not checked). On portals with an SDK the saves go through it |
| Storage blocked | `SafeStorage` keeps the daily and the `meta` record in memory for the session; the streak, badges and bests are lost on reload with no message |
| Age rating | Not known yet. Content: cartoon bombs, no text chat, no purchases. Test: fill in each portal's questionnaire at upload |

## 6. Document quality

### 6.1 Glossary and exact names

- **Spark:** the player's move: a drop on one square. It always counts, even if it touches nothing.
- **Bomb:** an item on a square with a number 1 to 3 (`r`, its blast radius in squares).
- **Reach:** bomb A reaches bomb B if the larger of the horizontal and vertical square distances (Chebyshev distance) is at most A's number. Reach is one-way.
- **Touch:** a spark on square S touches bombs at distance 1 or less from S (the 3 x 3 block).
- **Wave:** the bombs set off together at one step of a chain; wave 0 is the bombs the spark touches.
- **Par:** the fewest sparks that clear the board, from `solve()`.
- **Stars:** 3 at par or fewer, 2 at par + 1, 1 otherwise.
- **Trap board:** a board on which "always spark the biggest blast" needs more than par sparks.
- **Daily:** the board for a local calendar date (`dayKey`); **Practice:** a random board; **Puzzle number:** days since 2026-12-01, plus 1, never below 1.
- **Streak:** consecutive calendar days with any board cleared (daily or Practice); shown if the last clear was today or yesterday, or the gap is covered by grace days. **Grace day:** earned at every 7th streak day, at most 2 held, spent one per missed day. **Badge:** one per weekday, earned by par on that weekday's daily.
- **Design px:** the 1280 x 720 layout units.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | There is no failure state: the board can always be cleared (a spark on any bomb's own square touches it), and sparks are unlimited. The worst result is 1 star |
| Restart mid-run | Reset puts the board back, sparks to 0, no cost, no ad. Menu returns to the title and discards the board. Try again on the result screen restarts the same board (after a possible ad); Practice "Try again" repeats the same practice board |
| Tab hidden or ad playing | Hidden: nothing is paused, audio mutes; a chain animation in progress only advances with frames. Ad: game paused and muted |
| Ad fails to load | Play continues at once |
| Storage blocked or save corrupt | Blocked: memory only. Corrupt: `loadDaily` takes `done` with a default if missing, and `SafeStorage` returns the empty daily if the shape is wrong; `Meta` falls back to a fresh record for a missing, blocked or garbage `meta` save and drops unknown badge ids (tested) |
| Clock moved back or forward | `Meta` ignores a clock earlier than the last played day (no streak change, no second reward); a jump forward of more than the grace days resets the streak and the result says "(was N)". The daily board itself still follows the device date |
| Resize or rotate | `resize()` re-lays out the board and buttons; the ghost hand restarts if active. Upright phone shows the rotate notice |
| Double tap or key mash | Taps during a chain are ignored. On the result screen buttons ignore taps for 0.5 s. Mute taps never fire a spark. Skip never fires a spark |
| Soft-lock possible? | None found. The board always has a solution; Reset and Menu always work in the playing mode. A date change while a puzzle is open does not move the puzzle (the result is stored under the date the puzzle started) |

### 6.3 Success measures

Shared Stage 3 lines from [game-quality-framework.md](../game-quality-framework.md); no Blast Chain specific number is set. `?playtest=1` is not available: `src/main.ts` does not call `attachPlaytest`, unlike Ring Keep and Pebble Colony.

| Measure | Pass line | How measured |
|---|---|---|
| Cold start | 4 of 5 testers drop a spark without help | Observation; add `attachPlaytest("blast-chain", portal)` to `src/main.ts` to log it |
| Second run or return | 3 of 5 play a second board; day-2 return after a portal launch | Observation now; itch analytics and portal dashboards later |
| Session length | Median 8 minutes or more (not likely for a daily puzzle, see 6.4) | Playtest summary once wired; itch analytics |
| Par findable | A majority of testers reach par on a Wednesday board within 5 sparks of Reset | Observation; count Resets (not logged) |
| Phone test | No layout break, no accidental scroll or zoom, press-slide-lift works | Real phone in landscape; not done |

### 6.4 Status, risks and open questions

Status: as-built, 2026-11-27, commit e9c712f. `npx vitest run games/blast-chain` (with three other games) passed 223 tests in 22 files on 2026-11-27. Not hand-played by anyone but the author.

Differences from the status log: the log quotes a review that found no cover and tells the reader to check `release/itch-covers/` (the covers and webm previews exist in `release/`); it says the zip is unverified (two zips exist: `blast-chain-itch-2026-11-26.zip` and `-polish.zip`; contents not checked); it lists the storage key prefix as unverified (the namespace is `blast-chain`). The log's description of the weekday bands and the trap rule matches the code.

| Risk or question | Test that would answer it |
|---|---|
| Unlimited free Reset means par can be found by trial, and the streak needs only a clear, so the minimum may not be a challenge | Cold playtest: count Resets per board; compare with a version that counts Resets in the share text |
| On Monday boards the greedy bot reaches par on more than half of boards, so "tap the biggest" wins the early week | Run `greedySparks` against `par` on 200 boards per weekday and print the share that match |
| The game may be a perception task with a modest optimisation gap (status log) | Cold playtest: how many players reach par on Thursday without Reset |
| A daily puzzle may not support an 8-minute session; the framework's session line may be unreachable | Playtest summary after wiring `attachPlaytest`; compare with Practice use |
| After an ad play resumes with no tap, which GameDistribution requires; no ad on itch.io | Check the portal rules before any GameDistribution upload; add a tap-to-continue after `beforeNextRun` returns true |
| Until 2026-12-01 every day's board is labelled "Puzzle #1" and shares as "#1" | Open the game on any date before launch and read the title |
| Boards are chosen by local date, so players in different time zones see different boards at the same instant | Decide whether to use UTC dates; test with two time zones |
| No pause, and `gameplayStop` is not sent on blur | Check the portal rule for gameplay events on a hidden tab |
| Practice picks a random weekday difficulty with no choice and no label | Add a difficulty label or choice; check with a cold playtest |
| Generation runs up to 2500 solver searches on the main thread when a puzzle starts | Time `dailyPuzzle` on a mid-range phone for 28 days (Friday to Sunday are the slowest) |
| No reduced-motion option, no keyboard play, no separate music control | Add them, or accept and document |
| Sounds and music have not been listened to | Dan listens; replace with Kenney samples if poor |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook is verb-led and names the twist (chain reaction, proved minimum) |
| 0.2 | 1 | Daily, devices and portals stated, but session length and audience are not known and not backed by data |
| 0.3 | 1 | No rivals could be named from the repo; the doc says so and names the hook-check test, but the line asks for names |
| 1.1 | 2 | 1.1 table with timings (0.17 s waves, lock formula), feedback and reward |
| 1.2 | 1 | Solver and trap tests are given; fun is not known yet and Monday boards are mostly greedy-solvable |
| 1.3 | 2 | The choice, the reason for free placement, best strategy, and the admitted lack of risk (unlimited Reset) |
| 1.4 | 2 | 1.4 table with cell size, lock time, shake, tap guard, touch rules; latency unmeasured and said so |
| 1.5 | 2 | Weekday table with bombs, par band and trap flag, bomb number mix, generator fallback, tests |
| 2.1 | 2 | States that no board unlocks, gives the time rows to day 7 and what the meta layer adds (re-scored for #251: still 2) |
| 2.2 | 1 | Replay drivers, grace-day rule and anti-farming rule are exact; first session and runs per session are not known (re-scored for #251: still 1) |
| 2.3 | 2 | 2.3 table with trigger and interval including the rare "Nobody can do better", badges and achievements |
| 2.4 | 2 | 2.4 gives the exact run rule (every second clear, 90 s) and the missing tap after an ad |
| 3.1 | 1 | Load time is not measured (estimate only); the first-input path and teaching devices are exact |
| 3.2 | 2 | Two wireframes from the layout code, priority list, text and tap sizes |
| 3.3 | 2 | 3.3 table of done and not done, including no keyboard play and no reduced motion |
| 3.4 | 2 | 3.4 table; phone not tested and said so; layout test results cited |
| 4.1 | 2 | Brief values, Dark neon rules, how the ring size teaches the blast radius, and a passing visual critique |
| 4.2 | 2 | 4.2 table with wave, pitch and volume figures; unlistened audio stated |
| 4.3 | 2 | Exact share text (now through `Meta.share`), the long-chain clip moment, asset paths and the share fallbacks |
| 5.1 | 2 | Pure sim, seed by date, why determinism matters, why the chain is resolved at once |
| 5.2 | 1 | Bundle measured by hand; load, frame, memory not measured and no frame target |
| 5.3 | 2 | 5.3 table with status and a reason per row |
| 5.4 | 2 | 5.4 table: no pause on blur, exact save shape, blocked storage, unknown age rating |
| 6.1 | 2 | 6.1 defines spark, reach, touch, wave, par, trap board and the units |
| 6.2 | 2 | 6.2 table with actual behaviour per row including no failure state and the date change |
| 6.3 | 1 | Only shared lines; `?playtest=1` is not wired so most measures are manual |
| 6.4 | 2 | Status, date, differences from the log and twelve risks each with a test |

**Total:** 47 of 54 (87%). **Result:** pass. **Gaps to close:** 0.2, 0.3, 1.2, 2.2, 3.1, 5.2 and 6.3 need a hook check, load-time and frame measurements, real players and `attachPlaytest` wired in `src/main.ts`. In the game itself: make Resets count (or limit them) so par means something; add a tap after an ad for portals that require it; fix the "#1" numbering before launch (or hide the number); decide on UTC dates for the daily; add a reduced-motion setting and some keyboard play.
