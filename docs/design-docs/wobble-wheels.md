# Wobble Wheels design doc

- **Folder:** `games/wobble-wheels`
- **Doc type:** as-built (written from the code on 2026-11-27; the game was built first)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/wobble-wheels.md](../games/wobble-wheels.md), original spec [docs/spec-3d-stunt.md](../spec-3d-stunt.md) (and the shared [third-set-games.md](../games/third-set-games.md), whose Wobble Wheels row is from 25 Nov)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game, and nobody has played it in a browser either (status log: "No browser play check recorded"). Every statement about balance comes from the constants in `src/sim.ts` and `src/levels.ts`, the bot tests in `src/bot.test.ts` (all tests of the four third-set games, 97 in 11 files, passed on 2026-11-27) or from ad-hoc scripts run on 2026-11-27 that are not in the repo. Those scripts drive `WobbleSim` headless with a fixed rule for the pointer, for up to 120 simulated seconds, and are named where used ("the policy script"). Where this doc and the status log disagree, the code was trusted; see 6.4. This game does not use `Game` or Pixi: it is three.js with an HTML interface, so some rules differ from the other games.

## 0. Concept

- **Hook (one sentence, verb-led):** Hold your finger down to drive a wobbly buggy over hills, let go in the air to land flat, or keep holding to spin for flip stars.
- **Audience and session:** Not known yet who this is for. Phone first by intent (spec: one finger, 3D side view, 85% of CrazyGames' top 30 work on mobile). A course is about 11 to 17 s for the trivial bot (hold on ground, release in air), so a session of 3 courses is under a minute for a bot; for a person it is not known yet. Played in a portal or itch.io iframe: seven build scripts and `.env` files exist (`.env.poki`, `crazygames`, `gamedistribution`, `itch`, `y8`, `gamemonetize`, `gamepix`), none created on a portal; IDs are blank for GameDistribution, Y8 and GameMonetize. Test that would settle audience and session: a cold playtest of 5 players on a real phone (6.3).
- **Nearest live games and the difference:** No hook check has been done for this game ([research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers the second set only), so nothing below was verified on a portal. (1) Our own Scrapyard Climb (2D driving; the spec says to differ in view, controls and goal); this is 3D with one-finger throttle and an air-spin. (2) Side-view physics car games on Poki and CrazyGames (a genre; the spec cites driving and stunt physics as strong on Poki and no title was checked): the difference as built is the one-button air-control rule. Not known yet whether that is visible from a thumbnail. Test: the 10-minute competitor play from the hook-check "next step" for three stunt-driver games.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Drive | Holds the pointer (or Space) while the wheels touch the ground | Buggy accelerates over hills; camera slides along 6 m ahead; the time and flip pills update | Engine force 900 on the rear wheels until 14 m/s | Distance towards the flag |
| Launch | Reaches a hill crest and leaves the ground | Buggy flies; a `tap` sound only on UI buttons, no engine or air sound | Air time not measured | None |
| Air | Releases to let the buggy self-level for landing, or holds to spin nose up | Released: eases back to level (spring 200, damping 30). Held: torque 1500 spins it | Until the wheels touch | A flip is counted per full turn |
| Land and continue | Lands on the wheels and holds again | Suspension bounce; no landing sound or dust | Instant | Keeps speed |
| Finish | Crosses 160, 200 or 240 m | "Finish!" or "Perfect!" panel with stars, `finish` sound (triangle sweep 520 to 1040 Hz, 0.5 s) | 11 to 17 s for the trivial bot | 1 to 3 stars |
| Crash | Sits upside down for 0.6 s | "Crash!" toast for 0.9 s, `crash` sound, then the same course restarts | 0.6 s plus 0.9 s | None |

### 1.2 Why one loop is fun on its own

Whether holding, releasing and landing is satisfying is not known yet; the game has not been seen running by a person. What the code shows: the throttle is on-off, the air control is on-off, and landing flat is handled by an automatic spring when the finger is up. That makes the course easy: a bot that holds only while the wheels touch the ground finishes all three courses with no crash (`bot.test.ts`; policy script: 11.2 s, 14.3 s and 17.2 s). The test that would settle it: a 2-minute self-play in a browser, then 5 cold players: do they press Replay without being asked?

### 1.3 Choices and risk versus reward

The choices are when to hold on the ground and whether to hold or release in the air. As built, the best strategy is fixed and also easy: hold while the wheels touch, release in the air. It gives 2 of 3 stars on every course with zero skill, because the par times are far looser than the bot's times (par 30, 36 and 44 s against 11.2, 14.3 and 17.2 s; policy script), so the time star is free. The only open star is the flip star, and the risk is a crash (landing upside down for 0.6 s). Whether the flip star can be earned on a real course is not known yet: the only test that counts a flip (`bot.test.ts` "holding in the air spins the buggy and counts a flip") passes because of the fall-through in 6.2, not because of a jump (policy script: holding from the start on Ramp Run counts 463 flips at x = 7 m in 120 s). In a coarse policy sweep (drive, then after leaving the ground at x > 20 m hold in the air for 0.5, 0.8, 1.1 or 1.4 s and release) Warm-up Hills gave 0 flips and finished, and Ramp Run and Big Air crashed in every case, never finishing or counting a flip. A skilled human might do better, so the star is not proven impossible. The real trade-off (speed versus stunt risk) is therefore unverified.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Throttle | Pointer held anywhere outside the buttons, or Space; on the ground it drives, in the air it spins | `src/main.ts` input handlers |
| Engine | 900 force on the two rear wheels; cut off above 14 m/s (`MAX_SPEED`) | `src/sim.ts` |
| Air spin | Torque 1500 about z while held | `AIR_TORQUE` |
| Air self-level | Spring 200, damping 30 when the finger is up and no wheel is touching | `LEVEL_K`, `LEVEL_D` |
| Angular damping | 0.4 | `ANGULAR_DAMPING` |
| Chassis | Mass 150, box 2.0 x 0.6 x 1.2 m; moves in x and y, rotates about z only; gravity 9.82 | `src/sim.ts` |
| Wheels | Radius 0.35 m, suspension stiffness 30, rest length 0.3, friction slip 5; four wheels | `src/sim.ts` |
| Crash rule | Up vector below the horizontal (`up.y < -0.2`) for 0.6 s | `CRASH_AFTER`, `trackCrash()` |
| Flip count | Whole turns of net rotation: `floor(abs(net rotation) / 2 pi)`, so a flip forward then back cancels | `trackRotation()` |
| Step | Fixed 1/60 s with an accumulator; frame time capped at 0.1 s (at most 6 steps per frame) | `src/main.ts`, `STEP` |
| Input to response | Input is read each fixed step, so 0 to 16.7 ms plus one frame; not measured on a device | `src/main.ts` |
| Camera | Perspective, field of view 50 (70 in portrait), follows the buggy 6 m ahead and 3 m up with a 0.1 per frame smoothing that is not scaled by time | `src/render.ts` |
| Hit-stop, shake, forgiveness | None. No coyote time or input buffer; the only forgiveness is the air self-level and the 0.6 s before a crash counts | n/a |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Warm-up Hills | 160 m, par 30 s, flip target 1; three bumps peaking at 2.5, 3 and 1.5 m | `LEVELS[0]` in `src/levels.ts` |
| Ramp Run | 200 m, par 36 s, flip target 1; three ramps peaking at 4, 4.5 and 3 m | `LEVELS[1]` |
| Big Air | 240 m, par 44 s, flip target 2; ramps peaking at 4.5, 4 and 5.5 m | `LEVELS[2]` |
| Stars | 1 for finishing, +1 for time at or under par, +1 for flips at or above the target | `rateRun()` |
| Unlock | A course opens when the one before has at least 1 star | `buildLevelButtons()` in `src/main.ts` |

Variety is three hand-placed courses and one vehicle. What stops one strategy working forever: nothing; hold-on-ground, release-in-air beats every course at every age of the game. The headless policy script found that never touching the pointer finishes Warm-up Hills in 23.1 s (2 stars) and sits still at the start on the other two. There is no difficulty-curve test for this game in [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md); the nearest evidence is the finish-without-crash bot test per course.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Course 1, Warm-up Hills (Play goes straight into it on a new save, `playTarget()` in `src/flow.ts`) | Nothing |
| Minute 5 | Courses 2 and 3, if course 1 and 2 were finished (the bot finishes each in 11 to 17 s) | At least 1 star on the previous course |
| Minute 15 | The same three courses; the only goal left is 3 stars everywhere | Nothing |

Nothing else unlocks. This is a known gap: three courses, one buggy.

### 2.2 Playtime and replay

Expected first session, runs per session and hours to see everything: not known yet. By arithmetic the three courses take 43 s of driving for the trivial bot (11.2 + 14.3 + 17.2), so every course can be seen in under 3 minutes. Replay drivers: the 3-star goal (the flip star), the star display per course, and a saved best-star record. There is no daily course, no random course, no vehicle choice and no ghost. Test: runs per session across 5 players (6.3).

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Distance covered and the running time pill | Driving | Continuous |
| Flips counter increments | Each whole turn in the air | Unknown (see 1.3) |
| Stars panel with a `finish` sound and "Perfect!" at 3 stars | Finishing a course | Once per course, 11 to 17 s for the bot |
| Next course unlocks | 1 star on the previous course | Per course |

There is no per-action feedback beyond the HUD numbers: no landing or air-time sound, no combo and no distance bar. The long-term goal is 3 stars on each course.

### 2.4 Monetisation

Where ads sit: `RunBreaks` (`packages/portal/src/run-breaks.ts`) is asked on the result screen's Next and Replay buttons, never before the first run, at most one break per 2 finished runs and not within 90 s of the last (defaults `every` = 2, `minGapMs` = 90,000). The player triggers it, after seeing the result. After an ad the player lands on the course list for a fresh tap. A crash does not call an ad. No rewarded ads and no purchases. A failed ad never blocks play (stated in the `RunBreaks` comment in `packages/portal/src/run-breaks.ts`; not tested for this game). The itch driver has no ads. Nothing favours paying, and the first ad cannot appear before the second finished run is followed by Next or Replay, at least about 25 s of driving in (the bot's first two courses, 11.2 + 14.3 s). Not decided: the cap per portal.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 1.6 s to the first drawn screen in the 25 Nov display test (Chromium, CPU slowed 4x, 4 Mbit/s, 70 ms latency; 155 KB transferred; [display-test-perf.md](../display-test-perf.md)). One tap on Play starts course 1 on a new save. First reward: the first finish, at least 11 s later for the bot. There is no intermediate reward: no progress bar or distance counter in the HUD (level name, time, flips only).
- What teaches the game (no wall of text): a one-line hint at the bottom, "Hold anywhere to drive. Let go in the air to land.", visible for 5 s at the start of each run (`HINT_SECONDS`, `src/main.ts`), and a title line "Drive the wobbly buggy to the flag." There is no ghost-hand demo (the status log says so). Risk found in the sim: following the hint literally by pressing at once and never letting go fails (6.2).

### 3.2 Screens and hierarchy

Screen list: title (Play), course list, play (HUD, with a hint), crashed (toast over the HUD), result (stars, three buttons). There is no pause screen: the top-right button is labelled "Menu" in `index.html` and leaves the run. All screens are HTML over the three.js canvas.

```
Play screen (HTML over the canvas; CSS px, shown for a 800 x 450 window)
+--------------------------------------------------------------------------------+
| [1. Warm-up Hills]  [ 4.2 s ]  [ Flips 0 ]                       [ Menu 88x88 ] |
|                                                                                |
|                                                                                |
|                          (buggy, side view, camera 6 m ahead)                  |
|                         __o__                                                  |
|     ___.---.____      O|=====|O        ____.-----.___   | flag                 |
|  ___/ sand hill \_____/_______\_______/  hill        \__|                      |
|                                                                                |
| [Sound on 88x88]       Hold anywhere to drive. Let go in the air to land.      |
+--------------------------------------------------------------------------------+
HUD pills at the top (16 to 26 CSS px text), Menu button top right, mute bottom left, hint bottom centre (first 5 s). "Crash!" toast sits at 40% height after a crash.
```

```
End-of-run screen (result panel card, centred)
+--------------------------------------------------------------------------------+
|                                                                                |
|                   +------------------------------------+                       |
|                   |              Finish!               |  "Perfect!" at 3 stars|
|                   |             ★ ★ ☆                  |  stars 40 to 72 px    |
|                   |   Time 11.2 s (par 30 s) ✓         |                       |
|                   |   Flips 0 (target 1) ✗             |                       |
|                   |        [ Next course ]             |  min height 64 to 88px|
|                   |        [ Replay ]                  |                       |
|                   |        [ Course list ]             |                       |
|                   +------------------------------------+                       |
| [Sound on]                                                                     |
+--------------------------------------------------------------------------------+
On the last course "Next course" reads "Course list", so two buttons say the same thing.
```

What the player must read, in priority order: (1) the terrain ahead and the buggy's angle; (2) the time pill; (3) the flips pill; (4) the level name; (5) the hint (first 5 s only). Sizes are CSS px, not design px: buttons are `clamp(64px, 14vh, 88px)` tall, Menu and mute 88 px minimum (`src/ui-style.ts`); HUD text `clamp(16px, 2.6vw, 26px)`, hint `clamp(18px, 2.4vw, 24px)`. At an 800 x 450 window the HUD text is about 21 px and the hint 19 px. The 31 design px rule in [design-system.md](../design-system.md) applies to Pixi games; for this HTML interface the equivalent is not defined. The display test's tap-size and text-size checks pass ([display-test-findings.md](../display-test-findings.md)).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Stars use glyphs (★ and ☆) and time and flips use ticks and crosses (✓ and ✗) as well as text; the crash is a "Crash!" word; the flag has a red banner on a dark pole | The buggy (green `#04764c`, cabin purple `#821698`) against sand terrain relies on lightness; not tested with a simulator |
| Text size | Panel text 18 to 30 CSS px, HUD 16 to 26 CSS px | No text-scale setting; HUD pills shrink on narrow screens |
| Controls | One pointer or Space; M mutes; the mute button reads "Sound on" or "Sound off" and has `aria-pressed` | No remapping; no keyboard pause; no assist for the air-spin timing; the top-right button leaves the run |
| Audio cues | Start, crash, finish and a tap on every button except mute | No engine, landing or air sound; the game is playable muted |
| Motion | No shake or flashing; the camera slides with smoothing | No setting for the camera movement, which is also frame-rate dependent (0.1 per frame) |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Press and hold anywhere outside buttons; `touch-action: none` on the page | No rotate notice: portrait is allowed and widens the field of view from 50 to 70 (`resize()` in `src/render.ts`). Panels use safe-area insets. Layout passed on 800x450, iPad landscape, iPhone 15 and iPhone SE landscape ([display-test-findings.md](../display-test-findings.md)). Real phone feel and frame rate with three.js are not known yet |
| Desktop | Mouse press and hold, or Space | M mutes; no keyboard pause |
| Iframe | Canvas sized to the window with pixel ratio capped at 2 | Not tested at a specific portal iframe size |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy): setting `cosy`, mood `playful`, mode `light`, energy `high`, `hueShift` 15 (`scripts/design/briefs.mjs`). Palette from `src/theme.ts`: peach background `#fed6af`, sand terrain, green buggy `#04764c`, violet cabin accent `#821698`, near-black ink. Fonts Fredoka (display) and Nunito (body). A light, warm sky and a toy-like buggy suit the "wobbly" idea, and the dark flag against the pale background gives the goal a clear mark. The 3D is boxes: a box body, a box cabin, four cylinder wheels, an extruded terrain strip; there is no model art. Hills are one flat colour and the scenery is empty.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Start a course | Camera snaps to the start | `start`: sawtooth sweep 80 to 220 Hz, 0.35 s, volume 0.3 |
| Drive, jump, land | The buggy moves, wheels follow the suspension | None |
| Flip | The Flips pill counts up | None |
| Crash | "Crash!" toast, 0.9 s | `crash`: sawtooth 240 to 40 Hz with noise, 0.5 s, volume 0.45 |
| Finish | Result panel with stars | `finish`: triangle sweep 520 to 1040 Hz, 0.5 s, volume 0.4 |
| Any button except mute | Button press lip | `tap`: square 900 to 700 Hz, 0.05 s, volume 0.25 |

There are no particles, shake or tweens in the game. Audio sources and licences: all effects are synthesised in code (`src/sfx.ts`), no files, nothing to license. Music is generated in code, no files: the `wobbleWheels` preset (major, 120 bpm, energy 0.4, volume 0.19; `packages/core/src/music-presets.ts`), on only while a run is playing and not frozen. Silent on purpose: title, course list, result. Nobody has listened to the mix; loudness is not measured. The mute setting is stored under the key prefix `wobble-wheels:`.

### 4.3 Shareable moments

The built moment is a buggy launching off a ramp against a pale sky. Nothing is built to make a flip look good: no slow-motion, trail or sound. No capture feature. Four static covers exist in `release/itch-covers/` (`wobble-wheels-cover-*.png`); whether a preview video exists was not checked. Not known yet whether any frame is worth sharing, or whether a flip can be done at all (1.3). Test: record a self-play flip in the browser, then ask 5 playtesters which moment they would send to a friend.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

three.js 0.170 for rendering and cannon-es 0.20 (`RaycastVehicle`) for physics; the interface is HTML. It does not use `Game`, Pixi or the shared scenes; it uses `@bg/portal` (`createPortal`, `RunBreaks`), `GameAudio` and `MusicBed` from the Pixi-free `@bg/core/audio` entry, and the theme helpers. The sim is `src/sim.ts` and `src/levels.ts`, with no rendering, run at a fixed 1/60 s step with an accumulator. Terrain is a chain of 1 m boxes (cannon's Heightfield did not collide in a test, per the code comment). Deterministic parts: the sim has no randomness, so the same input gives the same run, which the bot test relies on. Not deterministic: the number of steps per frame depends on frame time (capped at 0.1 s), and the camera smoothing is per frame. Why it matters: determinism is what lets a bot check that each course is finishable without a person.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 1.6 s to first drawn screen (155 KB transferred), simulated low-end phone | `node e2e/perf-report.mjs`, 2026-11-25 ([display-test-perf.md](../display-test-perf.md)) |
| Frame rate | 60 fps (16.7 ms), spec target on a mid-range Android phone | Median 16.7 ms, p95 16.8 ms on the idle first screen only; not measured with the sim and renderer running | same report |
| Bundle size | 918 KB gzip per build (spec: 20 MB for the CrazyGames mobile homepage) | 190 KB gzip (wobble-wheels, the figure in `performance.md`) | `npm run perf:bundle`, 2026-11-25 ([performance.md](../performance.md)) |
| Worst-case entities | 4 wheels, 1 chassis, up to 240 terrain boxes (Big Air, one per metre), 1 extruded terrain mesh | Counts from `addTerrain()` and the levels; physics step cost not profiled | `src/sim.ts` |
| Memory | Not set | Not known yet; test: heap snapshot after 20 course restarts (each restart builds a new `WobbleSim` and terrain mesh) | none |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| One buggy, three courses, stars, side camera, mute, music, sound cues | In | The spec's prototype scope |
| Run-end breaks through `RunBreaks` | In | Added 26 Nov |
| Pause screen | Cut | The top-right button leaves the run instead |
| Ghost-hand teach demo | Cut | One hint line only |
| Vehicle choice, level editor, leaderboards, multiplayer | Cut | Out of spec |
| Fix the fall-through and the hold-from-start failure | Next | See 6.2 |
| Tighten the par times and prove a flip is possible | Next | Time star is free (1.3) |
| Distance or progress indicator in the HUD | Next | No mid-run feedback |
| Browser play check, phone playtest, name check | Next | Status log: not done; name unchecked |

All of it is small enough for one person.

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | A hidden tab freezes the run (`isFrozen`), clears the held input, resets the frame clock and tells the portal `gameplayStop`; nothing shows on return. Window blur clears the held input only. A portal ad freezes the run and mutes audio. No pause screen: a frozen run resumes on return without a prompt, with the pointer up |
| Ad calls | `RunBreaks.beforeNextRun()` on Next and Replay, `runEnded()` on each finish; `gameplayStart` on level start and on tab return, `gameplayStop` on crash, finish, tab hide and the Menu button. No `onPortalMute` handler is passed |
| Saved data (keys, contents) | `wobble-wheels-stars-v1` in `localStorage`: an array of best stars per course. Mute under `wobble-wheels:`. It does not use `game.storage` or the portal save backend, so portals that require SDK saves are not met (not verified whether that matters) |
| Storage blocked | `loadStars` and `saveStars` are in try/catch; stars last for the visit only and the mute lasts for the visit |
| Age rating | Not set or checked. No violence; the buggy crashes without blood; no chat or personal data. There is no page footer privacy line in `index.html` (unlike the Pixi games); a portal may need one |

## 6. Document quality

### 6.1 Glossary and exact names

- **Course / level:** one of `LEVELS` (Warm-up Hills, Ramp Run, Big Air); the code says level, the menu says course.
- **Par:** the finish time in seconds that earns the time star.
- **Flip target:** whole flips that earn the stunt star.
- **Flip:** one whole turn (`2 pi` radians of net rotation) of the chassis about z.
- **Crash:** upside down (`up.y < -0.2`) for 0.6 s; the course restarts after 0.9 s.
- **Grounded:** at least one wheel is in contact with the terrain.
- **Hold:** pointer or Space down; on the ground it is throttle, in the air it is nose-up spin.
- **Policy script:** the ad-hoc headless runs named in the preface.
- **Step:** one fixed 1/60 s physics tick.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | A crash shows "Crash!" for 0.9 s and restarts the same course with the time reset; there is no limit and no penalty. There is no fail state for slow or stuck play |
| Restart mid-run | No restart button. The top-right Menu button goes to the course list (the run is dropped); choosing the course starts it again |
| Tab hidden or ad playing | Run frozen, input cleared; resumes with no prompt or countdown; a crash timer is also frozen |
| Ad fails to load | A failed `RunBreaks` ad never blocks play (comment in `run-breaks.ts`); the player proceeds to the next course or the list |
| Storage blocked or save corrupt | Blocked: stars for this visit only. Corrupt: an array element that is not a number reads as 0, but a number above 3 is kept and `"☆".repeat(3 - stars)` then throws a `RangeError` in `buildLevelButtons`, which would break the course list; a negative number throws the same way. Found by reading `src/main.ts`; not tested |
| Resize or rotate | The renderer resizes at once and the camera field of view changes at the portrait cut-off. Mid-run, nothing pauses |
| Double tap or key mash | A tap is a short hold: a 2-frame tap drives for a moment. Space and the pointer both set `held`; releasing either clears it even if the other is still down. Mashing the result buttons: Next and Replay each await the ad check before starting, so a second press can queue another start (not tested) |
| Soft-lock possible? | Yes, several, all recoverable only through the Menu button. (1) Continuous hold from the first frame on Warm-up Hills: the buggy sinks through the terrain at about x = 6 m and falls without end (below y = -12 m at 4.8 s, still falling at 8 s); no crash triggers, no restart happens, the Flips pill counts up. Cause not investigated; the terrain boxes are 1 m thick and the buggy spawns 1.5 m above the ground. (2) Continuous hold from 1 s or 2 s ends in a crash at x about 95 m (7.4 to 7.8 s) at the first big hill, then restarts, so following the hint literally never finishes. (3) Not touching the pointer on Ramp Run or Big Air leaves the buggy at x about 1 m forever. (4) Resting on its nose between the upside-down and upright thresholds is possible in principle; not tested |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Course 1 finished on the first try | At least 3 of 5 new players finish Warm-up Hills within 3 attempts | Cold playtest on a real phone ([game-quality-framework.md](../game-quality-framework.md) Stage 3); not run yet |
| Second run | At least 3 of 5 press Replay or Next after the first finish | Same playtest |
| Flip star possible | A human or bot earns a flip star on each course | A recorded human run, or a bot with air timing; not shown yet |
| Time star is not free | A trivial hold-on-ground bot misses par on at least Big Air | `bot.test.ts` plus a par check: fails now (bot 17.2 s against par 44 s) |
| No fall-through | 0 runs below y = -12 m in 1,000 randomised pointer scripts | A headless fuzz; not written |
| Load | Under 5 s | Display test, 1.6 s |
| Frame rate on a phone | Median 16.7 ms during a run | Chrome trace on a real Android phone; not done |

### 6.4 Status, risks and open questions

Doc type: as-built, 2026-11-27. Differences from the status log, trusted from the code: (a) the log calls the top-right button "Pause"; in the code it is labelled "Menu" and leaves the run. (b) The log says the stunt star is part of the three-star system and that bot tests show levels are beatable; the tests show only that a throttle-on-ground bot finishes with 2 stars, and the only flip test passes through the fall-through. (c) The log's hold-and-release description of the air control omits that holding from the first frame fails (6.2). (d) The log says no `@bg/core` dependency is declared in `package.json`; confirmed.

| Risk or question | Test that would answer it |
|---|---|
| Holding from the first frame sinks the buggy through the terrain and nothing ends the run | Fix and add a fuzz test of random pointer scripts; add a fall-out-of-world crash |
| Following the hint literally (hold, never release) crashes at the first big hill | Playtest: how many first-time players hold continuously? Fix: reword the hint or make the air spin opt-in |
| The time star is free (bot 11.2 to 17.2 s against par 30 to 44 s), so most players start at 2 stars | Retune par to about 1.3x the bot's time and re-run the star check |
| The flip star is unproven: no run in a coarse sweep earned one, and the flip test counts the fall-through | A recorded human run, or a bot with timed air control that lands a flip |
| No pause, no restart; the top-right button leaves the run | Add a pause card; check in playtest |
| Never touching the pointer finishes Warm-up Hills with 2 stars | Accept for course 1 or add an idle prompt |
| Not browser-tested at all; frame rate during play is unmeasured | Open it in a browser and trace on a phone |
| A corrupt star value above 3 breaks the course list | Write `[5,0,0]` into storage and reload |
| No landing, air or engine feedback, and no progress bar | Playtest: do players know they are making progress? |
| Name not checked on portals; GameDistribution, Y8 and GameMonetize IDs blank | Check each portal's search before creating the game |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | One verb-led sentence names the hold, release and spin twist |
| 0.2 | 1 | Phone-first intent, builds and iframes stated, but the audience and session length are "not known yet" |
| 0.3 | 1 | Names Scrapyard Climb and a genre, states the difference, but no hook check and no live game verified |
| 1.1 | 2 | Loop table with force, sounds, durations and results per step including the crash |
| 1.2 | 1 | States what the code shows and names the test, but the fun is unmeasured and the bot finds it easy |
| 1.3 | 2 | States the fixed best strategy, why the time star is free, and that the flip star is unproven |
| 1.4 | 2 | Table with forces, damping, step, crash rule, flip rule, camera smoothing and the absence of forgiveness windows; input latency marked unmeasured |
| 1.5 | 1 | Three-course table with hill heights and par, but variety is thin and no difficulty-curve test exists to link |
| 2.1 | 1 | Table is honest that nothing else unlocks, but there is little to describe |
| 2.2 | 1 | Arithmetic and replay drivers given; first session and runs per session are "not known yet" |
| 2.3 | 2 | Reward table with intervals and the missing per-action feedback stated |
| 2.4 | 2 | RunBreaks cadence, trigger, no ad on crash, failed-ad handling and open cap question |
| 3.1 | 2 | Load 1.6 s, one tap, first reward at 11 s or more, hint timing, and the hint's failure case |
| 3.2 | 2 | Two ASCII wireframes with positions, priority list, sizes in CSS px and the duplicate button |
| 3.3 | 2 | Table with what is done and not, including no pause, no remap and frame-dependent camera |
| 3.4 | 1 | Devices and the no-rotate-notice decision given, but real-phone feel and iframe sizes are unknown |
| 4.1 | 1 | Brief and palette tied to the idea, but the art is boxes and the scenery is empty |
| 4.2 | 2 | Per-action table with sound specs, the absent juice stated, sources and silence |
| 4.3 | 1 | Names one moment but says a flip may be impossible and cover and video status is unchecked |
| 5.1 | 2 | Engines, which shared parts are used, terrain approach and exactly what is deterministic |
| 5.2 | 1 | Load, idle frame and bundle measured; in-play frame time, physics cost and memory are not |
| 5.3 | 2 | In, cut and next with reasons |
| 5.4 | 2 | Pause, ad, save key, blocked storage and age rating with actual behaviour, including the missing footer |
| 6.1 | 2 | Glossary with exact names and the code-versus-menu naming, banned-word scan clean |
| 6.2 | 2 | Full edge-case table with four soft-locks and the corrupt-save throw |
| 6.3 | 1 | Pass lines given, including three that currently fail, but no player measurement exists |
| 6.4 | 2 | Doc type, date, four differences from the log, ten risks each with a test |

**Total:** 43 of 54 (80%). **Result:** pass. **Gaps to close:** 0.2, 0.3, 1.2, 1.5, 2.1, 2.2, 3.4, 4.1, 4.3, 5.2 and 6.3 are 1s because no real player, hook check or in-play measurement exists: run the 5-player cold playtest on a real phone, a 3-game hook check, a physics and frame trace during a run, and open the game in a browser at all. The game itself should change: (1) fix the fall-through and the hold-from-the-first-frame failure, and add a fall-out-of-world crash plus a fuzz test; (2) tighten par to about 1.3x the bot and prove a flip star can be earned, with air and landing feedback; (3) add a real pause card, a progress indicator, a privacy footer, and validate saved star values.
