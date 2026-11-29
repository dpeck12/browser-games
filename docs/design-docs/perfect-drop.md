# Perfect Drop design doc

- **Folder:** `games/perfect-drop`
- **Doc type:** as-built (written from the code on 2026-11-27; the game was built first)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/perfect-drop.md](../games/perfect-drop.md) (and the shared [third-set-games.md](../games/third-set-games.md), whose Perfect Drop row is from 25 Nov and out of date)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game. Every balance statement below comes from the three persona bots in `src/sim/persona.ts` or from arithmetic on `TUNING` in `src/sim/stack.ts`. The status log already scores the hook as the weakest line (a stack clone).

## 0. Concept

- **Hook (one sentence, verb-led):** Tap to drop a swinging block onto a growing tower, where every block is a little narrower than the last, so even a flawless player runs out of tower at 133 blocks.
- **Audience and session:** Players of one-tap arcade games, phone first. Landscape only (`orientation: "landscape"` in `src/main.ts`; an upright touch device shows a rotate notice and pauses). A run is 2 to 10 blocks for the novice bot (test band in `src/sim/persona.test.ts`), so about 10 to 40 s; a flawless run is at most 133 blocks. Played on itch.io first, in the browser (comment in `src/main.ts`). Real device mix and session length: not known yet; the test is five cold playtests (`?playtest=1` is not wired into this game, see 6.4).
- **Nearest live games and the difference:** From general knowledge, not from a portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set). Stack (Ketchapp) and the many "stack tower" browser clones: a block swings, tap to drop, the overhang is cut off. Differences here: every block, even a perfect one, loses 3 px of width (`taper`), so there is a hard ceiling; and there is a perfect streak counter. Stack-style games often give width back after a perfect streak; this one never does. That is thin. The hook check against live portal games has not been run; it would settle how crowded this space is.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Watch | Nothing; waits for the sweeping block to line up | A block sweeps left and right above the tower, with a faint guide line down from the tower top centre | One crossing takes about 2.5 s at the start (arithmetic: (1040 - 400) / 260 px/s), faster later | None |
| 2. Drop | Taps, clicks, or presses Space or Enter | Block falls onto the tower; camera follows after 13.8 blocks | Instant on input (sim applies it in the same frame) | Score +1 per block |
| 3. Result: perfect | Drop within 6 px of the block below | Particle burst (22), shake 0.25, text "N perfect in a row" from the 2nd in a row, "perfect" sample | Same frame | Score +2 total, streak +1 |
| 3. Result: cut | Drop with overlap but off by more than 6 px | The overhang falls away spinning, shake 0.12, "drop" sample | Same frame | Score +1, streak resets, tower narrows by the overhang plus 3 px |
| 3. Result: miss | No overlap, or an overlap that would leave 3 px or less | The block falls off the tower, shake 0.6, "miss" sample, 0.6 s pause | 0.6 s (`missPause`) | None; the run ends |
| 4. Next block | Nothing | A new block enters from the edge it was heading away from | At once | None |

A full watch-and-drop is about 1.2 s to 2.5 s for a person (the block must travel to the aligned point); the exact figure is not measured.

### 1.2 Why one loop is fun on its own

Intent: a one-second timing test with a visible, immediate result and a score that only goes up. There is no meta to wrap around it; progress is a best score. Evidence is bots only: `src/sim/persona.test.ts` asserts, over 30 seeds, that skill separates the personas (expert height above average above novice), that the novice median is 2 to 10 blocks (a quick retry), and that the expert reaches 15 blocks or more on at least 5 of the 30 seeds. Those tests prove skill matters and that a first run is short. They do not prove the loop is enjoyable or that anyone retries. Test that would settle it: two minutes of self-play, then five cold playtests counting how many play a second run.

### 1.3 Choices and risk versus reward

- **When to drop (the only input).** Wait for the perfect alignment, or drop early and accept a cut. A cut costs width, so it makes the next drops harder; there is no card, power-up or alternate route.
- **Risk versus reward is thin.** A perfect drop gains +1 score over a cut and keeps the full width (minus 3 px). A cut near the window (offset 7 to 20 px) loses only that offset in width. The tower is not penalised heavily for being slightly off, so the incentive to hit the 6 px window is small. This is a design weakness (see 6.4).
- **Best strategy:** drop only when the sweeping block is within 6 px of the block below, every time. It is the only strategy that scales, and it is the intended one. It stops being reliable as the sweep speeds up (see 1.5). There is no second strategy; the game is a single timing skill.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Drop input | Tap or click anywhere, Space, Enter | `update()` in `src/play.ts` |
| Sweep step | Fixed 60 Hz (`FixedStep`), frame time clamped to 0.1 s | `src/play.ts`; `src/sim/rate.test.ts` checks the same position after 3 s at 30, 60, 144 and 240 Hz, within one step |
| Input to response | Drop is applied the same frame as the input; the block position it uses is the last fixed step, so up to 16.7 ms old | `dropBlock` in `src/play.ts` |
| Perfect window | 6 px each side of the block below (12 px wide) | `TUNING.perfectTol` in `src/sim/stack.ts` |
| Start grace | Drops are refused for the first 0.15 s of a run, so the tap on Play is never a drop | `TUNING.startGrace`, `canDrop` |
| Input buffer, coyote time | None | not in code |
| Field | x 120 to 1160 design units; first block 400 wide (x 440 to 840); block height 26 | `TUNING`, `BLOCK_H` in `src/play.ts` |
| Taper | 3 px of width lost per placed block, perfect or not | `TUNING.taper` |
| Shake | `Shake(14, 0.01, 1.8)`; perfect 0.25, cut 0.12, miss 0.6; scaled to 0 under `prefers-reduced-motion` | `src/play.ts` |
| Fall of the cut piece | Gravity 2200 px/s squared, spin 1.5 rad/s, sideways 60 px/s | `src/play.ts` |
| Pause | Esc or P; tap, Space or Enter resumes; tab hidden pauses | `update()`, `onVisibility` |
| Hit-stop | None | not in code |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Block 0 to 51 | Sweep speed 260 px/s plus 9 px/s per block placed | `sweepSpeed` in `src/sim/stack.ts` |
| Block 51 onward | Sweep speed capped at 720 px/s (reached at block 51, since (720 - 260) / 9 = 51.1). At 60 Hz a step moves 12 px, as wide as the whole 12 px perfect window | `TUNING.sweepMax`, `perfectTol` |
| Every block | Width falls 3 px per block, 400 px start; at block 133 the width is 1 px and the next block is always a miss (400 / 3 = 133.3) | `TUNING.taper`, `drop()` |
| Colour | Seven theme colours cycle per layer; nothing else varies | `PALETTE` in `src/play.ts` |
| What stops one strategy | Nothing needs to: there is one strategy and the speed cap and taper end it | `stack.ts` |

There is no difficulty-curve test for this game ([difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md) covers only the second set). Not known yet: how far a human gets at the 720 px/s cap. Test: run `PERSONA_REPORT=1` in the persona test and read the three medians, then a playtest.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | The whole game: one endless mode | Nothing; there are no unlocks |
| Minute 5 | The same game, a saved best score | Nothing |
| Minute 15 | The same game; speed has plateaued at block 51 | Nothing |
| Day 2 onwards | A daily tower (same start for everyone that date), a day streak with earned grace days, five achievements | Playing on consecutive days; counters (`src/meta.ts`, `Meta` in `packages/core/src/meta.ts`) |

New things a player meets over time: faster sweeps up to block 51, narrower blocks, and the camera scroll at 14 blocks. One extra mode (the daily tower), no shop, no levels.

### 2.2 Playtime and replay

- First session: not known yet. A novice bot run is 2 to 10 blocks; at about 2 s a block that is 4 to 20 s of play (arithmetic), so a ten-minute session needs dozens of retries. The status log notes the replay pull rests only on the best score.
- Replay drivers: one best score (`best`) and the "New best!" line. Since 27 Nov (#249, reference integration of the shared meta system): a daily tower seeded by date (`seedFor` in `src/meta.ts`; the seed sets the start position and sweep direction, so it is a shared starting point, not a different tower), a day streak (grace day earned every 7 days, max 2), five achievements (5 and 10 perfect in a row, a 25-block tower, 200 blocks, 7 dailies), and a plain-text share string copied from the daily end screen. Normal runs stay random-seeded. Nothing is lost on a missed day except the streak count; no timers, no notifications. Whether any of it brings players back is not known yet; test: cold playtest, count players who open a second day.
- Hours to see everything: a flawless 133-block run takes about 133 drops; one can see the full speed range in about 100 s. How many players get past block 15 is not known yet (expert persona only).

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Drop sample, score tick | Each drop | About every 1.2 to 2.5 s |
| Perfect burst, shake, "perfect" sample, +1 extra | Perfect drop | Every perfect |
| "N perfect in a row" text | 2 or more perfects in a row | Per streak step |
| "New best!" | Score above the saved best at run end | Once per run at most |
| Achievement line on the end screen | A counter reaches its target | At most a few per session |
| Daily best, streak line | Finishing a daily tower; first run of a new day | Once a day |
| Long-term | Best score, streak, achievements | Per run, per day |

### 2.4 Monetisation

Itch build: no ads (`ItchDriver.hasAds = false`, `packages/portal/src/itch.ts`) and no purchases. Portal builds: there is none wired. This game has no `RunBreaks` and no `commercialBreak` call (status log; confirmed in `src/play.ts`), so a portal build would show no ads at all. `portal.gameplayStart` and `gameplayStop` bracket each run. No rewarded ads, nothing for sale, so nothing favours paying. If portal revenue is wanted, a break before "Retry" on every 2nd run would need adding.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 1.6 s measured, the lowest of 16 games, on a phone profile with the CPU slowed 4x, 4 Mbit/s and 70 ms latency ([display-test-perf.md](../display-test-perf.md), 2026-11-25, 244 KB transferred, frame median 16.7 ms, p95 16.8 ms). It predates the juice and music commits of 26 Nov. One tap on Play starts the sweep at once; a drop is accepted after 0.15 s. First reward: the first drop, which scores at least 1 point and plays a sample, within about one sweep (up to about 2.5 s).
- What teaches the game (no wall of text): the title reads two lines ("Drop each block onto the one below." / "A perfect drop scores a bonus and cuts nothing. Every block shrinks a little."). On a fresh save a ghost hand taps at (640, 430) with the label "Tap to drop the block" and a Skip button at top left; the first real drop completes it. Afterwards the hint "Tap to drop the block" shows until the first drop. Whether a stranger understands the perfect window from this: no evidence yet.

### 3.2 Screens and hierarchy

Screens: title (rules, Play), play (HUD), paused ("Paused / Tap to resume"), falling (0.6 s, no input), end of run ("Missed!" with Retry and Menu). Positions are design units at 1280 x 720 (`buildHud` and `showOverlay` in `src/play.ts`).

```
Play screen (1280 x 720)
+----------------------------------------------------------------+
| Best 12                    [ 27 ]                     [mute]   |
| [Skip] (demo only)       score (64 px)                 (88x88) |
|                         "3 perfect in a row"  (y 112)          |
|                  [=== sweeping block ===]  (y ~124)            |
|                              :  <- faint guide line            |
|                  "Tap to drop the block" (y 215, until 1st drop)|
|                                                                |
|                       [ block 4 ]                              |
|                      [  block 3   ]                            |
|                     [   block 2     ]                          |
|                    [    block 1       ]                        |
|                  [      base 400 wide     ]  (y 620)           |
+----------------------------------------------------------------+
Blocks are 26 high with colours cycling through seven. After
14 blocks the camera scrolls so the top block stays in view.
```

```
End-of-run screen
+----------------------------------------------------------------+
|     +----------------------------------------------------+     |
|     |                    MISSED!   (y 160)               |     |
|     |         Score 27  .  Best 31      (y 290)          |     |
|     |         14 blocks . 9 perfect                      |     |
|     |         New best!  (only if true)                  |     |
|     |                                                    |     |
|     |        [ Retry ]            [ Menu ]  (y 470)      |     |
|     +----------------------------------------------------+     |
+----------------------------------------------------------------+
Panel x 50 to 1230, y 60 to 600; Retry at x 470, Menu at x 810.
Buttons ignore input for the first 0.6 s.
```

(Numbers shown are example text, not results.) The end heading is always "Missed!" because the only way a run ends is a miss, so the code's other heading "Tower done" is never shown.

What the player must read, in priority order: 1) where the sweeping block is relative to the tower top (block, guide line), 2) the score, 3) the streak text, 4) best. Text sizes come from `theme.scale`: no readable text under 31 design units ([design-system.md](../design-system.md)). The display test reports tap-size, safe-area, text-size and off-screen all "ok" for this game on four device sizes ([display-test-findings.md](../display-test-findings.md), 2026-11-26), on the title and the first play screen only.

**Probable layout flaw, from reading the code, not seen on a screen:** the game uses `fit: "expand"` (the view widens on screens wider than 16:9, `viewWidth` up to 21:9), but the tower, the sweep field (x 120 to 1160), the score and the overlay dim are drawn at fixed design x (640 centre, 1280 wide) with no offset for `viewWidth`. On an iPhone 15 landscape (852 x 393, view about 1561 units wide) the play area would sit about 140 units left of centre and the overlay dim would end 281 units short of the right edge. Test: a screenshot at 852 x 393 and 1280 x 720 side by side.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Success and failure are told by effects as well as colour: perfect gives a burst and streak text, a miss gives a falling block and the end screen; the block is judged by position, not colour | No colour-blind palette check; block colours cycle through seven theme colours with no meaning attached |
| Text size | Nothing below 31 design units | No text-scale option |
| Controls | Tap, click, Space or Enter; one input only, so no remapping is needed | No hold alternative, no adjustable timing, no slow mode |
| Audio cues | Mute button and `M`; the perfect, cut and miss results all have visual twins; nothing needs sound | No caption of audio; samples cannot be turned down separately |
| Motion | `prefers-reduced-motion` sets shake to 0 (`src/play.ts`) | Particles, the camera scroll and the moving block cannot be switched off; the block itself must move, so a slow-speed option is not offered |

Gap to close: a game-side slow sweep or wider window option for players who cannot time a 12 px window, and a visible "reduced motion" note in settings (there is no settings screen).

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Tap anywhere to drop | Landscape only; portrait blocks play and pauses. Real phone: not tested. See 3.2 for the probable off-centre issue on wide phones |
| Desktop | Click, Space, Enter; Esc or P pauses | A click on the mute button is not a drop |
| Tablet | Tap | Narrower than 16:9 fits the full design width |
| Portal iframe | Same as desktop | Scaled by `expandFit` up to 21:9 (`packages/core/src/scale.ts`) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting space, mood playful, mode dark, energy high, materials glow, gold, crystal, grass, art direction **Dark neon** (#267), hue shift 60 and action shift 60. This moves it out of the dark-purple cluster (`docs/feel-profiles.md`). Resulting theme (`src/theme.ts`): background `#170216` (near-black magenta), primary `#93de04` (lime), secondary `#441b42`, accent `#d0c9ff`, danger `#ff645f`; fonts Chakra Petch 700 for headings and Nunito 600 for body. Blocks are neon outlines with a dim tint and a halo, cycling through seven theme material colours chosen to stay apart on near-black (`PALETTE` in `src/play.ts`, drawn with `artRect`); cut-off slices are the same outline shapes tumbling away. The floor is a faint line grid with scanlines. The base block is the secondary colour. The shapes (flat bars) match the mechanic: width is the only resource, and it is what the eye reads. Text stays at 31 units or more and buttons at 88; layout, rules and first-minute flow are unchanged.

Visual critique (`node scripts/design/critique-shots.mjs perfect-drop`, 29 Nov 2026, rubric in `docs/visual-quality-rubric.md`): hierarchy 2, depth 3, cohesion 3, thumbnail 2, total 10 of 12. Scored by the agent that drew the art, because no second agent was available. Screenshots and `critique.md` are kept in `test-results/critique/perfect-drop/` (not committed). Phone-size check at 852 x 393 and 315 x 250 done; text 31 units or more and 88 unit buttons come from the unchanged type scale and `Button`.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Perfect drop | 22 particles (accent, text, block colour), shake 0.25, streak text pops (scale 1.4) | Kenney sample `perfect.ogg` at volume 0.6, synth `coin` if it fails to load |
| Cut drop | Overhang falls and spins; shake 0.12 | `drop.ogg` at 0.5, synth `click` fallback |
| Miss | Block falls off, shake 0.6, 0.6 s pause | `miss.ogg` at 0.6, synth `lose` fallback |
| Run start | Sweep starts at once | Music starts |
| Pause or ad | Overlay; music fades | Music fades out in 1 s |

Audio sources and licences: three recorded effects in `games/perfect-drop/public/sfx/` (`drop.ogg`, `miss.ogg`, `perfect.ogg`), described in code comments as Kenney Interface Sounds (CC0). **No licence or credits file ships in the game folder** (audit item R3, [audit-2026-11-25.md](../audit-2026-11-25.md)); the source is unverified from the repo. Music is the shared procedural `perfectDrop` preset (A major pentatonic, 102 bpm, `packages/core/src/music-presets.ts`), synthesised in code. Mute persists. No one has listened to the sounds or music on a speaker.

### 4.3 Shareable moments

Intended: a long perfect streak with bursts, and a tall tower scrolling past the top of the screen. Covers exist in `release/itch-covers/` in four sizes (`perfect-drop-cover-16x9-1280x720.png`, `1x1-1080x1080`, `2x3-1080x1620`, `630x500`, seen in a directory listing on 2026-11-27; the status log's "no covers" is out of date). Whether they show the taper twist: not looked at. No GIF cover or preview video exists for this game. Test: capture a `?autopilot` run (dev build only) and check the tower view at 30 blocks.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

Pixi 2D drawing with Graphics only (no sprites), using `packages/core` (`Game`, `GameAudio`, `FixedStep`, `MuteButton`, `MusicBed`, `TeachOverlay`, `Particles`, `Shake`, theme helpers) and `createPortal`. No physics engine: the tower is rectangles, and the cut-off pieces are drawn with hand-written gravity. The sim (`src/sim/stack.ts`) has no rendering code and is deterministic for a seed and a sequence of drops (test "deterministic"), with the sweep on a fixed 60 Hz step, so the sweep is the same at 30, 60, 144 and 240 Hz (`src/sim/rate.test.ts`). This matters because the whole game is a timing test and it must not change on a 144 Hz phone.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 1.6 s (throttled phone profile) | `e2e/perf-report.mjs`, [display-test-perf.md](../display-test-perf.md), 2026-11-25 |
| Frame rate | 60 fps; the same sweep at 30 to 240 Hz | Median frame 16.7 ms, p95 16.8 ms on the idle first screen. Not measured during play | `e2e/perf.spec.ts` (idle screen only); `src/sim/rate.test.ts` for the sim |
| Bundle size | Under 918 KB gzip ([performance.md](../performance.md)) | Display-test build JS: 845,144 bytes raw, 235,581 bytes gzip (`gzip -c`, 2026-11-27, `games/perfect-drop/dist-display/assets`). The itch build was not measured separately | `gzip -c` on the built file |
| Memory | Not set | Not measured | none |
| Worst-case entities | Not set | 133 blocks maximum (arithmetic); `drawTower` skips blocks off screen; particles capped at 300; cut-off pieces removed below y 800 | `src/play.ts` |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| One endless mode, title, pause, end screen, best score, perfect streak, teach demo, juice, mute, music | In | Built (status log, code) |
| Persona harness, rate test | In | Built; `PERSONA_REPORT=1` prints the medians |
| Run-end ad break on portal builds | Cut so far | Not wired; itch needs none |
| `?playtest=1` log | Cut so far | Only 5 other games have `attachPlaytest` in `main.ts`; needed for G1 |
| Phone test | Next, needs a person | Never tested on a device |
| Width regrow after a perfect streak, modes | Not planned | One could add them to fix the thin hook, but nothing is scoped |
| Itch page, build and upload | Next | `build:itch` exists; no `release/perfect-drop-itch-*` zip was found on 2026-11-27 |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden and wrong orientation pause a playing run; window blur alone does not. An ad sets `game.paused` and mutes audio (`src/main.ts`). Resume needs a tap, Space or Enter with no delay |
| Ad calls | None for breaks. `gameplayStart` and `gameplayStop` around each run, and on pause and resume |
| Saved data (keys, contents) | `perfect-drop:best` (number), `perfect-drop:taught:first-drop` (boolean), `perfect-drop:muted` (`SafeStorage`, `packages/core/src/storage.ts`) |
| Storage blocked | Falls back to memory for the session; the best score is lost on reload; no message |
| Age rating | Not recorded for this game. Abstract blocks, no violence or text input; to be set on the portal form |

## 6. Document quality

### 6.1 Glossary and exact names

- **Block:** a rectangle of width `right - left`. **Base:** the first block, 400 px wide, not dropped.
- **Sweeping block:** the block moving above the tower; its width equals the top block's width.
- **Perfect:** a drop whose centre is within `perfectTol` 6 px of the top block's centre. **Cut:** an overlap that is not perfect. **Miss:** no overlap, or a kept width of 3 px or less.
- **Streak:** perfects in a row. **Taper:** the 3 px of width lost per block.
- **Score:** 1 per block, 2 for a perfect. **Design units:** the 1280 x 720 canvas.
- **Persona:** a test bot with a reaction delay (`novice`, `average`, `expert`).

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | A miss sets the run over, the block falls for 0.6 s, then "Missed!" with score, best, blocks and perfects; best is saved if beaten; buttons accept input after 0.6 s |
| Restart mid-run | No restart control during play. Esc or P pauses, and pause offers only resume. A run ends by a miss or by reloading the page (that run's score is lost) |
| Tab hidden or ad playing | Hidden tab pauses and music stops; an ad sets `game.paused`. The pause screen waits for a tap |
| Ad fails to load | Not applicable: no ads are called |
| Storage blocked or save corrupt | Blocked: memory only. A corrupt `best` of the wrong type is replaced by 0 (`SafeStorage.get` type check) |
| Resize or rotate | The mute button is re-placed; the HUD, tower and overlay are fixed at design x, so they do not follow `viewWidth` (see 3.2). Portrait on touch pauses the run |
| Double tap or key mash | After a drop the next block starts at the field edge and `canDrop` is true at once (the 0.15 s grace applies only at run start), so a second tap right after a drop usually drops that block at the far edge with no overlap, which is a miss and ends the run. No input buffer or cooldown exists |
| Soft-lock possible? | No found one: every state has a drop, and a run always ends by a miss at the latest at block 134. Not covered: the camera and block drawing at hundreds of blocks (not reachable) |

### 6.3 Success measures

These are proposed pass lines from the Stage 3 table in [game-quality-framework.md](../game-quality-framework.md), not results.

| Measure | Pass line | How measured |
|---|---|---|
| Started without help | 4 of 5 testers | Cold playtest; needs `?playtest=1`, not wired in this game |
| Second run | 3 of 5 testers play 2 or more runs | Same |
| Median session | 8 min or more | `sessionMs` in the playtest log |
| First fun moment | Under 10 s from first input to first drop | Needs measuring |
| Bot balance (existing) | Novice median 2 to 10 blocks; expert 15 blocks or more on 5 of 30 seeds; expert above average above novice | `src/sim/persona.test.ts` (30 seeds; not re-run for this doc) |
| Fairness at the speed cap | Median human run passes block 20 | Playtest log |

### 6.4 Status, risks and open questions

| Risk or question | Test that would answer it |
|---|---|
| The hook is a stack clone (status log); differences are the taper and a streak counter that gives only +1 | Hook check against live portal games; a cold playtest asking "what is different from Stack" |
| Perfect gains only +1 score and nothing else, and cuts only lose the overhang, so the incentive to hit the 6 px window is weak | Bot test comparing a perfect-only persona with a "close enough" persona for score and height |
| At 720 px/s (block 51 onward) one 60 Hz step equals the 12 px perfect window, so perfect becomes luck for most people | `PERSONA_REPORT=1`; playtest height distribution |
| A quick double tap ends the run (next block starts at the edge, no buffer) | Phone test; add a short input lock after a drop |
| The play area is probably off-centre on screens wider than 16:9 (3.2) | Screenshot at 852 x 393 |
| No restart during a run, no touch pause button (only tab hidden) | Phone test; decide whether a pause button is needed |
| No ads on portal builds, so no revenue there | Decide after the itch result; add `RunBreaks` |
| The sound files claim CC0 Kenney with no licence file in the folder (audit R3) | Add `CREDITS.md`, as Merge Dock has |
| "Tower done" heading is never shown (dead code) | Remove it or add a real tower-complete end at block 133 |
| `?playtest=1` is not wired | Add `attachPlaytest`; run `e2e/playtest.spec.ts` |
| Sound and music never heard | Listen on a phone speaker |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook sentence is verb-led and names the twist: every block narrower, ceiling at 133 blocks |
| 0.2 | 1 | Landscape, run length and platform stated; device mix and real session length are "not known yet" |
| 0.3 | 1 | Names Stack and its clones from memory and states the difference is thin, but no hook check exists |
| 1.1 | 2 | The loop table has timings, constants and feedback for watch, drop, three results, and next block |
| 1.2 | 1 | Names the persona assertions and the playtest, but no evidence the loop is fun |
| 1.3 | 1 | Single choice and strategy stated, and the thin risk-reward is admitted, but there is no alternative strategy to test |
| 1.4 | 2 | The feel table gives window, grace, taper, step, shake values, and says buffer and hit-stop are absent |
| 1.5 | 1 | The ramp table is exact but there is no curve test and the human result at the speed cap is unknown |
| 2.1 | 1 | Honest "nothing unlocks" table; no depth arc to score against |
| 2.2 | 1 | Replay drivers named; first-session length not known yet |
| 2.3 | 1 | Table gives triggers; the long-term goal is only a best score and intervals are approximate |
| 2.4 | 2 | No ads on itch, none wired for portals (stated), no purchases, and what to add if wanted |
| 3.1 | 2 | Load 1.6 s measured with source, first input and first reward timed, and teach steps exact |
| 3.2 | 2 | Both wireframes follow `buildHud` coordinates; priority list given; probable layout flaw recorded |
| 3.3 | 2 | The table lists real gaps (no slow mode, no palette check) and a fix line |
| 3.4 | 2 | Device table covers phone, desktop, tablet, iframe, with the real-phone test marked missing |
| 4.1 | 2 | Brief and colours from `src/theme.ts`, the Dark neon rules and a passing visual critique that shows the look on screen |
| 4.2 | 2 | Five actions with visual and audio feedback, sources, the missing licence file, and "never listened" |
| 4.3 | 1 | Two moments named and covers listed, but no clip or GIF exists and covers were not judged |
| 5.1 | 2 | Renderer, no physics, fixed step, determinism and why it matters for a timing game |
| 5.2 | 2 | Load, frame time, bundle and entity limits given with measured values and scripts; memory stated as unmeasured |
| 5.3 | 2 | Table of in, cut and next with a reason on each line |
| 5.4 | 2 | Pause, ads, save keys, blocked storage and age rating answered; rating unset is stated |
| 6.1 | 2 | The glossary defines block, perfect, cut, miss, streak, taper, score; banned-word scan clean |
| 6.2 | 2 | Eight situations with real behaviour, including the double-tap run ender and the layout |
| 6.3 | 1 | Pass lines come from the framework and the persona tests, but nothing can be measured because `?playtest=1` is missing |
| 6.4 | 2 | As-built status and date given, eleven risks, each with a test |

**Total:** 44 of 54 (81%). **Result:** pass. **Gaps to close:** 0.2, 0.3 (audience and hook check); 1.2 (cold playtest); 1.3 (a weak risk-reward means a design change, not a doc fix); 1.5 (persona report and speed-cap playtest); 2.1 to 2.3 (nothing unlocks, so the doc cannot score higher until the game gains a driver); 4.1, 4.3 (record a clip, check covers); 6.3 (wire `attachPlaytest`). Game changes: a short input lock after a drop, centre the play area for `viewWidth`, width regrow or another perfect reward, a restart or pause button for touch, ad breaks on portal builds, a licence file for the sounds, and the playtest hook.
