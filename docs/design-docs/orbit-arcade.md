# Ringhop design doc

- **Folder:** `games/orbit-arcade` (in-game name Ringhop, game id `ringhop`)
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/orbit-arcade.md](../games/orbit-arcade.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it. No real player has played this game yet, so everything called "novice", "average" or "expert" below is a bot persona, not a person.

## 0. Concept

- **Hook (one sentence, verb-led):** Tap to hop out a ring and hold to drop in a ring, weaving a ship round a planet's three orbits through debris, comets, laser gates and black holes to grab stardust and beat your best score.
- **Audience and session:** Arcade players on phone or desktop, landscape (`orientation: "landscape"`, GamePix build `"any"`, `src/main.ts`). Played in a portal iframe (CrazyGames is the lead portal in the status log) or on itch.io. A run lasts about 21 s for a novice persona (`src/sim/personas.test.ts`) and 46 to 58 s for average and expert personas in older roadmap numbers quoted in `docs/game-quality-framework.md`; a session length with real people is not known yet. The portal target is 10 minutes of play, which at 21 s a run means around 25 runs; the test is the cold playtest in 6.3.
- **Nearest live games and the difference:** From [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) (search snippets only, not play-tested): Orbivert (one button reverses a runner's orbit past gates), Nexusorbiter (tap reverses the orbit), Sticky Orbit (leap between rotating planets) and O-VOID (jump inside a spinning circle). Ringhop keeps the ship on one planet and changes ring (hop out, hold to drop in) instead of reversing direction, with hazards that move at their own speeds. The hook check's verdict is "moderately distinct, crowded space"; its open task is to make the three rings and the hop visible in the first second and on the cover.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Read | Looks for gaps. A hazard first shows as a red ring marker on its ring. | Ship circles at 1.5 rad/s (one lap 4.2 s). Telegraph marker for 0.75 s, then the hazard goes live. | 0.75 s warning per hazard (`TUNING.telegraph`) | None |
| 2. Hop | Presses anywhere (or Up, Down, Space). A press hops out one ring at once; holding 0.25 s or more turns it into a drop in. | Ship slides between rings at 1100 px/s (75 px between rings takes 0.07 s), small puff, scale pulse, hop sample (Kenney CC0). | Hop out: next 1/60 s step. Drop in: 0.25 s hold. | Survives |
| 3. Grab | Steers onto a stardust diamond (radius 13 px, up to 3 on screen, one every 2.4 s, gone after 7 s). | Sparkle burst, counter pulse, pickup sample. | A diamond about every 2.4 s | 50 points each |
| 4. Crash | Touches a live hazard. | 0.07 s hit-stop, shake (trauma 0.85), 28-particle burst, crash sample, 0.7 s pause. | 0.7 s | Score and stardust banked |
| 5. Retry | Taps Retry (one tap; no second tap unless an ad played). | Game-over panel, then the ship is orbiting again. | Under 1 s with no ad | New run |

Score is 10 per second survived plus 50 per stardust (`TUNING.pointsPerSecond`, `pointsPerDust` in `src/sim/orbit.ts`).

### 1.2 Why one loop is fun on its own

One run needs no unlocks: three rings, one button, a hazard stream that gets denser with time. Instant retry and a score make "one more go" the whole pull. The evidence is bot-only: a look-ahead bot survives the spawn patterns (so a way through always exists), and persona bots show a novice median run of 20.6 s to 24.7 s ([difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md)). Whether a person finds the loop worth repeating is not known yet; a 2-minute self-play and 5 cold playtests with `?playtest=1` (wired for itch and local builds in `src/main.ts`) would settle it.

### 1.3 Choices and risk versus reward

- **Which ring.** The ship moves at the same angular speed on every ring, so each ring is a lane of a different length with its own hazards. Which ring is safest is not known yet; the bot is the only evidence and the doc has no per-ring survival figure. A per-ring death count from the saved run log (`recent[].ring`) would settle it.
- **Risk for points.** Stardust is worth 50 points, five seconds of survival, and spawns on a random ring 1.5 to 4.5 rad ahead of the ship, so grabbing it can mean crossing a busy ring. It also raises the score faster, which brings satellites, gates and black holes in sooner (they are unlocked by run score).
- **Hop timing.** Hopping out is instant; dropping in costs a 0.25 s hold. A hold from the middle ring first hops out to the outer ring and then drops two rings in net one ring (command -2), so every drop in briefly passes the outer ring.
- **Best strategy.** Not known yet. Stay on one ring and hop only for gaps and dust is the obvious plan, and nothing in the code punishes it except hazard geometry. A daily mission can ask for time on the outer ring (see 2.3), which pushes players off that default on those days. A test that would settle it: run the bot with a "never leave the starting ring" policy and compare median run time.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Ring radii | 125, 200, 275 px | `src/sim/orbit.ts` (`TUNING.ringRadii`) |
| Ship speed | 1.5 rad/s, counter-clockwise; 55% inside a black hole's 0.8 rad pull arc | `TUNING.shipSpeed`, `holeSlow`, `holePullArc` |
| Hop speed | 1100 px/s radial | `TUNING.hopSpeed` |
| Hold to drop in | 0.25 s | `TUNING.holdToDrop` |
| Hit radii | ship 11, debris 16, comet 13, dust 13, satellite 21, gate half-width 9, hole 11 px | `TUNING` |
| Fixed step | 1/60 s with `FixedStep` and a `CommandBuffer` so a zero-step frame cannot drop a tap | `src/play.ts`, `src/cmd-buffer.ts` |
| Input to response | Press read in the frame, command applied by the next step (at most 16.7 ms later), ship reaches the next ring about 70 ms after that. Real device latency not measured: not known yet. | `src/sim/orbit.ts` (`TapHold`) |
| Render smoothing | Ship and hazards are interpolated by the step alpha | `src/interp.ts` |
| Crash feedback | Hit-stop 0.07 s, shake max 14 px with trauma 0.85, 0.7 s crash pause | `src/play.ts` |
| Revive | After a rewarded Continue: hazards within 1.2 rad cleared, 2 s shield | `TUNING.reviveShield`, `revive()` |
| Forgiveness | None built in: no coyote time. The 0.75 s telegraph and fairness rules (below) are the forgiveness. | `src/sim/orbit.ts` |

Fairness by construction (`src/sim/orbit.ts`): no spawn within 1.2 rad ahead of the ship on its own ring; no spawn where both other rings already have a hazard within 0.6 rad; gates leave one ring open and nothing spawns in the opening; satellites and black holes spawn only where nothing is near on any ring; a black hole only slows the ship, it never moves it.

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| 0 to 12 s | Slow debris only; first hazard at 1.8 s, slow and head-on on a ring the ship is not on | `TUNING.firstSpawnAt`, `debrisSpeed` |
| From 12 s | Comets (speed 2.1 to 2.9 rad/s, always head-on) join, share rising to 45% | `cometFrom`, `cometShareMax` |
| 0 to 90 s | Spawn gap eases from 1.75 s to 0.9 s; most hazards on screen from 3 to 6 | `spawnGapStart/End`, `maxHazardsStart/End`, `rampTime` |
| Score 400 (Home Orbit) | Satellites: big, slow blockers, 12% of new hazards | `HOME_RULES`, `satelliteShare` |
| Score 700 | Laser gates: block two rings, open ring always reachable, one at a time, 13% | `gateAt`, `gateShare` |
| Score 1000 | Black holes: slow the ship, deadly only at the centre, one at a time, 8% | `holeAt`, `holeShare` |
| Ember Belt (best 600) | Same hazards from scores 250, 450, 800 | `src/worlds.ts` |
| Void Rim (best 1200) | From scores 150, 300, 500 | `src/worlds.ts` |
| Brand-new save | Score-gated hazards arrive 1.6 times later, fading to normal as best score reaches 600 | `rulesFor()` in `src/worlds.ts` |

Persona results (bot, 40 seeds each, `src/sim/personas.test.ts`): novice median 20.7 s Home, 20.6 s Ember, 21.9 s Void, 24.7 s on a brand-new save. Personas react after 0.35, 0.2 and 0.1 s and miss 15%, 5% and 0% of decisions. The look-ahead bot survives 60 s on at least 11 of 12 seeds in every world and 75 s on all 12 in Home Orbit (`src/sim/hazards.test.ts`). The curve is a measured bot curve, not a player curve. What stops one dominant strategy: the fairness rules limit walls, but nothing forces ring changes (see 6.4).

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Home Orbit, Classic ship, Spark trail, three daily missions, ghost-hand tips for hop and drop | nothing |
| Minute 5 | A first Hangar item: Scout costs 15 stardust and a novice persona collects about 7 a run, so about 3 runs; easy missions (stardust 8, hops 40, 3 runs, survive 20 s) are within 3 to 5 runs | stardust banked per run |
| Minute 15 | Ember Belt at best score 600 (a novice persona's run is about 560 points, so it can be near); Ember ship (50) and Frost trail (30) within reach; daily streak running | best score, stardust |

These come from persona arithmetic (`src/shop.test.ts`, `src/missions.test.ts`), not from timed players. Void Rim needs best 1200; the whole Hangar is 1,115 stardust (about 90 average runs, `shop.test.ts` asserts at least 50).

### 2.2 Playtime and replay

- Run length: about 21 s (novice persona, `src/sim/personas.test.ts`); 46 s (average) and 58 s (expert) are older roadmap numbers quoted in `docs/game-quality-framework.md`, from before the 26 Nov recalibration. A person's first session is not known yet.
- Replay drivers: best score, 10 cosmetic items (ships and trails), 3 worlds, 3 daily missions, a daily streak.
- Hours to see everything: Hangar needs about 90 average runs, roughly 70 minutes of play at 46 s a run if bots are right; not measured with people.
- A "daily orbit" (same seed for everyone) was in the original plan and is not in the code: run seeds come from `Date.now` (`nextSeed()` in `src/play.ts`).

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Hop puff and sound | Every ring change | Several per second at peak |
| Stardust sparkle, 50 points | Pick up a diamond | About every 2.4 s of supply |
| Score tick | Survival | 10 points per second, shown live |
| New best fountain | Beat the best score | Once per record |
| Mission reward | Finish a mission | 10, 20 or 40 stardust, plus 30 for all three; paid at the end of that run |
| Streak bonus | First mission of a day | 5 stardust per streak day, capped at 7 days (35) |
| Hangar unlock | Balance reaches a price | A badge "Hangar NEW" appears; end-of-run bar shows progress to the cheapest unowned item |
| New world | Best score 600 or 1200 | Twice in total |

Short-term hits (dust, score) sit against long-term goals (Hangar, worlds, streak). Missions use the player's own clock, so changing the date claims a new day's missions (status log).

### 2.4 Monetisation

No purchases; the Hangar is cosmetic and bought with stardust only (`src/shop.ts`). Ads: `playBreak` on the Play button (only GameDistribution plays a pre-roll); `commercialBreak` on every Retry and Menu tap, with no cadence of its own, so it relies on the portal SDK's throttle (CrazyGames: about one per 3 minutes per the status log). A player who dies at 3 s and taps Retry still triggers a request, and Menu does too. Rewarded: "Continue" after a crash, offered only if the run lasted 15 s or more and only once per run; it is optional and shown on its own screen before the game-over screen, so it never shares a screen with an ad break. If the rewarded ad fails, the player lands on game over and the Continue offer is spent (`continued` is set before the ad is requested). Missions and Hangar are never behind an ad.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.0 s on the throttled profile (4x CPU, 4 Mbit/s, 70 ms; `docs/display-test-perf.md`, 2026-11-25). Play is disabled and reads "Loading…" until the portal SDK is ready (`sdkReady`). With no pre-roll, the Play tap starts the run directly (ship orbiting, "Tap to hop out" with a bobbing arrow).
- First reward: the first stardust appears at 1.2 s of run time, 1.5 to 4.5 rad ahead, so a player who hops to its ring reaches it about 1 to 3 s later. The first hazard is at 1.8 s, slow and warned for 0.75 s. Derived from `src/sim/orbit.ts`; not measured with people.
- What teaches the game: the ready screen's arrow and "Tap to hop out / Hold to drop in · ↑ / ↓ or Space on a keyboard"; icons for "Grab for points" and "Dodge"; a ghost hand that taps then holds on the right of the screen until the player has hopped out and dropped in once (`tipsDone` is saved). No wall of text.

### 3.2 Screens and hierarchy

Screens: title (Play, Hangar, missions), ready (waiting for a tap, only after an ad), play, paused, offer ("Crashed!" with Continue and No thanks), game over (Retry, Menu, Hangar, missions, goal bar, itch links), Hangar (ships, trails, worlds). Positions below are design px on a 1280 by 720 view (`resize()` in `src/play.ts`, `src/render.ts`). The rings are centred at (640, 380).

```
Play screen
+------------------------------------------------------------------------------+
| 840                                                    [mute 88] [pause 88]   |
| Best 1210                                                                     |
| ◆ 7                    . . . . . .                                            |
|                    .   outer ring r275   .                                    |
|                 .     middle r200    .                                        |
|                .   .  inner r125  .   .      (red ring = hazard warning)      |
|                .  . (planet r58)  .  .                                        |
|                 .     ship ▲   ◆    .                                         |
|                   .               .                                           |
| ◇ Grab for points         . . . . .                                           |
| ● Dodge                                                                       |
|                        Tap to hop out          (shown until tips learned)     |
|                    Tap: out  ·  Hold: in                                      |
+------------------------------------------------------------------------------+
```

```
Game-over screen (dimmed play behind)
+------------------------------------------------------------------------------+
| +missions+                      NEW BEST! / GAME OVER (88 px, y 173)          |
| |Missions |                                                                   |
| | · 2 day |            Score 840   ·   Best 1210                              |
| | streak  |            23.4 s   ·   7 stardust                                |
| | rows x3 |            ◆ 52 to spend                                          |
| +---------+                                                                   |
|                   [  Retry  ]        [  Menu  ]        (y 432, 280 x 88)      |
|                         [  Hangar NEW  ]               (y 536)                |
|                  Next: Ember   ◆ 52 / 50  (goal bar)   (y 596)                |
|                                                    [Rate] [More games] (itch) |
+------------------------------------------------------------------------------+
```

What the player must read, in priority order:

1. Where the ship is and which rings have hazards or warning markers (world, no text).
2. Score, top left, 52 design px (best 31, stardust 32).
3. The first-run hint line ("Tap to hop out") until learned.
4. On game over: score and best, then Retry.
5. Missions and the goal bar.

Minimum sizes: caption 31 design px, buttons 88 px, Hangar cards 200 by 120 (`src/hangar.ts`). The HTML legal line under the canvas is 11 px text in `index.html`; the display text check measures canvas text only.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Meaning is carried by shape as well as colour: stardust is a diamond, debris a rock polygon, comets circles with trails, satellites a body with panels, gates two posts with a beam. Hazards are warned by a red ring and also by position. Goal icons show shapes. | Debris (fire red) and stardust (orange) are close in hue; shapes separate them. No colour-blind simulator run. |
| Text size | Minimum 31 design px on canvas. | No text-scale setting. |
| Controls | Touch, mouse, keyboard (Up, Down, Space). | No remapping. No one-handed hold alternative: dropping in needs a 0.25 s hold or the Down key. |
| Audio cues | Hop, stardust and crash each have a visual twin (puff, sparkle, burst and shake). Hazard warnings are visual only. Mute button and M key, portal mute respected. | No captions or vibration. |
| Motion | Reads `prefers-reduced-motion` once at load: shake strength 0, hit-stop off, pulses off, particles at 30% (`src/play.ts`). | No in-game toggle; a change in the OS setting needs a reload. |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Touch phone | Press anywhere: hop out at once. Hold 0.25 s: drop in. Buttons 88 px (about 44 px on a phone). | Landscape; upright shows the rotate notice and pauses a run. GamePix build uses orientation "any". Safe area handled by `Game`. |
| Mouse | Same as touch | `fit: "expand"`: wider windows show more space; rings stay centred. |
| Keyboard | Up, Down, Space (hop and hold), Enter or Space confirm, Esc and P pause, M mute | Esc on Hangar and menus goes back. |
| Portal iframe sizes | CrazyGames 800x450, 907x510, 1280x720, 1920x1080 in `e2e/iframe.spec.ts` | Layout checks pass on title and first gameplay screen (`docs/display-test-findings.md`); game-over and Hangar screens are not covered by that check. The missions column and Hangar rows at other window shapes were never viewed (status log). |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting space, mood heroic, mode dark, energy medium.

Palette from `src/theme.ts`: background #131c40, surface #232d54, text #eef2fc, primary (ship trim, stardust) #f4a437, accent (comets, shield) #95dcff, danger (warning rings) #ff645f. Fonts Oswald (display) and Nunito. Shapes: radius 16, outline 4. Each world pulls the palette toward one material (Ember toward fire, Void toward crystal, `src/worlds.ts`).

How it serves the mechanic: dark background and thin glowing rings make the three lanes the brightest structure on screen, so lane choice reads at a glance; the only red objects are warnings and debris, so red means "leave this ring"; the heroic mood comes from the planet at the centre that everything is measured against.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Hop or drop | Ship scale pulse 0.18 s, 5-particle puff | `hop.ogg` at volume 0.4 (Kenney Interface Sounds, CC0) |
| Stardust | 12-particle sparkle, counter pulse | `stardust.ogg` at 0.5 |
| Crash | 28 particles, spoke ring, shake 0.85, 70 ms hit-stop | `crash.ogg` at 0.6 |
| New best | 36-particle fountain at the title | stardust sample at 0.5 |
| Buy, equip, refuse (Hangar) | Card state changes | stardust at 0.6, hop at 0.4, `lose` synth |
| Music | none visible | `ringhop` preset, played only during a run |

Audio sources and licences: three Kenney Interface Sound files in `public/sfx` (4.9 KB, 6.3 KB, 12.3 KB), CC0; a synthesised fallback plays if a file fails to load (`src/play.ts` `sfx()`). Music is the generated `ringhop` preset (`packages/core/src/music-presets.ts`: D3, Lydian, 78 bpm), so Playgama's rule against code-synthesised music (see Merge Dock credits) would apply to this game too. Loudness not measured; nobody has listened to the mix (status log: browser tool unavailable): not known yet. Silent on purpose: music plays only during a run (`music.update(mode === "playing")` in `src/play.ts`).

### 4.3 Shareable moments

- A near miss: a comet clipping past the ship while it hops between rings.
- A new-best fountain on the game-over title.
- Cosmetic ship and trail choices (rainbow Prism trail, long Ghost trail) make clips differ.
- The cover is `release/itch-covers/ringhop-cover-630x500.png` and a GIF cover set exists under `release/itch-gif-covers`; their contents were not reviewed for this doc. The thumbnail concept in the status log is a glowing planet, three rings and a ship mid-hop. The hook check's open task (show the three rings and the hop in the first second) is not verified: the 150 px thumbnail test would settle it.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS drawing, no physics engine. All movement is on rails (ring index and angle), so the sim in `src/sim/orbit.ts` is pure and deterministic: seeded `Rng` from `@bg/core`, fixed 1/60 s step, a `CommandBuffer` for taps and `Interpolator` for smooth drawing. Determinism matters here because the persona bots, the fairness proofs and the rate-independence audit all replay seeded runs (`src/sim/*.test.ts`, `src/rate-audit.test.ts`). The run seed comes from `Date.now`, so a player's run is not repeatable (no daily orbit). Core parts used: `Game`, `Scene`, `FixedStep`, `Rng`, `GameAudio`, `MusicBed`, `MuteButton`, `TeachOverlay`, `EndPanel`, `Shake`, `HitStop`, `Particles`, themed buttons and panels.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.0 s throttled (4x CPU, 4 Mbit/s, 70 ms), 2026-11-25 | `node e2e/perf-report.mjs`, [display-test-perf.md](../display-test-perf.md) |
| Frame rate | 60 fps | Idle title: median 16.7 ms, p95 16.7 ms. During play: not measured | same |
| Bundle size | 918 KB gzip | 242.2 KB gzip (itch build, 5 files); 257 KB transferred in the load test | `npm run perf:bundle`, [performance.md](../performance.md) |
| Frame-rate independence | same results at 60, 144, 240 Hz | Every press consumed by exactly one step; persona run length within 25% across rates (120 seeds) | `src/rate-audit.test.ts` |
| Worst-case entities | at most 6 hazards plus 3 dust, particles 160 | not profiled | not known yet |
| Memory | no target set | not measured | not known yet |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Three rings, hop and drop, debris, comets, stardust, score, instant retry | In | the core |
| Satellites, laser gates, black holes, three worlds | In | variety (issue #36) |
| Hangar with 10 cosmetic items | In | stardust sink (issue #35) |
| Daily missions and streak | In | return driver (issue #37) |
| Rewarded Continue, ghost-hand tips, juice, reduced motion | In | |
| Daily orbit (shared seed) | Cut | in the original plan, not built |
| Portrait layout | Cut | landscape for CrazyGames desktop; GamePix allows any |
| Ship upgrades that change play | Cut | shop is cosmetic only by design |
| Playing it with real people and hand tuning | Next | everything is bot-calibrated |
| Make the three rings and hop clear in the first second and on the cover | Next | hook-check task |
| Reduced-motion toggle and one-handed drop alternative | Next (proposed) | accessibility gaps |

Proposed items are not yet on the project board.

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Hidden tab pauses a run; Esc, P and the button pause; upright touch device pauses. Ad sets `game.paused` and mutes audio. After an ad the "ready" screen waits for a tap. |
| Ad calls | `playBreak` on Play, `commercialBreak` on Retry and Menu, `rewardedBreak` on Continue, `gameplayStart` when a run starts or resumes, `gameplayStop` on crash and pause. |
| Saved data (keys, contents) | `progress-v1`: best, runs, lifetime stardust, spent, owned item ids, equipped ship and trail, world, today's missions, mission streak and last day, last 100 runs (time, score, cause, ring), `tipsDone`; plus the demo flag `taught:first-hop`. Saves go through the portal's save module when the portal has one (`useSaveBackend`). |
| Storage blocked | `SafeStorage` keeps the session in memory; progress is lost on reload. No warning is shown. |
| Age rating | Not known yet; no portal form filled. No violence beyond a crash burst, no text input, no personal data (footer text says none collected). |

## 6. Document quality

### 6.1 Glossary and exact names

- **Ring:** one of three circular lanes, indexed 0 (inner, 125 px) to 2 (outer, 275 px). **Hop out:** move one ring outward; **drop in:** one ring inward.
- **Hazard:** debris, comet, satellite, gate or hole; **live:** past its 0.75 s telegraph and before its 0.4 s fade-out.
- **Stardust:** the collectible diamond and the shop currency; balance is lifetime collected minus spent.
- **Score:** 10 per second plus 50 per stardust; **best:** highest score ever.
- **World:** Home Orbit, Ember Belt (best 600), Void Rim (best 1200); sets hazard thresholds and palette.
- **Hangar:** the cosmetic shop and world picker. **Persona:** a bot with a reaction delay and miss rate. **Command:** 1 hop out, -1 drop in, -2 drop after an on-press hop out, 0 none.
- **Design px:** units of the 1280 by 720 stage.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | 0.7 s crash pause; if the run lasted 15 s or more and Continue is unspent, an offer screen; otherwise game over. The run is recorded only when the game-over screen is built. |
| Restart mid-run | No restart button during play; pause shows only "Tap to resume". Menu and Retry exist only after a crash. |
| Tab hidden or ad playing | Hidden: run pauses, tap to resume; audio silenced. Ad: sim frozen; after an ad a tap is needed. |
| Ad fails to load | `commercialBreak` and `playBreak` failures just continue. A failed rewarded Continue goes to game over and spends the offer. |
| Storage blocked or save corrupt | Blocked: memory only. Corrupt: `loadProgress` checks every field and falls back to defaults; a corrupt mission block is ignored; an unknown or closed saved world falls back to Home Orbit. |
| Resize or rotate | Layout re-places; upright touch pauses with a notice. |
| Double tap or key mash | A press on the pause or mute button is not also a hop. Taps are buffered so the newest non-zero command wins before a step; two taps inside one frame lose one (`docs/performance.md`). Mashing between rings is legal and costs nothing but position. |
| Soft-lock possible? | Not found. Gates keep an open ring, black holes never trap, and runs end in a crash. A closed tab on the Continue offer or game-over screen loses that run's score and stardust because nothing is saved before `showOver`. |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Start playing without help | 4 of 5 cold testers | `?playtest=1` log on an itch or local build |
| Second run | 3 of 5 | same |
| Median total session | 8 minutes or more | same |
| Input to first run | under 10 s | same |
| Novice persona median first run | 20 to 30 s | `src/sim/personas.test.ts` (passes today: 20.6 to 24.7 s) |
| Average plays per sitting | enough for 10 minutes | portal dashboard after a CrazyGames Basic Launch (average playtime 10 minutes, next-day return 10 to 15%, per `docs/second-set.md`) |

### 6.4 Status, risks and open questions

This is an as-built doc written on 2026-11-27 from commit e9c712f.

| Risk or question | Test that would answer it |
|---|---|
| Drop in needs a 0.25 s hold and briefly passes the outer ring; hop out is instant, so the two moves are not symmetric | Phone playtest watching for early deaths while dropping in |
| Nothing forces ring changes, so "stay on one ring and nudge" may be a dominant strategy | Bot policy that never leaves its ring, compare median run |
| Crowded genre; the hook is not obvious from a thumbnail | 150 px thumbnail test, hook task from the hook check |
| All difficulty is bot-tuned; hazard thresholds (400, 700, 1000) may arrive too late or early for real players | Cold playtest log of run time and score |
| Every Retry and Menu requests a commercial break with no game-side cadence | Check each portal's limits; add `RunBreaks` if needed |
| A failed rewarded ad spends the Continue offer | Decide the policy; unit test the flow |
| A run is not saved until the game-over screen is built | Close the tab on the offer screen and check the save |
| Missions and streak use the device clock | Accept, or add a server date later |
| Visual look of Hangar, worlds and missions panel never viewed | Screenshot pass at 800x450 and 1280x720 |
| Synthesised music rules out Playgama | Replace with a recorded CC0 loop as Merge Dock did |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook is verb-led and names the twist (hop out, hold to drop in, three rings). |
| 0.2 | 1 | Device mix and venues given; session length only from bots, "not known yet" for people. |
| 0.3 | 2 | Four named competitors with the difference and a link to the hook check. |
| 1.1 | 2 | Five-step table with timings: 0.75 s telegraph, 0.07 s hop, 0.25 s hold, 0.7 s crash pause. |
| 1.2 | 1 | Argues instant retry carries the loop; evidence is bot-only and says so. |
| 1.3 | 1 | Choices and risk are listed, but "best strategy" is "not known yet". |
| 1.4 | 2 | Constants table with files, plus fairness rules; real latency is marked not measured. |
| 1.5 | 2 | Stage table with thresholds and persona results; names the dominant-strategy gap. |
| 2.1 | 1 | Minutes 1, 5 and 15 are filled from persona arithmetic, not timed players. |
| 2.2 | 1 | Bot run lengths and hours to finish the Hangar, no real-player figures. |
| 2.3 | 2 | Reward table with triggers and intervals, short versus long term. |
| 2.4 | 2 | Exact ad calls, the every-Retry weakness and the spent Continue offer. |
| 3.1 | 1 | Load 2.0 s measured; first reward is derived from code, not timed. |
| 3.2 | 2 | Two wireframes with coordinates, priority list, minimum sizes. |
| 3.3 | 2 | Table of done and not done, including reload-only reduced motion. |
| 3.4 | 2 | Device table with orientation, keys, iframe sizes and the unchecked screens. |
| 4.1 | 2 | Brief, hex palette, fonts, shapes and how red and rings serve the mechanic. |
| 4.2 | 1 | Per-action table and licences, but loudness unknown and the mix never heard. |
| 4.3 | 1 | Moments listed; cover contents and the thumbnail test not done. |
| 5.1 | 2 | No physics by design, deterministic sim, buffer and why determinism is used. |
| 5.2 | 1 | Load, idle frame, bundle and rate audit measured with scripts; memory and in-play frame time are missing. |
| 5.3 | 2 | In, cut and next with reasons; proposals flagged. |
| 5.4 | 2 | Pause, ad calls, save contents, blocked storage and age rating stated. |
| 6.1 | 2 | Glossary defines ring, hazard, live, score, command and design px. |
| 6.2 | 2 | Eight situations with real behaviour, including the unsaved run and spent Continue. |
| 6.3 | 1 | Pass lines present, but no real-player data exists and portal gates are future. |
| 6.4 | 2 | As-built status and ten risks each with a test. |

**Total:** 44 of 54 (81%). **Result:** pass. **Gaps to close:** Doc: 0.2, 1.2, 1.3, 2.1, 2.2, 3.1, 4.2, 4.3, 6.3 need real players, a by-ear audio pass, a thumbnail test or a dominant-strategy bot run. Game: add a game-side cadence for Retry and Menu ad requests, save the run before the Continue offer, and make drop in as immediate as hop out or test whether the 0.25 s hold hurts.
