# Moonlit Fang design doc

- **Folder:** `games/moonlit-fang`
- **Doc type:** as-built (written from the code on 2026-11-27; the game was built first)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/moonlit-fang.md](../games/moonlit-fang.md) (and the shared [third-set-games.md](../games/third-set-games.md), whose Moonlit Fang row is from 25 Nov)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game. Every balance statement below comes from the three persona bots in `src/sim/persona.ts` (run by `src/sim/run.test.ts`, 21 tests passing on 2026-11-27) or from arithmetic on `TUNING` in `src/sim/run.ts`. Where this doc and the status log disagree, the code was trusted; the differences are listed in 6.4.

## 0. Concept

- **Hook (one sentence, verb-led):** Tap to hop up a rooftop lane, hold to drop down one, and stay alive for 60 seconds until the dawn comes.
- **Audience and session:** Not known yet who this is for; nobody outside the author has played it. It is built for a landscape phone or desktop (`orientation: "landscape"` in `src/main.ts`: a touch device held upright is blocked with a "Turn your device sideways to play" notice). One run lasts at most 60 s (`dawnSeconds`); the novice persona lasts a median 8 to 20 s (test band in `run.test.ts`). Played in an itch.io iframe: `package.json` has only `build:itch`, and `.env.itch` is the only portal env file. Test that would settle audience and session length: a cold playtest of 5 players with `?playtest=1` (see 6.3).
- **Nearest live games and the difference:** No hook check has been done for this game ([research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers the second set only), so no competitor below was checked on a portal. (1) Our own Ringhop shares the one-button tap-and-hold idea; the third-set plan flags "too close to Ringhop" as the risk ([plan-itch-third-set.md](../plan-itch-third-set.md)). Moonlit Fang differs by being a side-on runner over three fixed lanes with a 60 s win condition. (2) One-button auto-runners in general, for example Canabalt (a genre reference from general knowledge, not looked up): those run until you die; here a timer ends the run as a win and every column is generated so a safe path always exists. (3) Not known yet. Test: the 10-minute competitor play from the hook-check "next step" for three runners on CrazyGames.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Read | Looks 2 to 4 columns ahead for the lane with a roof and no red bat | Roofs scroll left at 140 px/s at the start (2.5 columns/s x 56 px); bats are red circles above a roof; moons are blue circles above the path lane | 0.4 s per column at the start, 0.29 s at 60 s (`speed()` in `src/sim/run.ts`) | None |
| Act | Short press and release hops up to the nearest roof above; hold 0.25 s drops to the nearest roof below | Fang eases to the new lane (rate 22 per second, 95% there in about 0.14 s); 6 dust particles, life 0.2 to 0.4 s; hop or drop sample at volume 0.5 | Hop fires on release (press length, typically under 0.25 s); drop fires at exactly 0.25 s of holding | None |
| Pass | Stays in a lane with a roof and no bat as each column arrives | Column score ticks up in the top-centre number | +1 point per column entered | 1 point per 0.29 to 0.4 s |
| Collect | Is in the moon's lane when its column arrives (moons are only ever on the path lane) | 10 particles, life 0.25 to 0.5 s, floating "+5" for 0.8 s, moon sample at volume 0.6 | Instant | +5 points |
| End | Survives to 60 s, or hits a bat, or falls into a gap with no roof below | Dawn: 40 particles, moon sound, "Dawn breaks!" card. Loss: shake, 26 particles, "Dawn is far" card | 60 s at most | Dawn gives +100 |

### 1.2 Why one loop is fun on its own

The loop is a lane-switching reaction game with no unlocks, currency or levels around it: the only thing carried between runs is the best score (key `best`). Whether one 60 s run is worth repeating is not known yet. The only evidence is from bots: the three personas separate cleanly (expert median columns above average above novice, `run.test.ts`), and at least one of 20 expert runs reaches dawn but not all of them, so a win is possible but not guaranteed. The test that would settle it is a cold playtest: count how many players press Retry at least once after their first run (target in 6.3).

### 1.3 Choices and risk versus reward

Honest finding: there is almost no risk versus reward. Every column has a guaranteed path lane that always has a roof and never a bat (`ensureColumns` in `src/sim/run.ts`), path lanes change by at most one lane, and moons are placed only on the path lane. So the safest lane to be in is also the lane that collects every moon. The best strategy is "stay on the path lane", and nothing tempts the player away from it: bats only appear on non-path lanes that have a roof, and a non-path lane has no reward. The only choices left are timing choices (when to switch lanes, whether to wait the 0.25 s for a drop) and being greedy for nothing. The skill is reading the path early and acting before the column arrives. A way to add a real trade-off is listed in 6.4 (a moon on a non-path lane).

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Hop trigger | Fires on release of a press shorter than 0.25 s | `oneButton` in `src/play.ts` |
| Drop trigger | Fires while still held, at `holdToDrop` = 0.25 s, once per press | `src/sim/run.ts`, `src/play.ts` |
| Input to response | Hop: press length plus 1 frame. Drop: 0.25 s plus up to 1 frame. Not measured on a device | `src/play.ts` (reading the code, no measurement) |
| First tap of a run | Starts the run and hops at once; its release does not hop again | `src/play.ts` (`dropped = true`) |
| Lane count and positions | 3 lanes at y 300, 430, 560 (design px, 1280 x 720); fang at x 240; column width 56 px | `src/play.ts` |
| Speed | 2.5 columns/s, +0.015 per second, cap 6.5 (cap would need 267 s, so a 60 s run ends at 3.4) | `TUNING` in `src/sim/run.ts` |
| Fang easing | Exponential approach, rate 22 per second; squash on landing decays at 6 per second | `approach`, `fangScale` in `src/sim/fx.ts` |
| Screen shake | Death only: `Shake(10, 0, 2.5)`, trauma 0.7 added; no reduced-motion check | `src/play.ts` |
| Forgiveness | None: no coyote time, no input buffer. A command acts on the column the fang is in right now | `command()` in `src/sim/run.ts` |
| Frame step | Variable step, `dt` clamped to 0.1 s by `Game`; no fixed step | `packages/core/src/game.ts`, `step()` |
| Cost of the drop delay | Waiting 0.25 s is 0.63 column at 2.5 columns/s and 0.85 column at 3.4 | arithmetic from `TUNING` |

A hop goes straight to the nearest roof above, skipping gaps. A drop goes to the nearest roof below. If there is no roof in that direction, nothing happens and no sound plays (`command()`).

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Columns 0 to 7 | No bats at all (`safeColumns` = 8); about 3 s at the start speed | `TUNING.safeColumns` |
| Columns 8 to 290 | Difficulty `k` rises linearly with column index from 0 to 1: bat chance per non-path roofed lane from 4% to 12%, path-change chance from 25% to 35% | `difficulty()`, `ensureColumns()` in `src/sim/run.ts` |
| Over time | Speed rises 2.5 to 3.4 columns/s across the 60 s | `speed()` |
| Whole run | About 177 columns in 60 s (150 + 27 from the ramp), so `k` only reaches about 0.61: bat chance about 8.9%, path change about 31%. The 12% and 35% maxima are never reached in a winning run | arithmetic from `TUNING` |
| Variety | One enemy (bat), one pickup (moon), one endless generated level; gap size never rises | `src/sim/run.ts` |

What stops one strategy working forever is nothing: following the path lane works at every difficulty (1.3). Difficulty comes only from needing faster reactions. There is no difficulty-curve test for this game in [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md); the nearest evidence is the persona tests in `run.test.ts` (novice median 8 to 20 s, expert at least 5 of 20 runs lasting 40 s or more).

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Everything: one endless level, one enemy, one pickup. The run ends by minute 1 at the latest | Nothing to unlock |
| Minute 5 | The same game, a different random seed per run (`Math.random` in `nextSeed`) | Nothing |
| Minute 15 | The same game; the only change is a higher best score | Nothing |

There is no unlock, no mode and no daily seed. This is a known gap: the game has one 60 s idea and no progression.

### 2.2 Playtime and replay

Expected first session, runs per session and hours to see everything: not known yet. By arithmetic one run is 60 s at most and everything is visible in the first run, so "seeing everything" takes under 2 minutes. Replay drivers are: a new random layout each run, the best score (key `best`), and the 60 s dawn as a goal. There is no daily puzzle, no goals list and no second mode. Test: `?playtest=1` runs per session across 5 players (6.3).

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| +1 point and a rising score number | Each column entered | 0.29 to 0.4 s |
| +5 points, "+5" text, 10 particles, moon sample | Standing in the moon's lane | 15% of columns, about every 2.7 s at the start (1 / 0.15 columns at 2.5 columns/s; arithmetic, only when on the path lane) |
| Dawn: +100, "Dawn breaks!" card, 40 particles | Surviving 60 s | Once per run, at most once a minute |
| "New best!" line on the end card | Score above the saved best | Only when beaten |

There is no long-term goal beyond the best score. Short-term hits are the only layer.

### 2.4 Monetisation

N/A in practice for now, stated plainly: no ad calls exist. `src/play.ts` calls `portal.gameplayStart()` and `gameplayStop()` only, and no `RunBreaks` or `commercialBreak` appear in the game code. The itch driver has no ads and no purchases (`packages/portal/src/itch.ts`). If a portal build is made, a run-end break through `RunBreaks` would be the place (after the end card, never before the first run, never within 90 s of the last, as set in `packages/portal/src/run-breaks.ts`). Not built.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.8 s to the first drawn screen in the 25 Nov display test (Chromium, CPU slowed 4x, 4 Mbit/s, 70 ms latency; [display-test-perf.md](../display-test-perf.md)). The first input is a tap on Play, then a second tap starts the run, so two taps. First reward: the first column point, about 0.4 s after the second tap (one column at 2.5 columns/s).
- What teaches the game (no wall of text): a hint line "Tap to hop up  ·  hold to drop" while the fang waits, a title card with two sentences of text, and a looping ghost hand with the label "Tap to hop" (`TeachOverlay` id `first-hop`, `src/play.ts`). The demo shows only while the run waits for its first tap, has a Skip button at design (24, 110), and is never shown to a save that already has a best above 0. The run waits in `ready` until the first tap, so a new player cannot lose before acting. Only the hop is demonstrated; the hold-to-drop is taught by text alone.

### 3.2 Screens and hierarchy

Screen list: title (Play), ready (waiting for the first tap), play, pause (small card, tap to resume), end of run (win or loss card with Retry and Menu). All at 1280 x 720 design units, scaled to fit, widened up to 21:9 (`fit: "expand"`).

```
Play screen (1280 x 720 design px; x grows to the right on wide screens)
+--------------------------------------------------------------------------------+
| Best 120                       142                                      [MUTE] |
| Moons 7                       (score,                                  88x88   |
| [Skip]  (first run only)       64 px)                                          |
|                    Tap to hop up  ·  hold to drop   (ready mode only, y=140)   |
|                                                                                |
|                                                      (o) moon                  |
|   lane 0  y=300  =====  =====    ====  =====  ====     =====  ====             |
|                                    (*) bat                                     |
|   lane 1  y=430  ==  ===  [fang @240]  ====  =====  =======  ===              |
|                 (*) bat                                                        |
|   lane 2  y=560  ====  =====  ===== ----gap---- ====  =====  =====             |
|                                                                                |
+--------------------------------------------------------------------------------+
Roofs are 56 px wide columns, 360 px tall. Gaps are missing roofs. Fang is a gold ellipse.
```

```
End-of-run screen (loss card shown; the win card has "Dawn breaks!" and an extra bonus line)
+--------------------------------------------------------------------------------+
|        (dimmed play field, 75% overlay)                              [MUTE]    |
|            +--------------------------------------------+                      |
|            |               DAWN IS FAR                  |  title, 88 px        |
|            |                                            |                      |
|            |           A bat got you.                   |  or "You fell into   |
|            |     Score 142   ·   Best 142               |  the night."         |
|            |     83 rooftops · 7 moons                  |                      |
|            |              New best!                     |  only if a new best  |
|            |      [ Retry ]        [ Menu ]             |  300 x 88 each       |
|            +--------------------------------------------+                      |
+--------------------------------------------------------------------------------+
Card: 900 x 560 at (190, 50). Retry at (470, 510), Menu at (810, 510). Buttons ignore taps for the first 0.6 s.
```

What the player must read, in priority order: (1) the lane ahead: roof, bat or gap, 2 to 4 columns ahead; (2) the fang's own lane; (3) the score (64 px); (4) Best and Moons (30 px, top left); (5) the hint line (32 px, ready mode only). Minimum text: Best and Moons are 30 px (`bodyStyle(theme, 30, ...)`), 1 px under the 31 px floor in [design-system.md](../design-system.md); the display test's text-size check passes ([display-test-findings.md](../display-test-findings.md)). The mute button is 88 px, the Retry and Menu buttons are 88 px tall (`buttonHeight` in `src/theme.ts`).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Bats are drawn as circles above a roof, moons as smaller circles, roofs as tall blocks; fang is an ellipse with an ear. Bat is danger red `#ff645f`, moon is pale blue `#a4d8fe`, fang is gold `#e9ab2b` | Bats and moons are both circles, told apart by colour and size (radius 16 versus 11) only. No shape or icon twin; not tested with a colour-blind simulator |
| Text size | Title 88, score 64, body 32, Best and Moons 30 design px | No text-scale setting. Best and Moons are under the 31 px floor by 1 px |
| Controls | One button: pointer, touch or Space (Space is read through the shared action key, so it also hops and drops during play, not only to start). Esc or P pauses | No remapping. A drop needs a 0.25 s hold with no alternative (no second button, no swipe down) |
| Audio cues | Hop, drop, moon and death each have a sound | No visual twin for the drop sound beyond the dust puff; the game is playable muted. M and the 88 px button mute |
| Motion | Shake is death-only and small (about 5 px at trauma 0.7) | No reduced-motion setting, and `Shake` here ignores `prefers-reduced-motion` (Sprout Empire's does) |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone, landscape | Tap and hold anywhere on the canvas | Portrait is blocked by the rotate notice while the run is playing (`game.blocked` pauses the run). Safe area handled by `Game` (`readInsets`). The 25 Nov layout test passed on 800x450, iPad landscape, iPhone 15 and iPhone SE landscape ([display-test-findings.md](../display-test-findings.md)). Real phone hold timing is not known yet |
| Desktop | Mouse press and hold, or Space | Esc or P pauses, M mutes. The page legal strip (11 px) sits under the canvas |
| Iframe | Same canvas; the world widens up to 21:9 | Not tested at a specific portal iframe size beyond the four layout devices above |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy): setting `ruins`, mood `eerie`, mode `dark`, energy `medium`, `hueShift` 45, `actionShift` -15 (`scripts/design/briefs.mjs`). Resulting palette from `src/theme.ts`: background `#210314` (deep plum), roofs from the stone entity darkened to 62%, gold fang `#e9ab2b`, red bats `#ff645f`, pale blue moons `#a4d8fe`. Fonts Cinzel (display) and Nunito (body). The mechanic is "outrun the night", so the dark plum field makes the red bats and blue moons the only bright objects: the player's eye goes to the things that matter. Updated 27 Nov 2026 (#225): the shared `Backdrop` (ruins, far and middle layers, seeded) now draws a gabled roofline, moon and stars behind the play field, and the bats, moons and fang use the eerie depth tokens (rim glow, vignette). The play columns are still plain rounded rectangles with one window on some. The fang, bat and moon are plain shapes; there is no sprite art. Visual gate (docs/visual-quality-rubric.md), scored by the drawing agent: hierarchy 2, depth 2, cohesion 2, thumbnail 1 = 7 of 12, **below the pass line of 8** (the title panel hides the scenery, so the cover reads as a dark box). Fixes listed in the critique are open.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Hop up | 6 dust particles burst upward, fang stretches while moving then squashes on landing (up to 30%) | `hop.ogg`, volume 0.5 |
| Drop or fall to a lower roof | 6 dust particles burst downward, landing squash | `drop.ogg`, volume 0.5 |
| Collect a moon | 10 particles, floating "+5" rising 70 px over 0.8 s | `moon.ogg`, volume 0.6 |
| Lose | Screen shake (trauma 0.7), 26 particles, fang disappears | `over.ogg`, volume 0.6 |
| Dawn | 40 particles in blue, gold and white | `moon.ogg`, volume 0.6 |
| Mute | Button shows state; M key on every screen | Silences samples and music |

Audio sources and licences: the four samples are in `public/sfx/` and the code comment says they are Kenney Interface Sounds (CC0), but no licence file ships with them ([third-set-games.md](../games/third-set-games.md), item S3-29: not confirmed). Synth sounds are the fallback if a file fails to load (`sfx()` in `src/play.ts`). Music is generated in code, no files: the `moonlitFang` preset (A# minor, 96 bpm, energy 0.35, volume 0.18; `packages/core/src/music-presets.ts`), on only while playing. Silent on purpose: the title, ready, pause and end screens have no music. Nobody has listened to the mix; loudness is not measured.

### 4.3 Shareable moments

Built moments: the dawn card with a 40-particle burst, and a late-run close call between two bats. No capture feature exists. Four static covers are in `release/itch-covers/` (`moonlit-fang-cover-*.png`); whether a preview video exists for this game was not checked for this doc. Not known yet: whether any frame is worth sharing. Test: ask the 5 playtesters to name a moment they would send to a friend.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS 2D through `Game` from `@bg/core`, drawn with one `Graphics` that is cleared and redrawn every frame (`draw()` in `src/play.ts`). No physics engine is needed: movement is lane-based. The sim is `src/sim/run.ts`, pure TypeScript with no Pixi, so the persona harness runs it headless. Shared core used: `Game`, `GameAudio`, `MuteButton`, `MusicBed`, `TeachOverlay`, `Particles`, `Shake`, theme helpers. Deterministic parts: columns come from the seeded shared `Rng` (mulberry32) and each column depends only on the one before, so a seed always gives the same world regardless of look-ahead (tested in `run.test.ts`: "columns are identical for a seed regardless of look-ahead order"). Not deterministic: the scene picks the seed with `Math.random`, and the step is variable (`dt` up to 0.1 s), so the same inputs at 60 Hz and 144 Hz are close but not step-identical (not tested). Why it matters: determinism is what lets the bots test difficulty without a person.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.8 s to first drawn screen (253 KB transferred), simulated low-end phone | `node e2e/perf-report.mjs`, 2026-11-25 ([display-test-perf.md](../display-test-perf.md)) |
| Frame rate | 60 fps (16.7 ms) | Median 16.7 ms, p95 16.7 ms on the idle first screen only; not measured during a run | same report |
| Bundle size | 918 KB gzip per build (derived from the 5 s rule) | Per-game figure not recorded; the largest of all 90 portal builds is 311 KB and most are 280 to 300 KB | `npm run perf:bundle`, 2026-11-25 ([performance.md](../performance.md)) |
| Worst-case entities | Particles capped at 200 (`new Particles(200)`), floating texts capped at 6 | Roofs drawn: about 25 columns x 3 lanes at most per frame (`1280 / 56` plus 5) | `src/play.ts` |
| Memory | Not set | Not known yet; test: Chrome heap snapshot after 20 runs | none |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Three lanes, hop, drop, bats, moons, 60 s dawn | In | The whole game |
| Best score save, mute, music, ghost-hand demo, juice | In | Added 26 Nov (status log) |
| Gap size rising with difficulty | Cut | Plan said gap size rises; the code only raises bat chance, path changes and speed |
| Wing-flap and squelch sounds from the plan | Cut | Kenney samples used instead |
| Run-end ad break | Not built | No portal build yet except itch |
| Moon or reward off the path lane (a real risk) | Next | Fixes the missing trade-off in 1.3 |
| Daily seed and a second mode | Next | Gives a reason to return after the best score |
| Pause countdown on resume | Next | See 6.2 |
| Hold-to-drop alternative (swipe down) | Next | Accessibility gap in 3.3 |

All of it is small enough for one person.

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | A hidden tab pauses the run (`visibilitychange` in `src/play.ts`). Window blur alone does not pause, but the shared `Input` clears held buttons on blur (`packages/core/src/input.ts`). A portal ad sets `game.paused`, which stops the scene update, and mutes audio (`src/main.ts`). A wrong orientation on touch pauses (`game.blocked`) |
| Ad calls | None for breaks. `gameplayStart` on Play, `gameplayStop` on end, pause and title |
| Saved data (keys, contents) | `best` (number) and `taught:first-hop` (boolean), through `game.storage` and the portal save backend (`game.useSaveBackend`) |
| Storage blocked | `SafeStorage` falls back to memory for the session (`packages/core/src/storage.ts`); the best score then lasts until the tab closes, and the ghost-hand demo shows again next visit |
| Age rating | Not set or checked. No violence beyond a bat ending the run; no text input, chat or personal data. The page footer says "No personal information is collected" |

## 6. Document quality

### 6.1 Glossary and exact names

- **Column:** one 56 px wide slice of the world (`Column` in `src/sim/run.ts`): `path`, `roof[3]`, `bat[3]`, `moon`. The fang passes through columns at `speed()` columns per second.
- **Lane:** 0 is top, 2 is bottom. Hop is toward lane 0, drop toward lane 2.
- **Path lane:** the lane in a column that always has a roof and never a bat.
- **Roof, gap:** a lane with `roof[lane]` true is solid; false is a gap. A gap with a roof below drops the fang; a gap with none below ends the run (cause `void`).
- **Hop / drop:** `command(state, -1)` / `command(state, 1)`.
- **Dawn:** `status === "dawn"`, reached at `time >= 60`.
- **Score:** 1 per column, 5 per moon, 100 at dawn.
- **Difficulty `k`:** `min(1, column index / 290)`.
- **Persona:** a scripted player (novice, average, expert) in `src/sim/persona.ts`.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Bat or void: shake, burst, "Dawn is far" card with the cause line, score, best, rooftops, moons. Best saved at once if beaten. Retry and Menu accept taps after 0.6 s |
| Restart mid-run | No restart button during play. Esc pauses; the pause card has no Menu or Retry button (tap resumes). To restart you must lose or reload. Gap in the design |
| Tab hidden or ad playing | Hidden tab: pause card and `gameplayStop`. Ad: scene frozen and audio muted, resumes when the ad ends. Resume has no countdown: the run continues instantly on the tap that resumed (that press's release does not hop) |
| Ad fails to load | Not applicable: no break ads are called. Portal-side ad failure: not tested |
| Storage blocked or save corrupt | Blocked: memory fallback (5.4). Corrupt: `SafeStorage.get` returns the fallback (best 0) when the saved text is not valid JSON or has a different basic type than the fallback (`packages/core/src/storage.ts`), so a string in `best` reads as 0. Not tested for this game specifically |
| Resize or rotate | The canvas refits; the world widens up to 21:9. On touch, portrait pauses a running game and shows the notice; landscape again leaves it paused until a tap |
| Double tap or key mash | A press hops once on release. A second quick tap hops again, one lane each, so mashing walks up lanes; at lane 0 nothing happens. Pressing while already on the target lane does nothing. A press on the mute button or Skip is ignored for hop purposes (`muteHeld`) |
| Soft-lock possible? | No in the sim: the path lane guarantees a survivable lane in every column (tested). Ready mode waits for a tap forever, which is intended. Not tested: a player who holds without releasing: they drop once, then must release before they can act again |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| First run reaches 8 s | At least 4 of 5 new players survive 8 s on their first run | `?playtest=1` run length in the cold playtest ([game-quality-framework.md](../game-quality-framework.md) Stage 3); not run yet |
| Second run | At least 3 of 5 players press Retry after their first run | Same playtest |
| Dawn reached | Between 10% and 40% of runs by players with 5 or more runs | Same playtest; the bot proxy is 4 of 20 experts (status log, not re-run) |
| Hold-to-drop works on touch | A drop happens on 9 of 10 deliberate holds on a real phone | 10 deliberate holds on a phone; not done |
| Load | Under 5 s | Display test, already 2.8 s |
| Persona bands | Novice median 8 to 20 s; expert at least 5 of 20 at 40 s or more; expert dawn count at least 1 and under 20 | `npx vitest run games/moonlit-fang` (passing 2026-11-27) |

### 6.4 Status, risks and open questions

Doc type: as-built, 2026-11-27. Differences from the status log, trusted from the code: (a) Space is not "start only": it goes through the shared action key, so it hops and drops during play too. (b) The speed cap of 6.5 columns/s is listed as a tuning value, but a 60 s run reaches only 3.4. (c) The plan said gap size rises; it does not.

| Risk or question | Test that would answer it |
|---|---|
| No risk versus reward: path lane is safest and collects all moons (1.3) | Playtest: do players ever leave the path lane on purpose? Design fix: a moon on a non-path lane |
| Difficulty never reaches its maximum in a 60 s run (`k` about 0.61 at dawn), so the 12% bat chance is unused | Raise `rampColumns` down to about 177 and re-run the persona tests |
| Hold-to-drop with a fixed 0.25 s delay may feel slow or fail on touch | 10 deliberate holds on a real phone; measure input-to-drop |
| Hop fires on release, so the hop delay equals the press length; a long lazy press misses a column | Record press lengths in a playtest |
| Persona bots apply commands instantly; they do not model the 0.25 s drop delay, so the "expert reaches dawn" result is optimistic for drops | Add the hold delay to `src/sim/persona.ts` and re-run |
| Too similar to Ringhop (the plan's own risk) | Hook check against 3 live runners |
| One 60 s run and no progression may give no reason to return | Count second-run rate and returns on day 2 |
| No restart or menu on the pause card | Add the buttons or accept; check in playtest |
| Colour-only difference between bat and moon | Run a colour-blind simulator on a screenshot |
| Sound licence unconfirmed | Add the Kenney licence file (S3-29) |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | One verb-led sentence names the twist (tap hops up, hold drops, 60 s to dawn) |
| 0.2 | 1 | Device, orientation, session length bounds and iframe given, but the audience is "not known yet" |
| 0.3 | 1 | Names Ringhop and one genre reference, but no hook check exists and none was verified on a portal |
| 1.1 | 2 | Loop table gives timings, particle counts, sounds and points per step |
| 1.2 | 1 | Says honestly it is unproven and names the test, but evidence is bots only |
| 1.3 | 2 | States the dominant strategy (follow the path lane) and that there is no real trade-off |
| 1.4 | 2 | Table with press lengths, easing rate, shake, speeds, absence of forgiveness windows; input latency marked unmeasured |
| 1.5 | 1 | Stage table with real figures and the unused-maximum finding, but no difficulty-curve test exists to link |
| 2.1 | 1 | Table is honest that nothing unlocks, but there is little to describe |
| 2.2 | 1 | Arithmetic and drivers given; first session and runs per session are "not known yet" |
| 2.3 | 2 | Reward table with intervals and the missing long-term layer stated |
| 2.4 | N/A | No ad or purchase code exists in the game; the doc says where a break would go |
| 3.1 | 2 | Load 2.8 s measured, two taps to start, first reward 0.4 s, ghost hand and its skip described |
| 3.2 | 2 | Two ASCII wireframes with coordinates, priority list, text sizes including the 1 px miss |
| 3.3 | 2 | Table states what is done and what is not, including the missing reduced-motion and shape twin |
| 3.4 | 1 | Devices and notes given, but real-phone hold timing and portal iframe sizes are unknown |
| 4.1 | 1 | Brief and palette listed and tied to the mechanic, but the identity is plain shapes and the doc says art rules were not applied |
| 4.2 | 2 | Per-action table with counts, volumes, plus sources, licence gap, and what is silent |
| 4.3 | 1 | Names moments but admits none is verified and the cover and video status is unchecked |
| 5.1 | 2 | Renderer, sim split, shared parts and exactly what is and is not deterministic |
| 5.2 | 1 | Load and frame measured; bundle for this game and memory are not measured, frame time not measured during play |
| 5.3 | 2 | In, cut and next with reasons, one-person scope |
| 5.4 | 2 | Pause, ad, save keys, blocked storage and age rating each have actual behaviour; corrupt-value check is flagged unknown |
| 6.1 | 2 | Glossary and exact names, banned-word scan clean |
| 6.2 | 2 | Full edge-case table with actual behaviour and the missing restart, plus items marked untested |
| 6.3 | 1 | Pass lines given, but several lack a basis from real players and nothing has been run |
| 6.4 | 2 | Doc type, date, code-versus-log differences, ten risks each with a test |

**Total:** 41 of 52 (79%). **Result:** pass. **Gaps to close:** 0.2, 0.3, 1.2, 1.5, 2.1, 2.2, 3.4, 4.1, 4.3, 5.2 and 6.3 are 1s because no real player and no hook check exist: run the 5-player cold playtest with `?playtest=1`, a 3-game hook check, a bundle measure for this game and an in-run frame-time trace. The game itself should change: (1) add a real trade-off such as moons off the path lane; (2) add a restart and a Menu button to the pause card, plus a hold-free way to drop; (3) add a reduced-motion check to `Shake`, a shape difference between bat and moon, and re-tune `rampColumns` to about 177.
