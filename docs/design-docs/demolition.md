# Topple Crew design doc

- **Folder:** `games/demolition` (in-game name Topple Crew, game id `topple-crew`; the folder keeps the old name)
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-29, meta layer added for #251 (daily job, streak with grace days, gold hats, achievements and share text on the shared `Meta`, `src/meta.ts`, and the daily generator `src/daily.ts`). The rest of the doc was last checked on 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/demolition.md](../games/demolition.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it. No real player has played this game yet, so nothing below is playtest evidence.

## 0. Concept

- **Hook (one sentence, verb-led):** Place two or three charges on a welded block tower, blow it up, and land the debris on the striped target pad without denting the cottage next door.
- **Audience and session:** Casual puzzle players on a landscape screen, touch or mouse (`orientation: "landscape"` in `src/main.ts`; a phone held upright shows a "turn your device" notice). Played in a portal iframe or on itch.io; the only scripted portal build is `build:poki` (`games/demolition/package.json`) and no portal submission has been made (status log). Session length is not known yet: there are 12 levels and no timing data exists. The test that would settle it is a cold playtest of 5 people with a playtest log, which this game cannot produce yet because `attachPlaytest` is not wired in `src/main.ts` (see 6.3).
- **Nearest live games and the difference:** Not known yet. [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the five second-set games, not this one. The status log gives one reason for the game ("destruction games do well on Poki's Popular list") and names no competitor. What this game does that a plain destruction toy does not: a charge budget (2 or 3), a goal share of blocks on a marked pad (20% to 50%), and a cottage that costs a star if it is hit. The test that would settle it: the same one-search-per-game hook check used for the other five, restricted to poki.com and crazygames.com, then ten minutes in each closest competitor.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Plan | Drags a charge from the tray (bottom left) onto the structure and lets go. Repeats for up to 2 or 3 charges. | A red circle of 2.2 m (110 px) radius shows what the blast reaches. Pickup blip (triangle wave 420 to 640 Hz, 0.07 s), place thud (square 300 to 200 Hz, 0.07 s). | Player-paced, not measured | Charge sits on the tower |
| 2. Fuse | Taps Detonate (needs at least one charge). | Charges flash gold on and off every 0.1 s. Fuse tick every 0.2 s, pitch rising by 12% per tick. | 0.6 s (`FUSE_S`, `src/play.ts`) | Anticipation only |
| 3. Blast | Watches. No input except pause. | One bang per charge (lower and quieter for later charges), screen shake, a ring that expands for 0.45 s, 24 dust puffs and 14 sparks per charge, dust and a thud where blocks land. | Until every block is nearly still, at most 9 s (`src/play.ts`, `src/sim/world.ts`) | Debris lands |
| 4. Result | Reads the panel, taps Retry or Next. | Panel with up to three stars lighting one by one (first at 0.3 s, then every 0.35 s) with a rising chime and a particle burst. | About 1 s to see all stars | 1 to 3 stars, next level unlocks |

### 1.2 Why one loop is fun on its own

The loop is one physics puzzle: where to put the charge so the tower falls the right way. The destruction itself is the reward and is repeatable without any meta layer (there is none: no currency, no shop, no unlocks beyond the next level). The sim is deterministic (no random numbers in `src/sim/world.ts`), so the same placement always gives the same result and a failed attempt teaches something. Evidence that it is fun: none yet. The only automated check is that every level is solvable (`src/sim/demolition.test.ts`), which says nothing about feel. The test that would settle it is a two-minute self-play on level 1 to 4 followed by 5 cold playtests; neither has been done.

### 1.3 Choices and risk versus reward

- **Where to put each charge.** Position is continuous (any x, y down to 0.2 m above the ground). The blast pushes blocks away from the charge with a strength that falls linearly to zero at 2.2 m (`CHARGE` in `src/sim/world.ts`). A charge on the cottage side of the tower pushes debris toward the target; a charge on the target side pushes it toward the cottage.
- **How many charges to use.** Using fewer than the level allows is worth a star. More charges clear the goal more reliably but cost that star.
- **Cottage risk.** Any block hitting the cottage faster than 1.5 m/s, or the cottage tilting past 0.2 rad, costs the cottage star.
- **Best strategy.** Known for level 1 only: one charge against the edge nearest the cottage, about 45% up the tower, clears it (`src/teach.test.ts` proves the demo's spot clears level 1 with one charge). The status log says most levels clear with one well-placed charge. If that holds, the dominant strategy is "one charge, low on the near side", which would make the spare-charge star nearly free. Not known yet for levels 2 to 12: running `solve()` from `src/sim/solver.ts` and printing the charge count of each solution would settle it. The solver only tries singles and pairs of the 8 best singles, never three charges, so it cannot say how much a third charge helps.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Sim step | 1/60 s, fixed; gravity 10 m/s squared, y down | `src/sim/world.ts` (`DT`, `World` gravity) |
| Scale | 50 px per metre; play area 1280 px (25.6 m) wide, centred on wider views | `src/render.ts` (`PPM`, `ARENA_WIDTH`) |
| Ground line | y = 12.4 m (620 px) | `src/sim/world.ts` (`GROUND_Y`) |
| Blast radius and power | 2.2 m; impulse 9 m/s per kg at the centre, linear falloff | `src/sim/world.ts` (`CHARGE`) |
| Weld snap limits (force per combined mass) | wood 40, brick 110, steel never | `src/sim/world.ts` (`MATERIALS`) |
| Densities and friction | wood 0.6 and 0.6, brick 1.8 and 0.8, steel 3 and 0.5 | `src/sim/world.ts` |
| Welds can break | only after the first blast (standing weight alone snapped tall towers) | `src/sim/world.ts` (`step`) |
| Settle before the player sees the level | 20 steps (0.33 s) | `src/play.ts` (`loadLevel`) |
| Cottage damage | block speed above 1.5 m/s on contact, or tilt above 0.2 rad | `src/sim/world.ts` |
| Fuse | 0.6 s | `src/play.ts` (`FUSE_S`) |
| Pick-up radius of a placed charge | 0.6 m (30 px radius) | `src/play.ts` (`PICK_RADIUS_M`) |
| Charge drag limit | y clamped to 0.2 m above ground while dragging | `src/play.ts` (`updatePlanning`) |
| Shake | max offset 16 px, no rotation, decay 2 per second; trauma per blast 0.35 + 0.18 per charge, capped at 1 | `src/play.ts`, `src/sfx.ts` (`blastTrauma`) |
| Landing thud and dust | block falling faster than 2.5 m/s that then drops below 35% of that speed; at most 3 dust bursts per step, thud cooldown 0.08 s | `src/sfx.ts` (`LandingTracker`), `src/play.ts` |
| Hit-stop, input buffer, coyote time | none (not applicable: planning has no timer) | not applicable |
| Input to response | A press is read in the frame it happens and a charge follows the pointer the same frame. Milliseconds are not measured: not known yet. | `src/play.ts` (`updatePlanning`) |

The step loop in the blast phase is a plain accumulator (`while stepAcc >= 1/60`) with no cap on steps per frame, unlike `FixedStep` in `packages/core/src/loop.ts` which caps at 5.

### 1.5 Challenge and variety

There is no automated difficulty curve for this game ([difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md) covers five other games). The levels are hand-built; "needed" is the block count the result panel shows (goal share times block count, rounded up).

| Level | Blocks and material | Charges | Goal share (blocks needed) | New idea |
|---|---|---|---|---|
| 1 First topple | 6 wood tower | 2 | 50% (3) | one tower |
| 2 Tall order | 9 wood tower | 2 | 50% (5) | taller |
| 3 Twins | 2 towers of 6 wood | 3 | 45% (6) | two towers |
| 4 Footbridge | 11 wood: two towers, beam, two on top | 2 | 35% (4) | a bridge |
| 5 Brick stack | 6 brick tower | 2 | 50% (3) | heavy brick |
| 6 Half and half | 3 brick under 5 wood | 2 | 40% (4) | mixed materials |
| 7 The wall | 15 wood, 3 wide by 5 tall | 3 | 35% (6) | a wall |
| 8 Steel spine | 7 steel plus 7 wood | 2 | 35% (5) | unbreakable steel |
| 9 Wrong way | 7 wood, layout reversed | 2 | 50% (4) | target and cottage swap sides |
| 10 Pyramid | 10 wood pyramid | 3 | 20% (2) | wide base |
| 11 Skyscraper | 12 smaller wood blocks | 2 | 35% (5) | very tall |
| 12 The keep | 15 brick and wood: two towers, a beam, a top | 3 | 20% (3) | combination |

Source: `src/levels.ts`. A block counts as on target only if its centre is inside the pad's x range and within 2.2 m of the ground (`result()` in `src/sim/world.ts`), so debris resting high on other debris does not count. What stops one strategy working forever: nothing is enforced; see 6.4.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Level 1 with the ghost-hand demo (fresh save only) | nothing |
| Minute 5 | Not known yet: depends on how long a player plans. Unlock rule: clearing level N opens N+1. | a clear (any star count) |
| Minute 15 | Not known yet, same reason. Nothing else exists to unlock: no modes, shop or worlds. | a clear |

The game opens on the furthest unlocked level (`src/play.ts`, constructor). There is no title screen and no level select.

Meta layer (#251, `src/meta.ts` on the shared `Meta` in `packages/core/src/meta.ts`): a first-time player sees exactly what is above. There is no title screen to add a button to, so the daily job is a small "Daily job" button on the planning screen, top right beside the mute button, shown only to returning players (at least one job cleared) and never while the ghost-hand demo is up. Tapping it loads today's generated tower; the campaign position is kept, and "Campaign" on the result (or Home in the pause menu) goes back to the level the game opens on.

| Time | Meta layer |
|---|---|
| Minute 1 | Nothing new. Level 1 and the demo as before |
| Minute 5 | After the first clear: the Daily job button on the planning screen; the result may show one meta line (a gold hat for a three-star clear; the first achievement, "Ten jobs cleared", needs 10 clears) |
| Day 2 to 7 | The streak grows by clearing any job on consecutive days; hats are collected for three-star clears; a 3-star daily share |
| Day 7 | One grace day is earned at every 7th streak day, at most 2 held: a single missed day keeps the streak and the result says "(grace day used)" |

### 2.2 Playtime and replay

- Content: 12 levels, 36 stars at most. First-session length, runs per session and hours to finish: not known yet (no playtest). The test is the cold playtest in 6.3.
- Replay drivers: stars only (best stars per level are kept). A player cannot pick an earlier level. The only route back is to clear level 12, tap "Play again" (loads level 1), and clear each level in turn; or hand-edit the save. After a reload the game opens on the furthest unlocked level again, so earlier levels cannot be reached to chase stars.
- Added by #251: a **daily job**, one generated tower per date, the same for everyone. `generateDaily(seed)` in `src/daily.ts` builds one of five patterns (tower, twins, wall, pyramid, mixed brick and wood) with 2 or 3 charges and a goal share of 0.2 to 0.5. Proving a board can be cleared takes a solver search of about 1.6 s per board, which is too slow to run on a phone at launch, so the proof is offline: `DAILY_SEEDS` holds 40 seeds (picked from seeds 1 to 63 by a scan), and `daily.test.ts` re-proves every one with `solve()` (cleared within the board's charges), checks each stands still before a charge goes off, and checks the target is right of the tower and the cottage left of it. The calendar walks the pool in order, so a board does not repeat within 40 days, then the cycle restarts. The daily score is stars (higher is better; best per date kept). Still no modes and no procedural campaign.
- Also added by #251: a streak with grace days (one earned at every 7th streak day, at most 2 held, one spent per missed day), twelve gold hats (a three-star clear of each campaign level), eight achievements (10 and 50 jobs, 5 and 12 three-star jobs, 10 with the cottage untouched, all 12 levels cleared, 7 and 30 dailies) and a spoiler-free share text. Counters cannot be farmed: a daily counts once per date for the counters; the daily is not stored in the campaign save (`progress-v1` would grow a key a day). The hats still cannot be chased on earlier levels because there is no level select (see below): the daily and the streak are the new long-term drivers, the hats are a progress display with no cosmetic behind them.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Blast sound, shake, dust | Each Detonate | Every attempt, about 2 s after the tap (0.6 s fuse plus first impacts) |
| Star chimes | Each star earned on a clear | Up to 3 within about 1 s of the result panel |
| Next level unlocks | A clear | Once per level, 12 in total |
| 36-star total | All stars | Long-term; no screen shows the total or asks for it. The result panel is the only place stars appear. |
| Gold hat, achievement line | A three-star campaign clear; a counter reaches its target | One line per result (at most two meta lines); 12 hats and 8 achievements in total |
| Streak line, daily share text | A job cleared on consecutive days; the daily cleared | Once per day |

Short-term hits are strong; the long-term goal is the daily, the streak and the hats since #251, but none of it is measured and the campaign stars still cannot be chased (2.2).

### 2.4 Monetisation

No purchases and no rewarded ads. The only ad is a commercial break through `RunBreaks` (`packages/portal/src/run-breaks.ts`), asked for when leaving the results panel (Retry or Next): never before the first attempt is over, then after every second finished attempt, never within 90 s of the last break. An attempt counts whether it was cleared or failed, so a player can get an ad right after a failure (the design does not forbid it; Merge Dock avoids this). Resuming from pause shows no ad. A failed ad is caught and play continues (`RunBreaks.beforeNextRun`). Nothing is gated behind an ad and nothing favours a paying player. On itch.io there are no ads.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.3 s with the CPU slowed 4x on 4 Mbit/s and 70 ms latency (`docs/display-test-perf.md`, measured 2026-11-25 before the 26 Nov sound and demo changes, so it is out of date). Input is ignored until the portal SDK reports ready (`sdkReady` in `src/play.ts`); the hint line reads "Loading…" until then. First reward: not measured. The shortest path is one drag, one tap, the 0.6 s fuse, then the bang.
- What teaches the game: on a save that has never cleared a level, level 1 shows a ghost hand that drags a charge onto the tower (caption "Drag a charge onto the tower") and then taps Detonate (caption "Then tap Detonate"). It has a Skip button and advances only when the player really does each step (`src/teach.ts`, `src/play.ts`). After that a pulsing hint line repeats "Drag a charge onto the tower" whenever no charge is placed. The goal sentence is always on screen under the level title. No wall of text.

### 3.2 Screens and hierarchy

Screens: play (planning, fuse and blast share one screen), results panel, paused panel, and the "turn your device" notice supplied by `@bg/core`. There is no title, level select or settings screen.

Positions are design pixels on a 1280 by 720 view (`resize()` and `drawHud()` in `src/play.ts`). The example is level 1: tower at x 500 px, cottage at 350 px, target pad 550 to 800 px.

```
+------------------------------------------------------------------------------+
| 1/12 · First topple                                  [mute 88] [pause 88]     |
| Drop 50% of the blocks on the target · don't hit the cottage                  |
|                                                                               |
|                 Drag a charge onto the tower   (pulsing hint, y 130)          |
|                                                                               |
|                                          [] []                                |
|                                          [] []   <- tower: 6 blocks, 40 px    |
|           /\                             [] []                                |
|          /__\   cottage                  [] []                                |
|          |__|                       ////////////// target pad (striped)        |
| =================== ground line, y 620 ======================================|
| [ tray: o o ]                                        [   Detonate!   ]        |
|  24,602 240x88                                         996,602 260x88         |
+------------------------------------------------------------------------------+
```

```
Results panel (760 x 560, centred; buttons at y 470, 300 x 88 each)
+-----------------------------------------------------------+
|                        ★ ★ ☆   (or "Still standing!")      |
|        4 of 6 blocks on target (needed 3)                  |
|        Cottage untouched ★                                  |
|        Used all 2 charges                                   |
|                                                             |
|         [   Retry   ]             [   Next   ]             |
+-----------------------------------------------------------+
A failed attempt shows only a centred Retry button.
```

What the player must read, in priority order:

1. Where the target pad and the cottage are (drawn in the world: hatched pad, red-roofed cottage).
2. How many charges are left (tray slots, empty ones drawn as outlines).
3. The Detonate button (grey until a charge is placed, then red and pulsing).
4. The goal sentence (percent and cottage rule), 31 design px.
5. The level number and name, 32 design px.

Minimum sizes: caption text 31 design px, buttons 88 px (`theme.ts`: `scale.caption` 31, `shape.buttonHeight` 88). The layout checks in `docs/display-test-findings.md` (2026-11-26) report tap size, safe area, text size and off-screen as ok for this game, on the first gameplay screen only; the results panel was not part of that check.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Wood and brick are both warm reds in this theme, so brick is darkened and each material also has its own pattern: wood grain lines, brick mortar lines, steel cross brace (`src/render.ts`). The target pad is hatched, not only blue. | The cottage "hit" state is shown only by darkening the cottage; the results text ("Cottage got a dent") is the non-colour twin, but it only appears after the attempt. No colour-blind simulation check has been run. |
| Text size | Smallest text is 31 design px (caption); the HUD level title is 32. | No text-scale setting. |
| Controls | Pointer drag only for placing charges. Esc, P pause; M mutes. | No keyboard or tap-to-place alternative. A placed charge is picked up within 30 px radius, below the 88 px target rule the buttons follow. |
| Audio cues | Every cue has a visual twin: fuse tick (charges flash), bang (ring, shake, dust), landing (dust), stars (the stars light). Mute button and M key; portal mute respected. | No captions or vibration. |
| Motion | None. | No reduced-motion setting and the game does not read `prefers-reduced-motion` (Ringhop does; this game does not). Shake peaks at 16 px. |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Touch phone or tablet | Drag from the tray, tap Detonate, tap buttons | Landscape only: upright on a touch device sets `game.blocked`, shows the rotate notice and pauses play (`packages/core/src/game.ts`, `src/play.ts`). Safe-area insets are handled by `Game`. |
| Desktop mouse | Same as touch, press and drag | `fit: "expand"`: wider windows show more sky and ground; the 25.6 m play area stays 1280 design px wide and centred (`src/render.ts`). |
| Keyboard | Esc or P pause, M mute | No Space to detonate, no R to reset. |
| Portal iframe sizes | The Playwright iframe test uses the CrazyGames sizes (800x450, 907x510, 1280x720, 1920x1080, `e2e/devices.ts`) | Layout checks pass on the first gameplay screen (`docs/display-test-findings.md`). The status log reports no manual phone test. |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting sky, mood playful, mode light, energy medium, materials wood, brick, grass, fire.

Palette from `src/theme.ts`: sky background #bfe4ff, ink #081822, cottage roof danger red #d33a3c, pad accent #035798, wood #a9655b, brick #943b4b (drawn 30% darker), grass #249057. Fonts Fredoka 700 (display) and Nunito 600 (body). Shapes: corner radius 28, outline 5 px, block outline 3 px.

How it serves the mechanic: the light sky and thick ink outlines keep the one decision (tower, pad, cottage) readable at small sizes; the pad is the only striped object and the cottage the only red-roofed one, so the two things the player must care about are the two things that look unlike everything else; the blocks carry material patterns because material decides how easily welds snap. The playful mood matches destruction without gore (no figures, no text on screen during the blast).

**Identity among the three physics games (#247, written 28 Nov 2026).** Topple Crew is the calm puzzle. Stays untimed: the player thinks, then watches. It must not gain real-time controls, a score chase or a timer, and its payoff stays the 3 s of spectacle. Its music is the slowest of the three (80 bpm) so the calm role is audible as well as visible. The table is the same in the other two docs ([ragdoll-duel.md](ragdoll-duel.md), [stunt-builder.md](stunt-builder.md), [demolition.md](demolition.md)); each row is read from the code or the doc of that game.

| | Floppy Knights | Scrapyard Climb | Topple Crew |
|---|---|---|---|
| Role | Comedy fighter | Upgrade driver | Calm puzzle |
| Input | Tap to swing, hold to brace (two states) | Hold right half for gas, left half for brake | Place 2 or 3 charges, then one tap to blow |
| Camera | Fixed arena, zoom 1.3 | Follows the car, 58 px per metre | Fixed, the level fits the screen |
| Tempo and pressure | 30 s rounds, best of three, timed | One long drive per course, soft pressure from fuel and terrain | Untimed planning, then about 3 s of spectacle |
| Scoring | Rounds won | Scrap per metre, spent on parts | 1 to 3 stars from the share of blocks on the pad and a spared cottage |
| Music (`music-presets.ts`) | 118 bpm, mixolydian | 108 bpm, minor pentatonic | 80 bpm, major (was 100 on 28 Nov 2026, changed under #247 so the calm game is the slowest) |

What is **not** done: the portfolio check in [feel-profiles.md](../feel-profiles.md) found the three share the "playful" mood (Fredoka) and that Topple Crew and Scrapyard Climb sit at tempos within 12 bpm of four other games. Moving Topple Crew to the calm mood and Scrapyard Climb to the mechanical mood is proposed in the comment on #253 and is not applied, because it restyles live games. Nobody has played the three side by side; the test is a 10-minute session on each and the question "which one was it?" asked of 5 people with the title hidden.

**Art direction: Paper cut-out (#272, 29 Nov 2026; supersedes the Fredoka font and thick ink outlines above).** Brief gains `art: "paper"`: Baloo 2 700, no ink outlines, radius 24, panel 30, soft offset shadow 6. Blocks, cottage and clouds are cut card: a soft offset shadow, the fill and a thin darker cut edge (2 to 3 units, the fill darkened, never ink). The sky has two far hills of card and grain; the ground is a grass sheet casting a shadow on the earth sheet. Pad, cottage and block patterns (mortar, grain, brace) are kept, so material is still told by pattern. Physics, levels, tap targets and text sizes unchanged. Critique 8 of 12 (`test-results/critique/demolition/critique.md`, scored by the drawing agent).

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Pick up a charge | Charge follows the pointer with its blast circle | `pickup`: triangle 420 to 640 Hz, 0.07 s, volume 0.2 |
| Place a charge | Charge settles with circle | `place`: square 300 to 200 Hz, 0.07 s, volume 0.22, noise 0.2 |
| Tap Detonate | Charges flash gold every 0.1 s | `fuse` tick every 0.2 s: square 1100 to 1000 Hz, 0.04 s, volume 0.14 |
| Blast | Shake (trauma 0.35 + 0.18 per charge), expanding ring 0.45 s, 24 dust puffs and 14 sparks per charge | `blast` per charge: sawtooth 150 to 38 Hz, 0.55 s, volume 0.5, noise 0.6; later charges lower and quieter (`blastVoice`) |
| Blocks land | Dust burst (up to 3 per step) | `thud`: triangle 160 to 70 Hz, 0.12 s, volume 0.3 scaled by impact speed over 9 m/s, minimum 0.15 |
| Each star | Star lights, 14-particle burst | `star`: sine 700 to 1050 Hz, 0.18 s, pitch +25% per star |
| Clear or fail | Panel opens | `cleared`: triangle 520 to 1040 Hz, 0.5 s; `failed`: triangle 340 to 100 Hz, 0.55 s |

Audio sources and licences: every effect is synthesised in code (`src/sfx.ts`, comment: "so there is nothing to license"), and music is the generated `toppleCrew` preset in `packages/core/src/music-presets.ts`, on only while planning, fusing or blasting. No recorded files. Merge Dock's credits note that Playgama rejects code-synthesised sound and procedural music (rules 3.3.1, 3.3.2), so this audio would fail that portal. Loudness is not measured and nobody has listened to the cues (status log: "written from rules, not by ear"): not known yet; a by-ear pass plus a LUFS reading of a recorded session would settle it. Silent on purpose: results and paused screens have no music.

### 4.3 Shareable moments

- The tower toppling across the pad in the first second after the bang (ring, dust, shake), best at levels 7, 10 and 12 where many blocks fall.
- A three-star result with all three chimes rising.
- The daily job has a share text, built by `dailyShare` in `src/meta.ts` through `Meta.share`: `Topple Crew daily 2026-12-03`, `Score: ★★☆`, `2 of 3 charges · cottage dented`, plus `Streak: N days` above 1. It shows stars and charges and never where the charges went. The Copy result button is the middle of three buttons on a cleared daily result (Retry, Copy result, Campaign); on a phone it opens the Web Share sheet, elsewhere it copies and reads "Copied!" for 1.8 s, and if both fail it reads "Not copied".
- Covers exist in `release/itch-covers/demolition-cover-*` (four sizes); what they show was not reviewed for this doc, and no preview video is recorded here. Not known yet; the test is the 150 px thumbnail test in the quality framework (Stage 3).

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS for drawing (all shapes drawn with `Graphics` each frame, at most 15 blocks) and planck.js for physics. `src/sim/world.ts` imports `planck` directly; the status log says it uses "`@bg/physics` world types", which the code does not (the `@bg/physics` package is listed in `package.json` but not imported by these files). Shared core used: `Game`, `Scene`, `GameAudio`, `MuteButton`, `MusicBed`, `Particles`, `Shake`, `TeachOverlay`, themed buttons and panels, and `RunBreaks` from `@bg/portal`.

Deterministic: yes. The sim has no random numbers and a fixed 1/60 s step, and `simulate(level, charges)` runs a whole attempt headlessly with the same 20 settle steps the game uses. That is why the solver tests can prove a level clearable and why a retry with the same placement repeats exactly. Render effects use `Math.random`, which does not touch the sim.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.3 s on the throttled profile (4x CPU, 4 Mbit/s, 70 ms), 2026-11-25, before later changes | `node e2e/perf-report.mjs` from `e2e/perf.spec.ts`, [display-test-perf.md](../display-test-perf.md) |
| Frame rate | 60 fps (16.7 ms) | Idle first screen: median 16.7 ms, 95th percentile 33.4 ms. During a blast: not measured | same |
| Bundle size | 918 KB gzip (5 s on slow 4G, [performance.md](../performance.md) section 3) | 268 KB transferred in the load test. Not itemised in performance.md (largest of 90 builds is 311 KB) | same, and `npm run perf:bundle` |
| Memory | no target set | not measured | not known yet |
| Worst-case entities | 15 blocks, 3 charges, 240 particles (`Particles(240)`) | physics cost per step not measured | not known yet |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 12 hand-built levels, 3 stars, results panel | In | the whole game |
| Ghost-hand demo, sounds, music, mute, juice, ad cadence | In (26 Nov) | needed for any portal |
| Sandbox mode, cutter and pusher charge types, 3 worlds, rewarded extra charge, skip level | Cut | in the original plan, never built (status log: no trace in code) |
| Daily job (40 proved seeds), streak with grace days, gold hats, achievements, share text (`src/daily.ts`, `src/meta.ts`, 16 tests) | In (#251) | A reason to come back with no first-minute change |
| Daily reward currency, cosmetics for the hats | Not built | Nothing to spend or unlock yet |
| Level select or a way to replay for stars | Next (proposed in this doc) | stars cannot be chased now (2.2) |
| Playtest log hook (`attachPlaytest`) | Next (proposed) | no evidence can be gathered without it |
| Charge-count per level report from the solver | Next (proposed) | settles the dominant-strategy question in 1.3 |
| Reduced-motion option, larger charge pick radius, keyboard placement | Next (proposed) | accessibility gaps in 3.3 |
| Listen to the audio by ear | Next (proposed) | never heard by a person |

These "proposed" items are not yet on the project board. Everything listed is within one person's reach.

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden pauses during planning, fuse and blast (`onVisibility` in `src/play.ts`). Esc, P or the button pause. A portrait touch device pauses. An ad sets `game.paused` and mutes audio (`src/main.ts`). |
| Ad calls | `portal.gameplayStart()` on the first interaction of a level, `gameplayStop()` when results show and on pause; `commercialBreak` through `RunBreaks` when leaving results. No `playBreak`, no rewarded call. |
| Saved data (keys, contents) | `progress-v1`: `{unlocked, stars}` (furthest level index, best stars by level id); `taught:first-topple` flag; `meta`, the shared versioned `Meta` record (streak, grace days, daily best, hats, counters, achievements, a 30-entry history). Namespaced by game id `topple-crew` through `SafeStorage`. `src/main.ts` does not call `useSaveBackend`, so portals with their own save module (CrazyGames) would not receive saves. |
| Storage blocked | `SafeStorage` falls back to memory for the session; progress, the streak and the hats are lost on reload and the player is not told. |
| Age rating | Not known yet; no portal form has been filled for this game. Content is cartoon block demolition with no text or people. |

## 6. Document quality

### 6.1 Glossary and exact names

- **Charge:** the explosive the player places; 2 or 3 per level; blast radius 2.2 m.
- **Block:** one rectangle of wood, brick or steel in the structure; **weld:** the joint between touching blocks that snaps under force.
- **Structure or tower:** all blocks of a level, welded where edges touch within 2 cm.
- **Target pad or zone:** striped ground area; "on target" means block centre inside it and within 2.2 m of the ground.
- **Cottage:** the red-roofed house that must not be hit; **goal:** share of blocks (by count) that must be on target.
- **Settled:** every block slower than 0.05 m/s and 0.05 rad/s, or 8 s of sim time.
- **Design px:** units of the 1280 by 720 stage; 50 px is 1 m. **Attempt:** one Detonate to result. **Level index:** 0-based (level 1 is index 0).

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Panel "Still standing!", Retry only. No penalty, progress unchanged. The attempt counts toward the ad cadence. |
| Restart mid-run | No restart button. While planning, charges can be moved, or removed by dropping on the tray or below the ground. After Detonate there is no way out: fuse then blast run to the end (up to about 9 s); pause offers only "Tap to resume". |
| Tab hidden or ad playing | Hidden tab pauses and silences audio; resuming returns to the same mode, but a fuse restarts from 0.6 s. An ad freezes the sim (`game.paused`). |
| Ad fails to load | `RunBreaks` catches it; the next level loads at once. No "tap to continue" gate after an ad. |
| Storage blocked or save corrupt | Blocked: memory only, progress lost on reload. Corrupt: invalid JSON or a wrong top-level type falls back to a fresh save. A valid object with a bad or missing `unlocked` (for example `{}`) is not validated field by field here (unlike Ringhop's `loadProgress`) and would make the level index NaN and fail on load. Never observed; a unit test on a malformed save would settle it. |
| Clock moved | `Meta` ignores a clock earlier than the last played day (no streak change, no second daily count); a jump forward past the grace days resets the streak and the result says "(was N)". The daily board follows the device date |
| Daily job abandoned half-planned | The Daily job button calls `gameplayStop` if gameplay had started, then loads the daily; nothing is saved for the abandoned attempt |
| Resize or rotate | Layout re-places buttons; the demo restarts at the step the player was on. Upright touch device pauses with the notice. |
| Double tap or key mash | Retry and Next set mode "busy" at once, so a second tap is ignored. Detonate with no charge does nothing. Mute press never also places or pauses. |
| Soft-lock possible? | No. Every level is proved solvable by the solver, and Retry is always offered. A player can waste charges (for example dropping them far from the tower) but still gets Retry. |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Start playing without help | 4 of 5 cold testers | Cold playtest. This game has no `attachPlaytest` call, so the log cannot be produced yet; observe by hand. |
| Second attempt | 3 of 5 | same |
| Median total session | 8 minutes or more | same |
| First fun moment (first bang) | under 10 s from input | same |
| First-level clear without Skip | not set yet | a level 1 clear rate would show whether the demo teaches; no figure exists |

### 6.4 Status, risks and open questions

This is an as-built doc written on 2026-11-27 from commit e9c712f.

| Risk or question | Test that would answer it |
|---|---|
| Dominant strategy: if most levels clear with one charge, the spare-charge star is free and the 2 to 3 charge budget is decoration | Print the charge count of `solve()` for every level; have a tester try a two-charge clear on level 7 |
| Levels may be easy (status log); the curve is only hand-ordered | Cold playtest attempts per level once a log exists |
| No replay: stars cannot be chased, so the long-term goal is weak (the daily job and streak are the only replay drivers since #251; hats cannot be chased on earlier levels) | Add level select; compare second-run rate before and after |
| Daily boards are generated from five simple patterns and proved only by the solver, so they may feel samey or easy (the solver picks the best of a coarse 0.6 m grid) | Print the charge count and star result of `solve()` per pool seed; cold playtest three dailies in a row |
| The Daily job button (220 x 88) sits left of mute at the top and may be mis-tapped near the pause button on a phone | Phone check at 852 x 393; layout spec |
| Ad can follow a failed attempt | Check the portal rules for each target portal; consider skipping after failures as Merge Dock does |
| Charges are hard to pick up (30 px radius, below the 88 px rule) | Phone test of moving a placed charge |
| Synthesised audio would be rejected by Playgama | Replace with recorded CC0 files as Merge Dock did |
| Corrupt-but-valid save (`{}`) may fail on load | Unit test loading `{}` and `{"unlocked":"x"}` |
| No reduced-motion setting; shake up to 16 px | Add the setting; phone check |
| Blast-phase frame time and memory unmeasured; no step cap in the blast loop | Profile level 7 and 12 on the throttled profile |
| Nearest competitors never researched | Hook check for this game |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook sentence is verb-led and names the twist (charges, pad, cottage). |
| 0.2 | 1 | Device mix and venue stated, but session length is "not known yet". |
| 0.3 | 1 | Names the differences but no live competitor; says so and names the hook-check test. |
| 1.1 | 2 | Table gives fuse 0.6 s, blast at most 9 s, star timings 0.3 s and 0.35 s; planning time honestly marked unmeasured. |
| 1.2 | 1 | Argues the loop stands alone but admits no evidence of fun; test named, not run. |
| 1.3 | 1 | Choices and trade-offs are clear, but the best strategy is known for level 1 only. |
| 1.4 | 2 | 1.4 table lists step, gravity, blast, weld, shake and pick radius with files; latency marked not measured. |
| 1.5 | 1 | Level table is complete but there is no curve test and no dominant-strategy check. |
| 2.1 | 1 | Minute 1 is concrete; minutes 5 and 15 are "not known yet". |
| 2.2 | 1 | States content size, the daily pool and its offline proof, and the remaining replay gap, but no session figures (re-scored for #251: still 1). |
| 2.3 | 1 | Cadence table is real and now has the meta rows, but the long-term goal is unmeasured and stars still cannot be chased (re-scored for #251: still 1). |
| 2.4 | 2 | 2.4 gives the exact ad rule (every second attempt, 90 s gap) and the after-failure weakness. |
| 3.1 | 1 | Load 2.3 s measured (stale) and the teach demo described, but first-reward time is not measured. |
| 3.2 | 2 | Wireframes for play and results with coordinates, priority list and minimum sizes. |
| 3.3 | 2 | Table lists what is done and not done for each area, including no reduced motion. |
| 3.4 | 2 | Device table covers touch, mouse, keyboard, orientation, expand fit and iframe sizes. |
| 4.1 | 2 | Brief, palette hex values, fonts and shape numbers, with the reason each serves the mechanic. |
| 4.2 | 1 | Per-action table with real waveforms and volumes, but loudness is not measured and nobody has listened. |
| 4.3 | 1 | Moments and the exact daily share text named; cover contents not reviewed and no preview video known (re-scored for #251: still 1). |
| 5.1 | 2 | Names Pixi and planck, the shared core used, determinism and the status-log discrepancy. |
| 5.2 | 1 | Load, frame and bundle figures exist but are stale and idle-only; memory and blast frame time missing. |
| 5.3 | 2 | In, cut and next with reasons; next items marked as proposals. |
| 5.4 | 2 | Pause, ad calls, save keys, blocked storage and the missing `useSaveBackend` are all stated. |
| 6.1 | 2 | Concrete values and names throughout; glossary defines every term. |
| 6.2 | 2 | Eight situations with the actual behaviour, including the NaN-index risk and no exit after Detonate. |
| 6.3 | 1 | Pass lines given, but no way to measure them yet because the playtest hook is absent. |
| 6.4 | 2 | As-built status, twelve risks each with a test. |

**Total:** 41 of 54 (76%). **Result:** pass. **Gaps to close:** Doc: 0.2, 0.3, 1.2, 1.3, 1.5, 2.1, 2.2, 2.3, 3.1, 4.2, 4.3, 5.2, 6.3 all need real player data, a hook check, a by-ear audio pass or a blast-phase profile. Game: add level select (stars cannot be chased), wire `attachPlaytest` so evidence can exist, and record the charge count per level to find out whether one charge is a dominant strategy.
