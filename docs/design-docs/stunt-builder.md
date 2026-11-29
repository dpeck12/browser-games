# Scrapyard Climb design doc

- **Folder:** `games/stunt-builder` (in-game title and game id are Scrapyard Climb / `scrapyard-climb`)
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/stunt-builder.md](../games/stunt-builder.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it. No real player has played this game yet, so nothing below is playtest evidence.

## 0. Concept

- **Hook (one sentence, verb-led):** Hold to drive a wobbly junk car over hills, earn scrap for every metre, and bolt on better parts to climb steeper courses.
- **Audience and session:** Phone (landscape only) and desktop players who like hill-climb driving games. Touch: hold the right half of the screen for gas, the left half for brake. Landscape is enforced (`orientation: "landscape"` in `src/main.ts`). The code does not state a target session length; expected session length is not known yet. Played in a portal iframe or on itch; `docs/ROADMAP.md` records no portal listing for this game yet.
- **Nearest live games and the difference:** No hook check exists for this game ([research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers the five second-set games only). From general knowledge, not looked up in this session: Hill Climb Racing style browser games, and Happy Wheels style physics driving. The claimed difference is that traction control makes gas-only play wheelie instead of flip (`Car.control`, `src/sim/car.ts`), so a first-time player gets distance without learning balance first, plus a three-slot garage of named junk parts. Whether this reads as different at a glance is not known yet; the test is a hook check plus the thumbnail test in [game-quality-framework.md](../game-quality-framework.md).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

One run is the loop: press, drive, end, spend, press again.

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Start | First fresh gas press (right half, or Right / D / Up / Space) | Two tinted touch zones pulse while waiting; hint "Hold right side to drive . left side to brake"; ghost hand "Hold to drive" on a fresh save; engine blip (`SFX.engine`, sawtooth 70 to 120 Hz, 0.14 s, at most once per 0.35 s) | Run starts on the same press, once the portal SDK is ready | Distance counter starts |
| 2. Drive | Hold gas; ease off or brake to level the car; in the air gas tilts the nose up and brake tilts it down | Camera follows the car; HUD "d / 220 m" and "Best n m"; fuel bar if the booster is fitted; hint fades over 3 s | Course 1 is 220 m; at top wheel speed (12.6 m/s on stock wheels) at least 17.5 s, real time not measured | Passing the old best plays a chime and 14 confetti (`newBest`), only if a best exists |
| 3. Land jumps | Nothing | Dust (10 particles), landing thump scaled by airtime (0.5 to 1 volume), shake up to 0.3 | Only after 0.3 s or more in the air (`MIN_AIRTIME`, `src/events.ts`) | Feedback only |
| 4. Run ends | Nothing | Finish: confetti (40) and chime. Crash or flip: debris (36), crunch, shake 0.8. Stuck: soft sag sound. Panel after 1.2 s | Ends on finish line, head touching ground, tilt past 2.2 rad for 1.2 s, or under 0.25 m/s for 4 s (`RULES`, `src/sim/run.ts`) | Scrap: distance / 10, plus 30 + 20 x course index for finishing |
| 5. Spend or retry | Tap Retry / Next course / Garage; buy a part; Drive | Results panel: "n m of 220 m on Rusty Meadow", "+n scrap (you have n)"; garage buttons | Panel up to the player | New part or course unlock |

### 1.2 Why one loop is fun on its own

Intent: a single drive is a small physics toy with a visible goal (the flag at 220 m) and a "beat your best" marker, with no shop needed. Evidence so far is bot-only: holding gas alone on the stock car reaches more than 100 m of the 220 m course in 60 s (`src/sim/run.test.ts`, "just holding gas gets well into the first course"), and a scripted driver finishes courses 1 and 2 with the stock car. Whether a person finds a drive worth repeating before any upgrade is not known yet. Test: a 2-minute self-play on the stock car on course 1, then a cold playtest of 5 people logged with `?playtest=1` (not wired into this game, see 6.3), counting second runs.

### 1.3 Choices and risk versus reward

- **Gas, ease off, brake.** Gas drives; on the ground power fades once the nose is past about 26 degrees (0.45 rad) to a floor of 15% so a hill wheelies rather than flips. Brake on the ground reverses at half speed. In the air gas pitches the nose up and brake pitches it down, each stopped at about 34 degrees (0.6 rad) (`src/sim/car.ts`).
- **Booster timing.** The leaf-blower booster burns fuel whenever gas is held and fuel is left, for a total of 3 s per run (`boosterFuelS`). There is no separate boost button, so holding gas from the start spends the fuel on the 18 m flat start. A player must release gas to save it for a hill. Nothing in the game says this except the part blurb "Hold gas for a 3-second shove" and the fuel bar.
- **Upgrade order.** Three slots, one upgrade each: tractor tyres 40 scrap, old door chassis 60, booster 100 (`PARTS`). Total 200. No part has a stated downside in the code; whether any has a hidden one is not known yet.
- **Best known strategy:** the test driver holds gas, lets go when the nose is above about 43 degrees (tilt under -0.75 rad), and levels out in the air. It finishes all three courses with the full kit and the first two with the stock car. Gas-only is not shown to finish any course (it passes 100 m on course 1). So brake and air control matter somewhere, but where is not measured. Test: a gas-only bot against each course, and one bot per single upgrade.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Physics step | Fixed 60 Hz, solver iterations 8 and 3, gravity 10 m/s2 | `FixedStep` in `packages/core/src/loop.ts`; `src/sim/run.ts` |
| Input to response | Motor speed set in the same step as the press (at most 16.7 ms); torque then builds physically. End-to-end latency measured: not known yet | `Car.control`, `src/sim/car.ts` |
| Engine | Max wheel speed 30 rad/s, engine torque 14, brake torque 30, coasting torque 0.6 | `CAR`, `src/sim/car.ts` |
| Suspension | 4.2 Hz, damping 0.65 | `CAR` |
| Traction control | Power x(1 - (noseUp - 0.45) x 2.5) when grounded and noseUp over 0.45 rad, minimum 0.15 | `Car.control` |
| Air tilt | Torque 5 on the chassis, stopped at 0.6 rad each way | `CAR.airTilt` |
| Wheels | Stock radius 0.42 m, friction 1.0; tractor tyres 0.6 m, 1.25 | `CAR` |
| Chassis | Half length 1.05 m (trolley) or 1.45 m (door) | `CAR` |
| Booster | Force 0.9 x car mass x 10 along the chassis, 3 s of fuel per run | `CAR` |
| Forgiveness | Held finger after Retry, Drive or resume gives no gas until lifted and pressed again (`InputGate`); no coyote time or buffer | `src/gate.ts` |
| Camera and shake | Camera follows the car at 58 px per metre; shake on landing (max 0.3), crash (0.8); none on gas. Hit-stop: none | `src/render.ts`, `src/play.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Rusty Meadow, 220 m | Hill height ramps 0.8 to 2.4 m, steepest slope 0.45 (about 24 degrees), no bumps, net climb 0.02 per m, seed 11 | `COURSES`, `src/sim/terrain.ts` |
| Junk Valley, 320 m | Hills 1.5 to 4.5 m, slope 0.62 (about 32 degrees), bumps 0.1, climb 0.04, seed 23 | same |
| Crash Canyon, 420 m | Hills 2.5 to 6.5 m, slope 0.85 (about 40 degrees), bumps 0.22, climb 0.06, seed 37 | same |

Every course has an 18 m flat start and a 25 m flat finish; hill control points sit every 7 to 13 m. Tests: the full kit finishes all three, the stock car finishes the first two (`src/sim/run.test.ts`). The old status-log wording that the stock car "narrowly fails" Crash Canyon is not asserted by any test. There is no curve test for this game (compare [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md), which covers other games). With only 3 courses and 3 upgrades, nothing varies a course between visits: the same seed gives the same hills every time.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Course 1 with the stock car, 0 scrap | Default |
| Minute 5 | Garage with the 40 scrap tyres in reach (a finish on course 1 pays 30 + floor(distance / 10), about 52); course 2 if course 1 was finished. Estimate; run length is not measured | Scrap from runs; finishing a course unlocks the next |
| Minute 15 | Course 3 after finishing course 2 (pays about 82); all 200 scrap of parts needs about three or four runs of scrap. Estimate | Finishing courses |

### 2.2 Playtime and replay

- First session: not known yet. A clean run is at least 17.5 s on course 1, 25 s on course 2 and 33 s on course 3 (course length over 12.6 m/s top wheel speed on stock wheels; a lower bound from the constants).
- Runs per session: not known yet.
- Time to see everything: three courses and three parts; likely under 30 minutes. Estimate, not measured.
- Replay drivers: best distance per course (HUD and a flag on the track), scrap, retrying for a finish. After all 200 scrap of parts is bought, scrap has no use. There is no endless mode, stars, daily course or ending screen (all in the status log's "Planned, not built").

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Engine blip | Fresh gas press | At most every 0.35 s |
| Landing thump, dust | Landing after 0.3 s or more airtime | Per jump |
| New-best chime and confetti | Passing the previous best distance | Once per run |
| Scrap payout, results panel | Run ends | Per run |
| Purchase click, new part or course | Buying a part; finishing a course | Every few runs early; ends after 200 scrap |

### 2.4 Monetisation

Ads only, no purchases and no rewarded ads. `RunBreaks` counts each run end (`runEnded()` in `endRun`); `beforeNextRun()` runs when Retry, Next course or Drive is tapped (`startFromMenu`) and asks for a break only on every second run with at least 90 s since the last. Never before the first run, never on resume from pause, never while driving. Garage purchases trigger nothing. A failed ad call returns false and the run starts. The itch driver has no ads (`packages/portal/src/itch.ts`). Planned and not built: double scrap, try a locked part, continue from the crash point (status log).

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.6 s to the first drawn screen, 269 KB transferred (display test, throttled Chromium iPhone 15 landscape, CPU 4x slower, 4 Mbit/s, 25 Nov, before the 26 Nov changes; `docs/display-test-perf.md`). The first press is ignored until the portal SDK is ready (`sdkReady`; the hint reads "Loading..." until then; worst case the 8 s `INIT_TIMEOUT_MS`). There is no title card: the first fresh gas press starts the run. First reward: the engine blip on that press, then the distance counter; the first scrap is shown at the end of the first run, whose length is not known yet.
- What teaches the game: the two pulsing zones (right half primary colour for gas, left half dark for brake), the hint line, and a ghost hand pressing the middle of the gas zone with "Hold to drive". The demo shows only while the run waits for its first press with the portal ready; a real gas press completes it, Skip ends it (and locks input until that finger lifts); it shows once per save (`src/teach-demo.ts`).

### 3.2 Screens and hierarchy

Screens: ready (waiting for first press), driving, ending (1.2 s), results, garage, pause. No title screen.

```
Driving screen (1280 x 720 design px)
+------------------------------------------------------------------------------------+
| +-------------------+                                       [ mute ] [ pause ]      |
| | 135 / 220 m  (32) |                                         88x88     88x88        |
| | Scrap 52  Best 98 |  (28 px)                                                       |
| +-------------------+                                                                |
| [=====fuel=====]   (only with booster)                                               |
|                                                                                      |
|            /\          o  flag at your best distance                                 |
|     _____ /  \_   ___/ \____   [truck, camera follows, 58 px per metre]              |
|    /  [car]      \_/         \____                                                  |
|   Hold right side to drive . left side to brake   (88% down, fades 3 s after start)  |
+------------------------------------------------------------------------------------+
Ready state: left half (below y=160) tinted dark, right half tinted primary, both pulsing.
```

```
Results screen (panel 880 x 440 at y=110) and garage (panel up to 1200 x 688 at y=16)
+------------------------------------+   +-------------------------------------------+
|              FLIPPED!   (52 px)    |   | GARAGE                    [mute]          |
|  97 m of 220 m on Rusty Meadow     |   | Scrap: 52                                 |
|  +9 scrap  (you have 61)           |   | [Bin-lid wheels]   [Tractor tyres . 40]   |
|  You can afford an upgrade in the  |   | [Shopping trolley] [Old door . 60]        |
|  garage!                           |   | [Nothing]          [Leaf-blower . 100]    |
|  [ Retry 340 ]    [ Garage 340 ]   |   | [Rusty Meadow][Junk Valley][Locked]       |
+------------------------------------+   |                [ Drive! 340 ]             |
                                         +-------------------------------------------+
Retry becomes "Next course" after a finish when a later course is unlocked.
```

What the player must read, in priority order:
1. The car and the ground ahead.
2. Distance / course length and best distance (HUD panel, top left; flag on the track).
3. Fuel bar (only with the booster).
4. The control hint (ready state and first 3 s of driving).
5. Results: how far, scrap earned, whether an upgrade is affordable.

Text sizes: distance 32, scrap line 28, hint 32, garage part labels 28 with 31 px blurbs, panel titles 52, buttons 40. The 28 px scrap line and part labels are under the 31 design px minimum in [design-system.md](../design-system.md). Pause and mute 88 x 88; Retry, Garage and Drive buttons 88 high (garage part buttons 92, course buttons 88).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Truck is blue with ink outline against sand tones; the touch zones are named in the hint text, not by colour alone; best-distance flag has a shape | Garage state (equipped, owned, locked) uses fill colour plus a check mark and the word "Locked"; no other cue. Course 3 difficulty is shown nowhere |
| Text size | Theme scale 88 / 52 / 40 / 32 / 31 | Scrap line and garage labels are 28; no text-size setting |
| Controls | Touch halves, mouse, or keys (Right / D / Space / Up gas, Left / A / Down brake); gas wins if both | No remapping; one pointer, so gas and brake cannot both be touched; hold-only with no toggle |
| Audio cues | Each cue has a visual twin (dust, debris, confetti, fuel bar) | The engine blip fires on press only (no continuous engine sound), so deaf players lose nothing, but there is no caption for the sounds |
| Motion | Screen shake is turned off when the browser asks for reduced motion (`src/play.ts`, read once at start) | Particles, camera motion and the pulsing zones are not reduced; a change made mid-session is not picked up. Mute button and M key exist |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Hold right half = gas, left half = brake (whole screen height) | Landscape only; upright shows a rotate notice and pauses a run; safe-area insets respected by `Game`; wide screens expand sideways to 21:9 |
| Desktop | Mouse hold on either half, or keys; Esc / P pause; M mute | 16:9 design 1280 x 720. The game is created with `actionKeys: []` so only a pointer decides which half is held; keys are read one by one (`src/main.ts`, `src/play.ts`) |
| Portal iframe | As desktop | `e2e/iframe.spec.ts` covers 800x450, 907x510, 1280x720, 1920x1080; not rerun for this doc |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting workshop, mood playful, mode light, energy high. In `src/theme.ts`: light sand background (`#ffd5b4`), blue primary (`#0465af`), brown accent (`#873d02`), Fredoka and Nunito, ink outlines. The scene is a desert-toned scrapyard: sky, far dunes, sand ground with a scrub-grass crest, a blue truck with an accent-coloured cabin (`src/render.ts`). The junk parts (bin-lid wheels, shopping trolley, old door, leaf blower) carry the joke and are also the upgrade names, so the look and the shop say the same thing.

**Identity among the three physics games (#247, written 28 Nov 2026).** Scrapyard Climb is the upgrade driver. Stays a single vehicle on a long course whose progress is parts bought between runs. It must not get a timer or an opponent (that is Floppy Knights' territory) or a planning phase with stars (Topple Crew's); fuel and terrain are its pressure. Its camera follows the car and no other game's does. The table is the same in the other two docs ([ragdoll-duel.md](ragdoll-duel.md), [stunt-builder.md](stunt-builder.md), [demolition.md](demolition.md)); each row is read from the code or the doc of that game.

| | Floppy Knights | Scrapyard Climb | Topple Crew |
|---|---|---|---|
| Role | Comedy fighter | Upgrade driver | Calm puzzle |
| Input | Tap to swing, hold to brace (two states) | Hold right half for gas, left half for brake | Place 2 or 3 charges, then one tap to blow |
| Camera | Fixed arena, zoom 1.3 | Follows the car, 58 px per metre | Fixed, the level fits the screen |
| Tempo and pressure | 30 s rounds, best of three, timed | One long drive per course, soft pressure from fuel and terrain | Untimed planning, then about 3 s of spectacle |
| Scoring | Rounds won | Scrap per metre, spent on parts | 1 to 3 stars from the share of blocks on the pad and a spared cottage |
| Music (`music-presets.ts`) | 118 bpm, mixolydian | 108 bpm, minor pentatonic | 80 bpm, major (was 100 on 28 Nov 2026, changed under #247 so the calm game is the slowest) |

What is **not** done: the portfolio check in [feel-profiles.md](../feel-profiles.md) found the three share the "playful" mood (Fredoka) and that Topple Crew and Scrapyard Climb sit at tempos within 12 bpm of four other games. Moving Topple Crew to the calm mood and Scrapyard Climb to the mechanical mood is proposed in the comment on #253 and is not applied, because it restyles live games. Nobody has played the three side by side; the test is a 10-minute session on each and the question "which one was it?" asked of 5 people with the title hidden.

**Art direction: Soft toy (#270, restyled 29 Nov 2026, [art-directions.md](../art-directions.md)).** The brief gains `art: "toy"`: `src/theme.ts` keeps Fredoka 700 and Nunito 600 (31 KB) and takes the Soft toy shape language: radius 28, panel 32, outline 5, lip 8, object rounding 0.4, lit lighting. Colours are unchanged (sand `#ffd5b4`, blue `#0465af`, brown `#873d02`). `src/render.ts` now draws the truck as toy parts (`toyPoly`: a darker lip one step lower, the fill, a gloss shape and a thick outline), the tyres with `drawToyDisc`, pill clouds with a lip in the sky, junk piles as fat blocks, and the ground with a darker lip under the crest, a gloss line and three faint strata bands. The garage buttons in `src/play.ts` gain a gloss bar. The camera, car size, sim, 88-unit tap targets and first-minute flow are untouched. Critique 29 Nov (self-scored): hierarchy 2, depth 2, cohesion 2, thumbnail 2, total 8 of 12. The truck is still small on screen; that is a camera question, not part of this ticket.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Gas press | None specific | Engine blip (rate limited to 0.35 s) |
| Booster lights | Fuel bar drains | Rush (sine 200 to 600 Hz, 0.3 s) |
| Landing after 0.3 s airtime | Dust, shake up to 0.3 | Thump, volume 0.5 to 1 by airtime |
| Pass previous best | 14 confetti | Chime (`SFX.star`) |
| Crash or flip | 36 debris, shake 0.8 | Crunch (`SFX.crash`) |
| Stuck | None | Soft sag |
| Finish | 40 confetti | Rising chime |
| Buy a part | Button changes state | Coin click |

Audio sources and licences: all sound is synthesised in the browser (`src/sfx.ts`, nothing to license). Music is the procedural `scrapyardClimb` preset (108 bpm, minor pentatonic, volume 0.19, `packages/core/src/music-presets.ts`), on only while driving; silent in ready, results, garage, pause and ads. Not checked: the recorded-audio-only rule applied to Merge Dock for Playgama (commit 1370503 subject, "Playgama 3.3.1, 3.3.2"); if this game goes to Playgama that needs checking. Loudness not measured.

### 4.3 Shareable moments

Built for it: confetti on finish and a flag at your best distance; a long jump or a flip with debris is the likely clip. There is no replay or screenshot button. Store assets: `games/stunt-builder/store/thumbnail-1080.png` and three screenshots; `release/itch-covers/stunt-builder-cover-*.png` in four sizes. No GIF cover exists for this game. Whether the covers read at 150 px is not known yet (thumbnail test).

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS draws shapes; planck (Box2D) runs the car: wheel joints with spring suspension and motors, a chain shape for the ground, a head circle that ends the run on contact. Physics is the point: the suspension, wheelies and flips are the game. Core parts used: `Game`, `FixedStep`, `Rng`, `GameAudio`, `MuteButton`, `MusicBed`, `Shake`, `Particles`, `TeachOverlay`, themed `Button`, `drawPanel`; `@bg/portal` `RunBreaks`. The sim (`src/sim/`) is rendering-free and fixed-step at 60 Hz. Terrain comes from `Rng(seed)` (11, 23, 37), so the same course gives the same hills and the same bot result every time; this is what lets tests prove each course is finishable and would support a daily course later. A planck simulation is only repeatable on the same engine build and inputs.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.6 s to first drawn screen, 269 KB transferred (25 Nov, before the 26 Nov changes; throttled Chromium) | `node e2e/perf-report.mjs`, `docs/display-test-perf.md` |
| Frame rate | 60 fps | Median 16.7 ms, p95 50.1 ms on the idle first screen (worst of the 16 games, cause not known); the 25 Nov scoring doc saw a 49.9 ms median in a headless perf JSON, also unexplained | same; `docs/game-scores-2026-11-25.md` |
| Bundle size | 918 KB gzip per build | Not listed per game; all 90 portal builds are within budget, largest 311 KB (`docs/performance.md`) | `npm run perf:bundle` |
| Memory | Not set | Not known yet | Test: heap snapshot after 10 runs on course 3 |
| Worst-case entities | Not set | 3 car bodies; ground chain of about 255 points (course 1) to 456 (course 3); particle pool capped at 260 | Counted from `src/sim/terrain.ts`, `src/render.ts` |

Frame time while driving on a real low-end phone is not known yet. Test: phone check on course 3 with the booster lit.

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 3 courses, 3 upgrades, garage, scrap, save | In | Built |
| Sound cues, music, mute, juice, InputGate, ghost-hand teach, RunBreaks | In (26 Nov) | Status log |
| Free-form building and a top-down view | Cut | Status log: fixed slots, side view only |
| Per-upgrade effect check and a booster that does not burn on the start flat | Next (proposed in this doc) | Found while writing: only the full kit is tested |
| 10 to 15 parts with trade-offs; 3 themed areas x 8 courses | Planned | Content is the weakest line |
| Stars, endless distance mode, daily seeded course | Planned | Gives scrap a long-term use |
| Rewarded ads (double scrap, try a locked part, continue) | Planned | Revenue; none built |
| Offline scripted-driver check of generated courses | Planned | Only one test bot exists |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden pauses only while driving; upright phone pauses; `onAdStart` sets `game.paused` and mutes; resume waits for a tap, runs no ad and locks input until the finger lifts. `gameplayStart` on the first gas, `gameplayStop` on run end and pause |
| Ad calls | `portal.commercialBreak()` via `RunBreaks` only; `rewardedBreak` unused |
| Saved data (keys, contents) | Namespace `scrapyard-climb`: `progress-v1` = `{ scrap, owned[], loadout, unlocked, best{}, course }`, written at run end and on garage actions; teach flag `first-run`; mute setting (shared) |
| Storage blocked | `SafeStorage` memory fallback; progress lost on reload; game runs |
| Age rating | No rating declaration recorded for this game. Content has no violence beyond car crashes. CrazyGames checklist asks for PEGI-12 (`docs/crazygames-checklist.md`) |

## 6. Document quality

### 6.1 Glossary and exact names

- **Run:** one attempt at a course, from the first gas press to finish, crash, flip or stall. **Course:** one of Rusty Meadow, Junk Valley, Crash Canyon (`COURSES`).
- **Scrap:** the currency; distance / 10 per run, plus 30 + 20 x course index for a finish. **Part slots:** wheels, chassis, extra; each has a free stock part and one upgrade.
- **Crashed:** the head touched the ground. **Flipped:** tilt past 2.2 rad for 1.2 s. **Stuck:** speed under 0.25 m/s for 4 s with no brake held.
- **Best:** furthest distance in metres, saved per course id (`best`).
- Units: metres, y down, 58 px per metre on screen; design stage 1280 x 720 px.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Crash, flip or stall: sound, 1.2 s of the crash playing out, then the results panel with the distance and the scrap still earned (distance / 10) |
| Restart mid-run | No restart control while driving. Pause then resume only. Leaving the page mid-run loses that run's scrap (scrap and best are saved at run end) |
| Tab hidden or ad playing | Hidden tab pauses only in driving (not in ready, ending or results). Ad: game paused and muted |
| Ad fails to load | `RunBreaks` swallows the error and returns false; the run starts |
| Storage blocked or save corrupt | Blocked: memory fallback. Missing fields: defaults (`loadProgress`). Not handled: wrong types inside a field (for example a string `scrap`) are not checked per field |
| Resize or rotate | Panels are rebuilt on resize; the teach demo restarts on resize; the run continues; upright phone pauses a drive |
| Double tap or key mash | Retry, Next and Drive set mode "busy" and clear the buttons before the ad await, so a second tap does nothing; buying an owned part just equips it; a finger held after Retry gives no gas until lifted (`InputGate`) |
| Soft-lock possible? | Not found: stock car finishes courses 1 and 2 (bot test), and scrap earned by crashing (distance / 10) lets a player buy parts for course 3. A player can hold brake while stopped to avoid the stuck timeout but can still pause. Grinding scrap is slow but possible |

### 6.3 Success measures

All are proposed targets (not yet measured). The Stage 3 lines are from [game-quality-framework.md](../game-quality-framework.md).

| Measure | Pass line | How measured |
|---|---|---|
| Start unaided | 4 of 5 cold testers press gas within 20 s of load, no help | Silent recording; `?playtest=1` once wired in (`packages/core/src/playtest.ts`; only five other games call `attachPlaytest` today) |
| Second run | 3 of 5 testers start a second run | Same |
| Median session | 8 minutes or more | Same; portal dashboard after launch |
| First finish | 3 of 5 testers finish course 1 within 5 runs | Same |
| Garage use | 3 of 5 buy a part before their 6th run | Same |
| Bots | Full kit finishes all 3 courses; stock finishes the first 2 | `src/sim/run.test.ts` from PowerShell |

### 6.4 Status, risks and open questions

Doc type: as-built, 2026-11-27, commit e9c712f. The status log's "three purchasable parts, not nine" matches the code; the older scores doc said nine parts. The log's "Stage 2 score" is a desk score from before the 26 Nov changes.

| Risk or question | Test that would answer it |
|---|---|
| Gas-only may be close to optimal on easy courses, leaving brake and air control with little use | Bots: gas-only, gas with air control, and the test driver, on all three courses; compare finish rate and time |
| Booster fuel is spent on the flat start if gas is held from the start, so the upgrade may be wasted for most players | Bot with and without gas release on the start flat; measure finish rate with only the booster |
| No part has a downside; each upgrade may simply be better, leaving no real choice | Bot per single upgrade on each course |
| After 200 scrap there is nothing to spend on and no ending screen | Cold playtest: do testers keep driving after the last purchase? |
| Run length is unknown, so session length and ad cadence are unknown | Time 10 bot runs and 5 human runs per course |
| Idle frame p95 of 50.1 ms, cause unknown | Repeat `perf-report.mjs` on a machine with a GPU; trace one run |
| Text at 28 px under the 31 px minimum; partial reduced-motion support | Layout test with the text rule; add particle reduction |
| Synthesised audio against recorded-audio rules on some portals | Read each target portal's rule before submission |
| Whether a person finds a drive fun with no meta | Cold playtest, 5 people |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook sentence is verb-led and names the loop (drive, earn scrap, bolt on parts, climb) |
| 0.2 | 1 | Landscape and touch halves are stated but session length and device mix are not known yet |
| 0.3 | 1 | Names Hill Climb Racing and Happy Wheels from general knowledge and says no hook check exists |
| 1.1 | 1 | Table gives sounds, counts and end conditions, but run length in seconds is only a lower bound, not measured |
| 1.2 | 1 | Intent plus two bot facts; people-level fun untested with the test named |
| 1.3 | 2 | Gas, brake, air tilt, booster timing and upgrade order with numbers, the test driver as best known strategy and the booster finding |
| 1.4 | 2 | 1.4 table lists motor, torque, suspension, traction, air tilt, booster, gate, camera, shake and that there is no hit-stop |
| 1.5 | 1 | Course table has numbers, but no curve test and no variation between visits |
| 2.1 | 1 | Table filled with estimates; no measured run length |
| 2.2 | 1 | Lower-bound times and replay drivers; first session and runs per session not known yet |
| 2.3 | 2 | 2.3 table with trigger and interval for each reward, including that scrap ends at 200 |
| 2.4 | 2 | Who triggers an ad, cadence, failure behaviour, no-ad driver and unbuilt rewarded ads |
| 3.1 | 1 | 2.6 s load, the SDK wait and the teach demo are given, but time to first meaningful reward is not measured |
| 3.2 | 2 | Driving, results and garage wireframes from the UI code, priority list, admitted 28 px text |
| 3.3 | 2 | Table states what is done (shake off for reduced motion) and what is not, including particles and the one-pointer limit |
| 3.4 | 1 | Device table complete, iframe results for this game not rerun |
| 4.1 | 2 | Brief, hex colours, fonts and how the part names tie look to shop |
| 4.2 | 2 | Per-action feedback table, audio source, music preset, silent states and the Playgama caveat |
| 4.3 | 1 | Admits no replay or screenshot feature; candidates and covers listed but untested |
| 5.1 | 2 | Why planck, which core parts, what is seeded and why it matters (provable courses, daily course later) |
| 5.2 | 1 | Load and frame figures cited, but pre 26 Nov, idle screen only, an unexplained 50.1 ms p95, no memory or per-game bundle |
| 5.3 | 1 | In, cut, next and planned with reasons, but reasons for the planned items are thin |
| 5.4 | 2 | Table covers pause, ad calls, save keys and contents, blocked storage and rating gap |
| 6.1 | 2 | Glossary defines run, scrap, crash, flip, stuck, best and units; no banned words in prose |
| 6.2 | 2 | Eight situations with real behaviour, including the untyped save fields and the soft-lock analysis |
| 6.3 | 1 | Pass lines are proposed only; `?playtest=1` is not wired into this game |
| 6.4 | 2 | As-built, date, each risk paired with a test |

**Total:** 41 of 54 (76%). **Result:** pass. **Gaps to close:** Doc: 0.2, 0.3, 1.1, 1.2, 1.5, 2.1, 2.2, 3.1, 3.4, 4.3, 5.2, 5.3, 6.3 are 1 because run length, session length and competitors were never measured (time 10 bot runs and 5 human runs, run the hook check and iframe test, wire in `?playtest=1`, re-measure frame time while driving). Game: (1) add a boost button or stop the booster burning fuel on the flat start, and test each upgrade alone; (2) give scrap a use after 200 (more parts, stars, endless or daily) and add an ending; (3) finish reduced-motion (particles) and raise the 28 px text to 31.
