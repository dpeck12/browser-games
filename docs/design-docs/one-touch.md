# Gust design doc

- **Folder:** `games/one-touch` (in-game title and game id are Gust / `gust`)
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/one-touch.md](../games/one-touch.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it. No real player has played this game yet, so nothing below is playtest evidence.

## 0. Concept

- **Hook (one sentence, verb-led):** Hold to rise and let go to fall as a kite that thread gaps, gusts and spinning bars at a fixed speed, so the only thing you control is your height.
- **Audience and session:** Phone (landscape only) and desktop players of one-button skill games, aimed first at Poki (status log: skill and platform games have the highest demand there). A level takes 14.6 to 21.2 s of clean flight (length / speed, `src/levels.ts`), so a session is a string of short attempts; the target session length is not stated in the code and the real one is not known yet. Played in a portal iframe or on itch. A Poki build (`release/gust-poki-2026-11-24.zip`) was submitted on 24 Nov 2026 and no outcome is recorded (ticket #16).
- **Nearest live games and the difference:** No hook check exists for this game ([research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers the five second-set games only). From general knowledge, not looked up in this session: Flappy Bird style tap games and helicopter-cave games. The claimed difference is hand-built, solver-checked levels with five hazard types in one world (still gap, moving gap, up gust, down gust, spinning bar) instead of an endless random run. Whether that reads at a glance is not known yet; the test is a hook check plus the thumbnail test in [game-quality-framework.md](../game-quality-framework.md).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

The loop is one attempt at one level, and a crash puts you back at the start within 0.6 s.

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Ready | Waits; first press starts | Kite bobs 6 px at 3 rad/s; hint "Hold to rise . let go to fall"; ghost hand "Hold to rise" on a brand-new save | Until the first press, once the portal SDK is ready | None |
| 2. Fly | Hold to rise, release to fall | Kite fixed at x = 300 on screen, world scrolls; tail trail; HUD progress bar and percent; start sound ("jump") and music on | First hazard arrives 900 px in: 3.5 s on level 1 (260 px/s) | Percent climbs |
| 3. Pass hazards | Time the holds | Walls with a gap, gust streaks, spinning bars scroll past; no sound or effect on passing a gap | 4 to 15 hazards per level, about 1.8 to 2.7 s apart (550 to 700 px) | None per gap |
| 4a. Crash | Nothing | Shake 0.6 trauma, 22 particles, "hit" sound, kite turns red | 0.6 s (`CRASH_PAUSE_S`), then straight back to Ready; attempt count rises on the next start | Attempt number |
| 4b. Finish | Nothing | Shake 0.25, 40 particles, "win" sound, panel "Level clear!" with "First try!" or "Cleared on attempt N" | After 14.6 to 21.2 s of clean flight | Level unlock, attempt record |
| 5. Next | Tap | Next level's Ready screen | Tap; an ad break may come first (see 2.4) | Next level |

### 1.2 Why one loop is fun on its own

Intent: one input, instant retry and a visible percent bar make "just one more try" cheap, and every level is proven finishable. Evidence is solver-only: a beam search over hold or release decisions every 0.1 s (300 states per layer) finds a winning path for every one of the 15 levels, and replaying that path through the real simulation finishes (`src/levels.test.ts`). That shows a level can be finished, not that it is fair or fun. Whether a person finds a 15 s attempt worth repeating is not known yet. Test: 2 minutes of self-play on levels 1, 4 and 11, then a cold playtest of 5 people logged with `?playtest=1` (not wired into this game, see 6.3), counting attempts per level and second sessions.

### 1.3 Choices and risk versus reward

- **The only choice is timing:** hold or release, anywhere on the screen. Forward speed is fixed per level (260 to 330 px/s).
- **Risk and reward:** there is none beyond survival. There are no collectibles, no score and no best time (speed is fixed, so every finish takes the same time; `src/sim/types.ts`, `src/progress.ts`). The only recorded quality measure is how many attempts a first clear took.
- **Gusts as a choice:** an up gust (force -700 to -1000 px/s2) can be ridden to save a hold, a down gust (+900 to +1000) must be fought.
- **Best known strategy:** stay level with the centre of the next gap. The solver's path shows one way through each level; whether it is the only way is not known yet. The ceiling is a soft limit (the kite sticks at y = 16 with zero upward speed), so hugging the ceiling does not crash, but walls extend to the top of the screen, so it does not skip anything. Nothing in the code rewards a riskier line.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Step | Fixed 60 Hz; the solver decides every 6 steps (0.1 s) | `FixedStep` default, `packages/core/src/loop.ts`; `src/sim/solver.ts` |
| Rise target speed | -330 px/s while holding | `TUNING.riseSpeed`, `src/sim/flight.ts` |
| Fall target speed | +310 px/s when released | `TUNING.fallSpeed` |
| Response | Vertical speed eases to target at 7 per second (about 0.14 s time constant) | `TUNING.response` |
| Kite | Radius 16 px; bar thickness 12 px; wall width 70 px | `TUNING`, `src/levels.ts` |
| World | Ground at y = 680 (crash), ceiling at y = 0 (soft limit), start y = 360, 1280 x 720 design stage | `src/sim/flight.ts` |
| Forward speed | 260 (level 1) to 330 (level 15) px/s, fixed per level | `src/levels.ts` |
| Input to response | Hold read each fixed step, so at most 16.7 ms; the eased speed then takes about 0.14 s to reach 63% of target. End-to-end latency: not known yet | `stepFlight` |
| Forgiveness | None: no coyote time or input buffer. After a pause the kite waits frozen until a fresh press ("Hold to continue") | `src/play.ts` |
| Crash pause and shake | 0.6 s; shake 0.6 (crash) and 0.25 (finish); default `Shake` (18 px max, decay 1.6 per s). No hit-stop | `src/play.ts`; `packages/core/src/juice.ts` |
| Camera | Kite pinned at x = 300; wider screens show more road ahead | `KITE_SCREEN_X`, `src/render.ts` |

### 1.5 Challenge and variety

Hazard counts and speeds read from `src/levels.ts`; "tightest" is the solver's `minWidth` (number of distinct surviving states at the narrowest moment; a rough proxy, lower is tighter), from `LEVEL_REPORT=1 npx vitest run games/one-touch/src/levels.test.ts` on 2026-11-27.

| Stage | What changes | Where defined |
|---|---|---|
| 1 First breeze (3800 px, 260 px/s, 14.6 s) | 4 gaps of 300 px; tightest 154 | `src/levels.ts` |
| 2 Up and down (15.9 s) | 5 gaps of 260 to 270; 154 | same |
| 3 Gentle lift (15.9 s) | First up gusts (2), 3 gaps of 250 to 260; 154 | same |
| 4 Narrowing (16.8 s) | 6 gaps shrinking 240 to 190; **121** | same |
| 5 Downdraft (16.4 s) | First down gusts (2); gaps 220 to 250; 152 | same |
| 6 Moving doors (15.7 s) | 5 gaps that bob; 143 | same |
| 7 Spinner (15.7 s) | First spinning bars (3); 154 | same |
| 8 Spinner alley (17.2 s) | 4 bars, 5 gaps; 153 | same |
| 9 Crosswinds (17.9 s) | 4 gusts up and down, 5 gaps; 154 | same |
| 10 Pinball (17.2 s) | 7 bars, 3 gaps; 154 | same |
| 11 Tight squeeze (17.7 s) | 8 gaps shrinking to 170; **110** | same |
| 12 Shifting sky (17.3 s) | Moving gaps plus gusts; 137 | same |
| 13 Storm front (320 px/s, 18.1 s) | Mix of all; **108** | same |
| 14 Clockwork (18.8 s) | 5 moving gaps, 5 bars, 1 gust; 130 | same |
| 15 Eye of the storm (330 px/s, 21.2 s) | 8 gaps, 3 moving, 3 gusts, 4 bars; 116 | same |

Each new mechanic arrives alone first (gaps, up gusts, narrower gaps, down gusts, moving gaps, bars) then in mixes (comment in `src/levels.ts`). The tightest-moment figure is not a smooth ramp: level 4 (121) is tighter than levels 5 to 10 (143 to 154). The shared `rampReport` check is not applied to this game ([difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md) covers five other games). The first three levels are asserted to stay at 140 or more (`src/levels.test.ts`). What stops one strategy working forever: there is only one input, so nothing needs to.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Level 1, then level 2 (about two clean clears of 15 s plus tap time; estimate) | Default; clearing level N unlocks N + 1 |
| Minute 5 | Levels up to about 8 if clear on first tries; the full 15 take 256.6 s (4.3 min) of flawless flight, so a minute-5 player is mid-game with attempts counted on top. Estimate | Clearing levels |
| Minute 15 | The last level, "Eye of the storm", for most players if they keep clearing; then "All clear!" and a restart at level 1. Not measured | Clearing level 14 |
| After the first clear, any day | A daily flight (a date-picked level from the levels reached, rated 1 to 5 stars by flights taken), a day streak with earned grace days, five achievements, and four extra kite colours chosen from a button on the ready screen | Clearing a level once; counters and `Meta` (`src/meta.ts`, `packages/core/src/meta.ts`) |

The game opens on the furthest unlocked level. There is no level picker and no way to replay an earlier level except by finishing the last one and looping to level 1.

### 2.2 Playtime and replay

- First session: not known yet. Lower bound for everything: 256.6 s of flawless flight (sum of length / speed over the 15 levels, computed from `src/levels.ts`); with crashes it is longer by the attempts.
- Runs per session: not known yet.
- Time to see everything: under 15 minutes if levels take about 3 attempts each (estimate, not measured). The game ends: after level 15 a tap restarts at level 1.
- Replay drivers: since 29 Nov (#250, shared meta system) a returning player has a daily flight, a day streak, five achievements (5, 10 and 15 levels cleared, 5 first-try clears, 3 daily flights) and kite colours, each colour unlocked by one achievement (`src/meta.ts`). A new save sees none of it: nothing shows until one level is cleared, so the first minute is still "press to fly". The daily level is `date seed % (levels reached + 1)`, so it is always reachable but players at different points see different levels; its result is 5 stars for a first-flight clear and one fewer per extra flight. Whether any of it brings players back is not known yet; test: cold playtest, count players who open a second day. Still not built: a level picker, collectibles, a second world. Recorded for later study: attempts per level, the attempt of first clear, and the last 200 crash positions per level (rounded to 50 px) (`src/progress.ts`). In production the analytics sink is empty, so nothing leaves the device.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Percent bar and number | Continuous | Every frame |
| "Level clear!" panel, "First try!" line, unlock | Finish | 14.6 to 21.2 s at best |
| "All clear!" | Finish level 15 | Once per loop of the game |
| Daily result, achievement and "New kite" lines on the clear panel (at most two) | A daily flight clear; a counter reaching its target | At most a few per session |
| Streak line on the ready screen | Clears on consecutive days | Once a day |
| Sound on start and crash | Press, crash | Every attempt (the "jump" cue plays on every restart) |

There is no reward for passing a single gap. The balance is short attempts against no long-term goal.

### 2.4 Monetisation

Ads only, no purchases and no rewarded ads. `RunBreaks` counts a level clear as a run (`runEnded()` in `onFinish`); `beforeNextRun()` is called when the player taps for the next level and asks for a break only on every second clear with at least 90 s since the last. Never before the first clear, never on a crash or retry, never on resume from pause. A failed ad call returns false and the next level loads. The itch driver has no ads (`packages/portal/src/itch.ts`).

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.7 s to the first drawn screen, 226 KB transferred (display test, throttled Chromium iPhone 15 landscape, CPU 4x slower, 4 Mbit/s, 25 Nov, before the 26 Nov changes; `docs/display-test-perf.md`). The status log also records a 24 Nov throttled Poki-build check at 844 x 390 with the game file loaded in about 2.8 s (not a Stage 3 load test). The first press is ignored until the portal SDK is ready (the hint reads "Loading..." until then; worst case the 8 s `INIT_TIMEOUT_MS`). There is no title card: the first press starts a flight. First reward: first clear no earlier than 14.6 s after that press; the first hazard arrives 3.5 s after it.
- What teaches the game: the one-line hint and, on a new save, a ghost hand "Hold to rise" tapping 62% down the screen on level 1's ready screen (`src/teach-plan.ts`; it taps because the demo system has only tap and drag, but the caption says hold). It ends on the first flight or on Skip (under the level text, top left). Level 1 is the tutorial: four wide gaps (300 px) and nothing else.

### 3.2 Screens and hierarchy

Screens: ready, flying, crash (0.6 s), level clear, pause, resume-wait ("Hold to continue"), and the shared "turn your device" screen on an upright phone.

```
Flying screen (1280 x 720 design px; kite fixed at x = 300)
+------------------------------------------------------------------------------------+
| 4/15 . Narrowing (28)      [=========progress bar 360x10=========]  63%  [mute][||] |
| Attempt 3 (31, muted)                                                88 x 88 each   |
| [Skip] (new save only)         |##|                    |##|                        |
|                                |##|   wall, gap 190    |##|                        |
|          o~~~  kite            |  |                    |  |      ///  gust streaks |
|          (r 16)  tail          |##|                    |##|                        |
|                                |##|                    |##|                        |
| Hold to rise . let go to fall  (hint, 82% down, ready state only)                   |
| ===================== ground, y = 680 (crash) ===================================== |
+------------------------------------------------------------------------------------+
```

```
Level clear screen (panel up to 800 x 380, centred)
+------------------------------------------------------------------------------------+
|                         LEVEL CLEAR!   (52 px, accent)                    [mute]   |
|                         Moving doors            (32 px)                            |
|                         Cleared on attempt 4                                       |
|                         [ Tap for the next level ]   (34 px, pulsing)               |
+------------------------------------------------------------------------------------+
Other titles: "All clear!" / "Tap to play again from level 1"; "Paused" / level name / "Tap to resume".
```

What the player must read, in priority order:
1. The kite, the next wall's gap, bars and gust zones.
2. Progress (bar and percent), top centre and right.
3. Level name and number, attempt count (top left).
4. The hint (ready state only).

Text sizes: level line and percent 28, attempt count and demo captions 31, hint 34, overlay body 32, prompt 34, titles 52. The 28 px level and percent text is under the 31 design px minimum in [design-system.md](../design-system.md). Pause and mute 88 x 88; a press on either (or on Skip) never moves the kite.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Walls are opaque stone and bars are danger red with a visible pivot, so hazards differ by shape as well as colour; gust direction is shown by streaks drifting up or down | In a still image up gusts (blue) and down gusts (red-orange) differ only by colour and faint streaks; no arrows |
| Text size | Theme scale 88 / 52 / 40 / 32 / 31 | Level line and percent are 28; no text-size setting |
| Controls | One input: hold anywhere, Space, or a mouse button; Esc / P pause | No remapping; hold only, with no tap-to-toggle mode, which is hard for players who cannot hold |
| Audio cues | Three cues (start, crash, clear) all have visual twins | The cues are the shared starter sounds, not Gust-specific; no captions |
| Motion | None specific | No reduced-motion switch: `src/play.ts` makes a default `Shake` and never reads `prefers-reduced-motion` (Scrapyard Climb and Isle Rivals do). Mute button (88 px) and M key exist |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Hold anywhere | Landscape only; upright shows a rotate notice and pauses flight; safe-area insets respected by `Game`; wide screens expand sideways to 21:9, which shows up to 1380 px of road ahead against 980 px at 16:9 (see risks) |
| Desktop | Hold mouse button or Space; Esc / P pause; M mute | 16:9 design 1280 x 720 |
| Portal iframe | As desktop | `e2e/iframe.spec.ts` covers 800x450, 907x510, 1280x720, 1920x1080; not rerun for this doc |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting sky, mood calm, mode dark, energy medium, art direction **Dark neon** (#267, `docs/art-directions.md`), hue shift 20 and action shift 90. In `src/theme.ts`: near-black navy background (`#010922`), teal kite (`#09e3c8`), pink accent (`#ffb7e6`), Chakra Petch 700 for titles (upper case, 0.06 tracking) and Nunito 600 for body, 3 unit outlines. The scene is a night sky of faint outlined clouds over a line grid with scanlines, pillars drawn as glowing accent-pink outlines, a green ground line, spinning bars as red neon capsules and a teal kite with a glowing tail (`src/render.ts` through the `neon*` helpers in `packages/core/src/art-ink-neon.ts`). A glow is a wider, fainter copy of the same line (two rings, no blur filter), and each shape is an outline with a dim tint, so a shape's hit area and what glows are the same. Calm look against a punishing mechanic is the intended contrast. The look is drawn from the same state the simulation uses ("what the player sees is exactly what collides", comment in `src/render.ts`), which is what makes a death feel fair. Text stays at 31 units or more and buttons at 88; layout and first-minute flow are unchanged.

Visual critique (`node scripts/design/critique-shots.mjs one-touch`, 29 Nov 2026, rubric in `docs/visual-quality-rubric.md`): hierarchy 2, depth 2, cohesion 3, thumbnail 1, total 8 of 12. Scored by the agent that drew the art, because no second agent was available. Screenshots and `critique.md` are kept in `test-results/critique/one-touch/` (not committed). Phone-size check at 852 x 393 and 315 x 250 done; text 31 units or more and 88 unit buttons come from the unchanged type scale and `Button`.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Start a flight | Hint and ghost hand disappear | "jump" starter cue (square 300 to 750 Hz, 0.15 s) |
| Hold or release | Kite tilts with its vertical speed (angle = 0.8 x atan2(vy, forward speed)) and trails | None |
| Pass a gap or hazard | None | None |
| Crash | Shake 0.6, 22 particles in danger, primary and text colours, kite turns red | "hit" starter cue (sawtooth 220 to 50 Hz with noise) |
| Level clear | Shake 0.25, 40 particles with gravity, panel | "win" starter cue |
| Pause or resume | Overlay; "Hold to continue" | Music stops while not flying |

Audio sources and licences: sound effects are the shared synthesised starter cues in `packages/core/src/audio.ts` (nothing to license), not a Gust-specific set. Music is the procedural `gust` preset (88 bpm, major pentatonic, volume 0.17, `packages/core/src/music-presets.ts`), on only while flying and silent on ready, crash, clear, pause and ads. Not checked: the recorded-audio-only rule applied to Merge Dock for Playgama (commit 1370503 subject, "Playgama 3.3.1, 3.3.2"); Poki's own audio rule has not been looked up for this doc. Loudness not measured.

### 4.3 Shareable moments

Built for it: none specifically. A near miss through a bobbing gap or a bar alley is the likely clip; there is no replay, best-run capture or screenshot button. Store assets: `games/one-touch/store/thumbnail-1080.png` (a text-free draft, status log: "Replace it with real art after the player fit test") and three screenshots; `release/itch-covers/one-touch-cover-*.png` in four sizes. No GIF cover exists for this game. Whether the covers read at 150 px is not known yet (thumbnail test).

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS draws the scene as plain shapes; the physics is a small custom simulation, not Box2D (`src/sim/flight.ts`): vertical speed eased to a rise or fall target, constant forward speed, gusts adding acceleration, circle-versus-rectangle and circle-versus-segment tests. A custom sim is enough because the kite has no rotation, mass or contact response, and it keeps the code small enough for the solver to run the real step function. Core parts used: `Game`, `Scene`, `FixedStep`, `GameAudio`, `MuteButton`, `MusicBed`, `Particles`, `Shake`, `TeachOverlay`, `Analytics`; `@bg/portal` `RunBreaks`. Determinism: fixed step and plain-data state (`FlightState`), no random numbers in the sim; this lets `src/sim/solver.ts` (beam search, 300 states per layer) prove every level finishable and drive the dev-only `?autopilot`.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.7 s to first drawn screen, 226 KB transferred (25 Nov, before the 26 Nov changes; throttled Chromium) | `node e2e/perf-report.mjs`, `docs/display-test-perf.md` |
| Frame rate | 60 fps | Median 16.7 ms, p95 16.8 ms on the idle first screen (not during flight) | same |
| Bundle size | 918 KB gzip per build | Third-smallest transfer of the 16 games (226 KB); all 90 portal builds within budget, largest 311 KB (`docs/performance.md`) | `npm run perf:bundle` |
| Memory | Not set | Not known yet | Test: heap snapshot after 30 attempts on level 15 |
| Worst-case entities | Not set | 15 hazards on level 15 (8 gaps, 3 gusts, 4 bars); particle pool 400 (default) | Counted from `src/levels.ts`; `packages/core/src/juice.ts` |

Frame time during flight on a real low-end phone is not known yet. Test: phone check on level 15.

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 15 levels, one world, 3 hazard types plus moving gaps, solver check | In | Built |
| Mute, music, RunBreaks, ghost-hand teach | In (26 Nov) | Status log |
| Poki submission | In, pending | Ticket #16: check the dashboard and record the outcome |
| Gust-specific sound effects | Next | Starter cues still in use |
| Level picker or replay of cleared levels | Not planned yet | Found in this doc: returning players cannot replay |
| Daily flight, day streak, achievements, kite colours (#250) | In (29 Nov) | Return loop on the shared `Meta`; tests in `src/meta.test.ts`, display test `e2e/return-loop.spec.ts` |
| Stars on normal levels, collectibles, more worlds | Planned, none built | Give a reason to replay |
| Real thumbnail art | Next | Status log: after the player fit test |
| Kite versus another character; upward scroll | Open design question | In the original plan; code is a kite scrolling left to right |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden pauses only while flying; an upright phone (`game.blocked`) pauses flight; `onAdStart` sets `game.paused` and mutes; after a pause the kite stays frozen until a fresh press; no ad on resume. `gameplayStart` on the first press, `gameplayStop` on crash, clear and pause |
| Ad calls | `portal.commercialBreak()` via `RunBreaks` only; `rewardedBreak` unused. `onPortalMute` is passed to `createPortal` (`src/main.ts`), so a portal mute request is applied. This contradicts the status log, which says it is not passed |
| Saved data (keys, contents) | Namespace `gust`: `progress-v2` = `{ unlocked, clearedOnAttempt, attempts, crashes }`, saved on every crash and clear; teach flag `first-flight`; `meta` (shared `Meta` record: streak, daily, achievements, collected kites) and `skin` (chosen kite colour); mute setting (shared) |
| Storage blocked | `SafeStorage` memory fallback; progress lost on reload; game runs |
| Age rating | No rating declaration recorded for this game. No violence; crashes are a kite hitting a wall. CrazyGames checklist asks for PEGI-12 (`docs/crazygames-checklist.md`) |

## 6. Document quality

### 6.1 Glossary and exact names

- **Level:** one of 15 in `LEVELS` (ids w1-01 to w1-15). **Attempt:** one flight from first press to crash or finish. **Clear:** a finish.
- **Wall:** a pillar with one gap (fixed, or bobbing by `amp` and `period`). **Gust:** a wind zone; negative force lifts, positive pushes down; not deadly. **Bar:** a spinning bar; touching it crashes.
- **Soft limit:** the top of the sky; the kite sticks there without crashing. **Crash:** ground, wall or bar.
- **minWidth:** the solver's count of distinct surviving states at the narrowest moment; lower is tighter; a rough proxy, not a width in pixels.
- Units: design pixels (1280 x 720), seconds, px/s, px/s2.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Crash on ground, wall or bar: 0.6 s of shake, particles and "hit", then straight back to Ready on the same level; the crash x (rounded to 50 px) is saved, up to 200 per level |
| Restart mid-run | No restart control. A crash is the restart; pause then resume only, and resume waits for a fresh press |
| Tab hidden or ad playing | Hidden tab pauses only while flying. Upright phone pauses. Ad: game paused and muted; "busy" until it ends, then the next level's Ready screen |
| Ad fails to load | `RunBreaks` swallows the error and returns false; the next level loads |
| Storage blocked or save corrupt | Blocked: memory fallback. Wrong basic type: defaults. A non-number `unlocked` becomes 0; the other three fields default to empty objects. Per-field contents are not checked further |
| Resize or rotate | View width and HUD are laid out again; flight continues; upright touch device pauses |
| Double tap or key mash | The first press starts the flight and later presses just hold; on the clear panel the first tap sets "busy" and later taps are ignored |
| Soft-lock possible? | Not found: every level is proven finishable, Ready waits indefinitely, and level 15 loops to level 1. The Ready tap is ignored until the SDK is ready (up to 8 s) |

### 6.3 Success measures

All are proposed targets (not yet measured). The Stage 3 lines are from [game-quality-framework.md](../game-quality-framework.md).

| Measure | Pass line | How measured |
|---|---|---|
| Start unaided | 4 of 5 cold testers press within 20 s of load, no help | Silent recording; `?playtest=1` once wired in (`packages/core/src/playtest.ts`; only five other games call `attachPlaytest` today) |
| Second attempt after a crash | 4 of 5 testers retry at least 3 times on level 1 or 2 | Same |
| First clear | 4 of 5 clear level 1 within 5 attempts | Same; or the saved `clearedOnAttempt` |
| Median session | 8 minutes or more (a clean run of all levels is only 4.3 min) | Same; Poki dashboard if accepted |
| Level 4 spike | Median attempts on level 4 within 2x of level 3 | Saved `attempts` per level from testers |
| Solver | All 15 levels solvable | `src/levels.test.ts` from PowerShell |

### 6.4 Status, risks and open questions

Doc type: as-built, 2026-11-27, commit e9c712f. Contradicts the status log on one point: `onPortalMute` is passed in `src/main.ts`.

| Risk or question | Test that would answer it |
|---|---|
| Content is about 4.3 minutes of flawless flight, with no replay goal; an 8 minute session needs many crashes | Cold playtest: session length and reasons for leaving |
| Difficulty is not a smooth ramp: level 4 (121) is tighter than 5 to 10 (143 to 154) | Attempts per level from 5 testers; apply `rampReport` to the solver data |
| Returning players cannot choose or replay levels; after level 15 only a loop to level 1 | Cold playtest question: "what would you do next?" |
| Wide screens show more road ahead (1380 px at 21:9, 980 px at 16:9), changing reaction time | Play levels 11 to 15 at 16:9 and 21:9 and compare crash rates |
| No reduced-motion setting; text at 28 px | Add `prefers-reduced-motion` as in `games/stunt-builder/src/play.ts`; layout text-size test |
| Sound effects are shared starter cues; one "jump" sound plays on every restart | Listen test: 5 testers after 10 restarts |
| No analytics leave the device and `?playtest=1` is not wired in, so evidence cannot be collected | Wire `attachPlaytest` in `src/main.ts` |
| Poki outcome unknown | Check app.poki.dev (ticket #16) |
| Whether a person finds a 15 s attempt fun with no meta | Cold playtest, 5 people |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook is verb-led and names the twist (hold rise, release fall, fixed speed, only height is yours) |
| 0.2 | 1 | Poki focus, landscape and the 14.6 to 21.2 s level length are given, but real session length and device mix are not known yet |
| 0.3 | 1 | Names Flappy Bird style games from general knowledge and says no hook check exists |
| 1.1 | 2 | Table gives states, timings (3.5 s to first hazard, 0.6 s crash pause, 14.6 to 21.2 s clear), feedback and rewards |
| 1.2 | 1 | Solver proof of finishability only; fun without meta untested with a named test |
| 1.3 | 1 | Names the single choice and admits there is no risk-reward or collectible, but the claim that the solver path is not the only one is unproven |
| 1.4 | 2 | 1.4 table gives speeds, easing rate, radius, limits, crash pause, shake and the absence of buffers and hit-stop |
| 1.5 | 2 | Fifteen-row table with real speeds, hazard counts and tightest-moment values, honest about the non-smooth curve and missing ramp test |
| 2.1 | 1 | Table filled with estimates; no measured attempts per level |
| 2.2 | 1 | 256.6 s lower bound and the recorded stats given; real first session and runs per session not known yet |
| 2.3 | 2 | 2.3 table with trigger and interval and the admitted lack of per-gap reward |
| 2.4 | 2 | Cadence (every second clear, 90 s gap, none on crash or resume), failure behaviour and no-ad driver |
| 3.1 | 2 | 2.7 s load, the SDK wait, 3.5 s to first hazard, first clear at 14.6 s at the earliest, teach demo and level 1 as tutorial |
| 3.2 | 2 | Two wireframes from the UI code, priority list and the admitted 28 px text |
| 3.3 | 2 | Table with done and not done, including no reduced-motion option and colour-only gust cue |
| 3.4 | 1 | Device table complete, iframe results for this game not rerun |
| 4.1 | 2 | Brief, hex colours, fonts, the Dark neon drawing rules, a passing visual critique and the calm-look versus punishing-mechanic reasoning |
| 4.2 | 2 | Per-action table including actions with no feedback, audio sources, preset values and the Playgama and Poki caveats |
| 4.3 | 1 | Admits no shareable-moment features; candidates and covers listed, untested |
| 5.1 | 2 | Says why a custom sim instead of Box2D, which core parts, and why determinism serves the solver |
| 5.2 | 1 | Load and idle-frame figures cited but pre 26 Nov and idle screen only; no memory figure |
| 5.3 | 1 | In, next, planned and open items with reasons, but reasons for several planned items are thin |
| 5.4 | 2 | Table covers pause, ad calls, save keys, blocked storage and rating gap, and corrects the status log |
| 6.1 | 2 | Glossary defines level, attempt, wall, gust, bar, soft limit, minWidth and units; no banned words in prose |
| 6.2 | 2 | Eight situations with real behaviour, including saved crash data and the SDK wait |
| 6.3 | 1 | Pass lines are proposed only; `?playtest=1` is not wired into this game |
| 6.4 | 2 | As-built, date, one contradiction with the status log, each risk paired with a test |

**Total:** 43 of 54 (80%). **Result:** pass. **Gaps to close:** Doc: 0.2, 0.3, 1.2, 1.3, 2.1, 2.2, 3.4, 4.3, 5.2, 5.3, 6.3 are 1 because no player, hook check or in-flight measurement exists (run the cold playtest with `?playtest=1`, hook check, iframe test and a level 15 frame trace, then update). Game: (1) the return loop is built (29 Nov, #250: daily flight, streak, achievements, kite colours) but unmeasured, and there is still no level picker, while a clean run of all 15 levels is 4.3 minutes; (2) smooth the difficulty (level 4 spike) and give Gust its own sounds, including feedback for passing a gap; (3) add reduced motion, raise the 28 px text to 31, and wire `?playtest=1`.
