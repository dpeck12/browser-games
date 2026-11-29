# Abyss Serpent design doc

- **Folder:** `games/abyss-serpent`
- **Doc type:** as-built (written from the code on 2026-11-27; the game was built first)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/abyss-serpent.md](../games/abyss-serpent.md) (and the shared [third-set-games.md](../games/third-set-games.md), whose Abyss Serpent row is from 25 Nov)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game. Every balance statement comes from `TUNING` in `src/sim/serpent.ts`, the bot in `src/sim/bot.ts` (run by `src/sim/serpent.test.ts`, all tests of the four third-set games, 97 in 11 files, passed on 2026-11-27) or from ad-hoc scripts run on 2026-11-27 that are not in the repo. The ad-hoc scripts are named where used: "the relic script" (the expert bot over seeds 1 to 30 with a fixed starting relic list) and "the flood script" (20,000 seeds x floors 1 to 13, a breadth-first search from the head to the food over non-spike cells). Where this doc and the status log disagree, the code was trusted; see 6.4.

## 0. Concept

- **Hook (one sentence, verb-led):** Swipe to steer a snake down ever-bigger, spikier floors, and keep one relic every time you die.
- **Audience and session:** Not known yet who this is for. Built for a landscape phone or desktop (`orientation: "landscape"` in `src/main.ts`). One run is short: the expert bot's median is 51 s and the novice bot's is 5 s (`serpent.test.ts` band: expert 30 to 120 s, novice 20 s or under). Played in an itch.io iframe: `.env.itch` is the only portal env file. Test that would settle audience and session: a cold playtest of 5 players, with `?playtest=1` run lengths (6.3).
- **Nearest live games and the difference:** No hook check has been done for this game ([research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers the second set only), so nothing below was verified on a portal. (1) Classic grid snake on every portal (not looked up): this one adds floors that grow from 8x8 to 14x14, spikes, and swipe steering. (2) Roguelike snakes with upgrades (a genre, not looked up): this one keeps a relic on every death rather than offering a choice. (3) Our own Merge Dock shares the grid code, not the idea. The difference as built is thin: the relic meta has a flaw (1.3). Test: the 10-minute competitor play from the hook-check "next step" for three snake games.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Steer | Drags a finger (24 px past the start) or presses an arrow key or WASD to turn | Serpent head (orange) turns on the next tick; `turn` sample at volume 0.4 | The serpent moves 1 cell every 0.20 s on floor 1, so a turn is read within 0.2 s | None |
| Eat | Reaches the food circle (cyan) | Serpent grows by 1 (2 with Greed); `eat` sample at volume 0.5; food count "1 / 3" goes up | A new food is placed on each eat | +10 points |
| Clear | Eats the floor's food goal (3 on floor 1, then 4, 5 and so on) | Board grows one cell (up to 14x14), more red spikes appear, `floor` sample at 0.7 | About 6 to 12 s per floor early (3 foods x about 2 s; not measured, estimated from the bot's 51 s for 5 floors) | +50 points |
| Die | Hits a wall, a spike or its own body | `death` sample at 0.6; card "The abyss takes you" with the cause | Immediately | One relic kept (while some are unowned) |

### 1.2 Why one loop is fun on its own

The base loop is grid snake, which is proven elsewhere, but whether this version is satisfying is not known yet. Evidence from bots: the expert bot clears a median 5 floors in 51 s and the novice bot 1 floor in 5 s (`serpent.test.ts` and the relic script), so skill matters and a good run is long enough to feel progress. Evidence against: nothing wraps the loop except the relic ratchet, which can make a run worse (1.3). Test: 2 minutes of self-play with all relics unlocked, then 5 cold players: do they press Retry after their first death?

### 1.3 Choices and risk versus reward

Choices: which way to turn, when to take a long route to avoid a spike, whether to detour for a relic pickup (from floor 2 on, 60% of floors hold one). Honest finding: the relic layer does not offer a good risk versus reward, for three reasons found in the code and the relic script.

1. **Two of the three relics hurt.** Ballast (start one cell longer) and Greed (each food grows you by two cells) make the snake longer and give no points or other benefit (`tick()` and `newRun()` in `src/sim/serpent.ts`). Over 30 seeds the expert bot's median run with no relic is floor 5, 51 s, 550 points; with Ballast 5, 46 s, 520; with Glide 5, 51 s, 550; with Greed 3, 29 s, 320; with all three, 3, 23 s. Only Glide can help, and it did not change this bot's median.
2. **Pickups are blind.** A pickup is a violet diamond (`#a292fe`) (`draw()` in `src/play.ts`) that looks the same whatever relic it is, so the player cannot choose the good relic. The text appears only after the pickup.
3. **The kept relic is forced.** On death one random unowned relic is added to the save (`relicOnDeath`, `onOver`), even after dying in 1 s, and it cannot be dropped. After 3 deaths all three are kept and the meta is over; from then on no pickups appear (pickups only offer unowned relics) and every run starts with Greed and Ballast active.

The best strategy as built: ignore relic pickups until Glide is known and take only food. It is not the only strategy but no other beats it. The skill part is real: planning a route through spikes (0 on floor 1, up to 18) while the tick speeds up from 0.20 s to 0.09 s.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Swipe threshold | 24 design px of drag on the dominant axis, fires while the finger is still down; a second turn needs a fresh drag | `SWIPE_MIN`, `SwipeTracker` in `src/swipe.ts` |
| Keys | Arrows and WASD turn; Esc or P pauses; M mutes. Space does nothing in play | `src/play.ts` |
| Input to response | A turn is queued at once and applied on the next tick: 0 to 0.2 s later on floor 1, 0 to 0.09 s at the fastest | `turn()` and `tick()` in `src/sim/serpent.ts` |
| Input buffer | One slot (`nextDir`). A second press inside the same tick overwrites the first; the first turn is lost | `src/sim/serpent.ts` |
| Reversal | A turn straight back onto the neck is ignored, checked against the current heading | `turn()` |
| Move rate | 1 cell per tick: 0.20 s (5 cells/s) on floor 1 to 0.09 s (11.1 cells/s) from floor 12 | `tickSeconds()` |
| Frame step | A time accumulator; ticks are independent of frame rate. `dt` clamped to 0.1 s by `Game`, so a stall of 0.1 s can run up to 2 ticks at the fastest tick | `advance()` |
| Forgiveness | Glide (if owned): one wall or body hit per floor is ignored and the serpent stays put for that tick; spikes still kill. No coyote time | `hit()` |
| Screen shake and hit-stop | None. No particles, shake or hit-stop in this game | `src/play.ts` (no `Particles` or `Shake` import) |
| Cell size | `min(60, floor(560 / board size))`: 60 px at 8x8 down to 40 px at 14x14 | `cell()` in `src/play.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Floor 1 | 8x8, goal 3, 0 spikes, tick 0.20 s | `TUNING` in `src/sim/serpent.ts` |
| Floor 2 | 9x9, goal 4, 2 spikes, 0.19 s; relic pickups may start (60%) | `TUNING`, `placePickup()` |
| Floor 3 | 10x10, goal 5, 4 spikes, 0.18 s | same |
| Floor 4 | 11x11, goal 6, 6 spikes, 0.17 s | same |
| Floor 5 | 12x12, goal 7, 8 spikes, 0.16 s | same |
| Floor 6 | 13x13, goal 8, 10 spikes, 0.15 s | same |
| Floor 7 | 14x14, goal 9, 12 spikes, 0.14 s | same |
| Floors 8 to 10 | 14x14, goals 10 to 12, spikes 14, 16, 18, ticks 0.13 to 0.11 s | same |
| Floors 11 and 12 | goals 13 and 14, spikes capped at 18, ticks 0.10 s then 0.09 s (the minimum) | same |
| Floor 13 and on | Goal rises by 1 a floor with no cap; board, spikes and speed stay at their maximum | same |

The snake never shrinks across floors, so length is 3 plus the foods eaten (4 plus with Ballast, doubled growth with Greed). By arithmetic on the 14x14 board (196 cells, 18 spikes, 178 free) the board is full at about floor 17 (168 foods eaten after 16 floors, 187 after 17). No bot got past 9 floors cleared in the relic script, so this end is not reached in tests. What stops one strategy working forever: the speed and spikes rise together to floor 12; after that difficulty is flat except for the growing body. There is no difficulty-curve test for this game in [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md); the nearest evidence is the expert versus novice band in `serpent.test.ts`.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Floors 1 to about 5 for a skilled player (expert bot: 51 s); first death keeps the first relic | Nothing; relic on first death |
| Minute 5 | A few more runs; two to three relics kept after two to three deaths (a novice bot dies in 5 s, so this can be reached in under a minute of play) | Deaths |
| Minute 15 | All three relics kept (only 3 deaths needed) and no pickups; nothing left to unlock | Deaths |

The only content that unlocks is three relics, and they unlock by dying, not by skill. After the third death no progression remains except the best score.

### 2.2 Playtime and replay

Expected first session, runs per session and hours to see everything: not known yet. Everything (three relics, floors to 14x14, spikes at 18) is on screen by floor 11, but no bot got past 9 floors cleared (relic script), so the time to see floor 11 or 12 is not known yet. Replay drivers: the best score (key `best`), relics kept across runs for the first 3 deaths, and a new random layout each run (`Math.random` seed). There is no daily seed, no modes and no goals list. Test: runs per session across 5 players (6.3).

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| +10 points and a `eat` sound | Eating food | About every 2 s early (estimated, 5 cells per second over a few cells) |
| +50 points, `floor` sound, bigger board | Clearing a floor | About 6 to 12 s early; the expert bot clears 5 floors in 51 s |
| A relic: `relic` sound and a "Kept: ..." line | Dying (while some are unowned), or collecting a pickup | Up to 3 times ever from deaths; pickups on 60% of floors from floor 2 while any relic is unowned |
| "New best!" on the end card | Beating the saved best | When beaten |

The long-term goal is weak: the three relics run out after 3 deaths and two of them make runs harder (1.3).

### 2.4 Monetisation

N/A in practice for now, stated plainly: there are no ad calls. `src/play.ts` calls `portal.gameplayStart()` and `gameplayStop()` only; no `RunBreaks` or `commercialBreak` appears in the game code (status log, grep). The itch driver has no ads (`packages/portal/src/itch.ts`). If a portal build is made, the run-end card is the place for a break through `RunBreaks` (never before the first run, not within 90 s of the last, `packages/portal/src/run-breaks.ts`). Not built.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.3 s to the first drawn screen in the 25 Nov display test (Chromium, CPU slowed 4x, 4 Mbit/s, 70 ms latency; [display-test-perf.md](../display-test-perf.md)). First input: a tap on Play. The run starts at once, with no ready state or countdown. First reward: the first food, about 1 to 2 s later (estimate; the food is placed away from the head when there is room).
- What teaches the game (no wall of text): a title card of three short lines, plus a looping ghost hand that swipes towards the first food with the label "Swipe to turn" (`TeachOverlay` id `first-swipe`, `src/teach-step.ts`), a Skip button at design (1114, 616), and never shown on a save that already has a teach flag. Timing problem found in the code: the serpent starts mid-board facing right, so with no turn it hits the right wall on tick 4, 0.8 s after Play (head at column 4 of 8, cells 5, 6, 7 are free, the next is the wall). The ghost finger only starts to move at 0.5 s and finishes at 1.6 s (`handPose` in `packages/core/src/teach.ts`). A new player who watches the demo before acting will die on the first run. There is no pause or countdown for the first run.

### 3.2 Screens and hierarchy

Screen list: title (Play), play, pause (tap to resume), end of run (Retry and Menu). All at 1280 x 720 design units.

```
Play screen (1280 x 720 design px; shown at floor 3: 10x10 board, cells 56 px)
+--------------------------------------------------------------------------------+
| Floor 3 · 2 / 5 food            170                                     [MUTE] |
| Best 340                    (score, 48 px)                              88x88  |
| Relics: Glide                                                                  |
|                       +----------------------------+                           |
|                       | .  .  .  .  .  .  .  .  . |   board 560 px tall,      |
|                       | .  .  ^  .  .  O  .  .  . |   10 x 10 cells of 56 px, |
|                       | .  .  .  .  .  .  .  .  . |   centred at x = 640,     |
|                       | .  .  ooooH  .  .  ^  .  . |   grid lines 1 px         |
|                       | .  .  .  .  .  <>  .  .  . |                           |
|                       +----------------------------+                           |
|                                                          [Skip] (first run)    |
+--------------------------------------------------------------------------------+
H = orange head, o = teal body, O = cyan food circle, ^ = red spike diamond, <> = violet relic pickup diamond (spikes and the pickup are the same shape).
Board top y = 130, height 560. HUD text is 30 px (floor, best, relics) and 48 px (score).
```

```
End-of-run screen
+--------------------------------------------------------------------------------+
|        (dimmed play field, 75% overlay)                              [MUTE]    |
|            +--------------------------------------------+                      |
|            |             THE ABYSS TAKES YOU            |  title, 88 px        |
|            |                                            |                      |
|            |             You hit the wall.              |  or "A spike got     |
|            |   Floor 3 · 12 food · Score 170 · New best!|  you." / "You ran    |
|            |   Kept: Greed. Each food grows you by      |  into yourself."     |
|            |   two cells.                               |  "Kept" line only    |
|            |                                            |  while relics remain |
|            |      [ Retry ]        [ Menu ]             |                      |
|            +--------------------------------------------+  300 x 88 each       |
+--------------------------------------------------------------------------------+
Card 900 x 540 at (190, 70). Retry at (470, 500), Menu at (810, 500). Buttons ignore taps for the first 0.6 s.
```

What the player must read, in priority order: (1) the head, the food and the spikes; (2) the next cell in the heading; (3) food progress "2 / 5" and the floor (30 px, top left); (4) score (48 px); (5) relics (30 px). Minimum text: floor, best and relic text are 30 px, 1 px under the 31 px floor in [design-system.md](../design-system.md); the display test's text-size check passes ([display-test-findings.md](../display-test-findings.md)). Mute and the Retry and Menu buttons are 88 px (`buttonHeight`).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Food is a circle, spikes are red diamonds, the head is a different colour from the body, and the serpent is square-ish cells; there is a grid | Spike (red diamond) and relic (violet diamond) are the same shape and differ by colour only; relic kinds are not told apart at all; food (`#03edf7`) and body (`#04bbc2`) are similar cyans told apart by shape and size. Not tested with a simulator |
| Text size | Title 88, score 48, body 32, HUD text 30 design px | No text-scale setting; HUD text is 1 px under the 31 px floor |
| Controls | Swipe, arrows, WASD; Esc or P pauses; M mutes | No remapping; no one-tap or switch alternative; no slower speed option, with the tick falling to 0.09 s |
| Audio cues | Eat, turn, floor, death and relic each have a sound | A glide save plays the turn sample but has no visual and the number of glide charges is not shown; the game is playable muted |
| Motion | No shake, no particles and no flashing | The board resize at each floor is instant; no setting needed |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone, landscape | Drag anywhere on the canvas | Portrait on touch is blocked by the rotate notice and pauses the run. Safe area handled by `Game`. Layout passed on 800x450, iPad landscape, iPhone 15 and iPhone SE landscape ([display-test-findings.md](../display-test-findings.md)). Swipe feel on a real phone is not known yet; the smallest cell is 40 design px, about 20 CSS px on a 360 px high screen |
| Desktop | Arrows or WASD, or mouse drag | Esc or P pauses, M mutes |
| Iframe | Same canvas; board is centred at x = 640 | Not tested at a specific portal iframe size beyond the four layout devices |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy): setting `sea`, mood `tense`, mode `dark`, energy `high` (`scripts/design/briefs.mjs`). Palette from `src/theme.ts`: near-black teal background `#001017`, cyan food `#03edf7`, orange head `#fe9975`, red spikes `#ff645f`. Fonts Barlow Condensed (display) and Nunito (body). A dark flooded dungeon supports the "descending" idea, and the bright food and red spikes are the only high-contrast objects, so the player's eye goes to goals and threats. Weak spot recorded in the status log: the palette is close to Beam Blend's (design-system distance 0.034 on `bg`). Art is flat cells and diamonds; there is no water, dungeon or serpent art.

**Art direction: Pixel (#269, restyled 29 Nov 2026, [art-directions.md](../art-directions.md)).** The brief now carries `art: "pixel"`, so `src/theme.ts` is generated with Press Start 2P (display, 12.2 KB) and Nunito 600 (body, 16 KB), 28 KB of fonts against the 60 KB budget, radius 0, outline 4, lip 4, hard shadow 4 and a 4-unit pixel grid; the colours are unchanged (the old Barlow Condensed files were removed from `public/fonts/`). The title, buttons and score are Press Start 2P (title 64 stepping down to fit, buttons 32); the floor, best and relic lines are Nunito at 31 (they were 30 and in the display font). Drawing in `src/play.ts` uses the core pixel helpers: the board is a checkerboard instead of hairlines, cells are square with a 4-unit pixel outline, food is a stepped disc, spikes and the relic are stepped diamonds, and two layers of stepped skyline columns stand behind the board (`drawPixelScenery`). The cell size is now a multiple of 4 (60, 60, 56, 48, 44, then 40 from 13x13, was 60 down to 40 in steps of 1) and the board top moved from 130 to 128 so every edge is on the grid; the sim, swipe thresholds, tap targets and first-minute flow are untouched. Critique 29 Nov (self-scored, `test-results/critique/abyss-serpent/critique.md`, not committed): hierarchy 2, depth 2, cohesion 3, thumbnail 2, total 9 of 12. The Weak spot above (palette near Beam Blend) is now smaller: Beam Blend moved to Dark neon, and the pixel type, square cells and skyline set this game apart in the thumbnail. Spikes and the relic pickup are still the same shape (a diamond) told apart by colour only.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Turn | The head changes direction on the next tick | `turn.ogg`, volume 0.4 |
| Eat | Food moves, body grows, food count rises | `eat.ogg`, volume 0.5 |
| Clear a floor | Board grows by one cell, spikes appear | `floor.ogg`, volume 0.7 |
| Pick up a relic | Pickup disappears, HUD relic list grows | `relic.ogg`, volume 0.7 |
| Glide save | The serpent stays in place for one tick | `turn.ogg`, volume 0.6 |
| Die | Overlay card | `death.ogg`, volume 0.6; kept relic plays `relic.ogg` |

There are no particles, shake or tweens: juice is the weakest layer (status log). Audio sources and licences: five samples in `public/sfx/` that the code comments call Kenney Interface Sounds (CC0); no licence file ships with them ([third-set-games.md](../games/third-set-games.md) item S3-29, unconfirmed). Synth fallbacks if a file fails to load. Music is generated in code (`abyssSerpent` preset, harmonic minor, 70 bpm, energy 0.3, volume 0.18; `packages/core/src/music-presets.ts`), on only while a run is playing. Silent on purpose: title, pause, end card. Nobody has listened to the mix; loudness is not measured.

### 4.3 Shareable moments

The built moments are a long snake filling a 14x14 board with spikes around it, and the relic line on the death card. No capture feature and no juice built to look good as a GIF. Four static covers exist in `release/itch-covers/` (`abyss-serpent-cover-*.png`); whether a preview video exists for this game was not checked. Not known yet whether any frame is worth sharing. Test: ask 5 playtesters which moment they would send to a friend.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS 2D through `Game` from `@bg/core`, with the board drawn on one `Graphics` cleared and redrawn every frame (`draw()` in `src/play.ts`). No physics. The sim is `src/sim/serpent.ts`, pure TypeScript with no Pixi. Shared core used: `Game`, `GameAudio`, `MuteButton`, `MusicBed`, `TeachOverlay`, `Button`, `drawPanel`, the shared `Rng`. Deterministic parts: `newRun(seed, relics)` uses the seeded `Rng`; pickups come from a separate stream derived from the seed and floor so they do not depend on how the run played out; a test checks full-state determinism for a bot-driven run (`serpent.test.ts`). The tick is a time accumulator, so pace does not depend on frame rate. Not deterministic: the scene picks the seed with `Math.random`. Why it matters: determinism is what lets the bot test pacing without a person.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.3 s to first drawn screen (265 KB transferred), simulated low-end phone | `node e2e/perf-report.mjs`, 2026-11-25 ([display-test-perf.md](../display-test-perf.md)) |
| Frame rate | 60 fps (16.7 ms) | Median 16.7 ms, p95 16.7 ms on the idle first screen only; not measured mid-run | same report |
| Bundle size | 918 KB gzip per build | Per-game figure not recorded; largest of 90 portal builds 311 KB, most 280 to 300 KB | `npm run perf:bundle`, 2026-11-25 ([performance.md](../performance.md)) |
| Worst-case entities | 196 cells, 18 spikes, up to about 178 body cells | Redraw of up to 15 x 15 grid lines plus 200 shapes per frame; not profiled | `src/play.ts` |
| Bot-heavy sim cost | not set | Not timed | none |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Snake loop, floors, spikes, 3 relics, relic on death, in-run pickups, best score | In | The whole game |
| Mute, music, ghost-hand swipe demo | In | Added 26 Nov (status log) |
| Particles, shake, floor-clear flourish | Cut | None built; juice weakest layer |
| Bot that steers to relics | Cut | `src/sim/bot.ts` has no relic code, so relic balance is untested |
| Run-end ad break | Not built | itch build only |
| Make relics all beneficial and visible before pickup | Next | Fixes 1.3 |
| Ready state before the first run | Next | Fixes the 0.8 s first-run timing in 3.1 |
| Spike layout reachability check | Next | See 6.2 |
| Daily seed or a second mode | Next | Relics are exhausted after 3 deaths |

All of it is small enough for one person.

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | A hidden tab pauses the run (`visibilitychange`). Window blur alone does not pause, but the shared `Input` clears held buttons on blur. A portal ad sets `game.paused` and mutes audio (`src/main.ts`); the rotate notice pauses. Resuming has no countdown |
| Ad calls | None for breaks. `gameplayStart` on Play and resume, `gameplayStop` on death, pause and title |
| Saved data (keys, contents) | `best` (number), `relics` (array of relic names, written on each death), `taught:first-swipe` (boolean), through `game.storage` and the portal save backend |
| Storage blocked | `SafeStorage` falls back to memory for the session: relics and best last until the tab closes |
| Age rating | Not set or checked. Death is abstract (a card), no chat, no personal data; the footer says "saves your best score and relics in this browser. No personal information is collected." |

## 6. Document quality

### 6.1 Glossary and exact names

- **Floor:** a level of the run; shown as "Floor 1" for index 0 (`s.floor` is zero-based, the HUD adds 1).
- **Tick:** one move of one cell; length is `tickSeconds(floor)`.
- **Food goal:** foods to eat to clear the floor (`floorGoal`).
- **Spike:** a fixed cell that kills on contact; glide cannot save you from it.
- **Relic:** Ballast, Glide or Greed (`RELICS`). **Kept** relics start every run; **picked up** relics last for one run.
- **Glide:** one wall or body hit ignored per floor, refilled on each new floor.
- **Run:** one life; ends on death; `relicOnDeath` then keeps one unowned relic.
- **Expert bot / novice driver:** `chooseDir` and `noviceDriver` in `src/sim/bot.ts`.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Death card with the cause, floor, food, score and best; best saved if beaten; one unowned relic saved and named; Retry and Menu accept taps after 0.6 s |
| Restart mid-run | No restart in play. Esc or P pauses; the pause card has no Retry or Menu (tap resumes). To restart you must die or reload |
| Tab hidden or ad playing | Hidden: pause card and `gameplayStop`; ad: scene frozen and audio muted; both resume with no countdown, and the tick timer is not advanced while paused |
| Ad fails to load | Not applicable: no break ads are called |
| Storage blocked or save corrupt | Blocked: memory only. Corrupt: `SafeStorage.get` returns the fallback when the JSON is invalid or the basic type differs. A `relics` array of the right type with an unknown name would pass that check and then `RELIC_TEXT[name].name` in `updateHud` would throw. Not tested |
| Resize or rotate | Canvas refits; board is re-centred. Portrait on touch pauses and shows the rotate notice |
| Double tap or key mash | Two turns inside one tick: the second overwrites the first, so a quick "up then left" loses the up. A reversal is ignored. Mashing the same direction does nothing |
| Soft-lock possible? | Yes, rarely. The flood script found food walled in by spikes alone (body ignored) on 98 of 260,000 generated floors (0.04%): 3 of 20,000 on floor 2 rising to 14 of 20,000 (0.07%) on floors 9 to 13. The floor then cannot be cleared: the serpent can circle without dying and there is no timer; the player must steer into a wall. The body can also block food temporarily; that is recoverable. Glide's bounce stays put for one tick, then the next tick kills unless the player turned. A full board (about floor 17) is not tested |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| First run survives the opening | At least 4 of 5 new players survive 5 s on their first run | `?playtest=1` in a cold playtest ([game-quality-framework.md](../game-quality-framework.md) Stage 3); not run yet |
| First floor cleared | At least 3 of 5 clear floor 1 in their first 3 runs | Same playtest |
| Second run | At least 3 of 5 press Retry after the first death | Same playtest |
| Relics help | The expert bot's median score with all three relics is at least its no-relic score | Relic script gives 320 versus 550 for Greed alone: fails; a design target, not a test |
| Pacing bands | Expert median 4 to 8 floors and 30 to 120 s; novice median 2 floors or under and 20 s or under | `npx vitest run games/abyss-serpent` (`serpent.test.ts`) |
| Load | Under 5 s | Display test, 2.3 s |
| Unreachable food | 0 in 260,000 generated floors | Flood script gives 98; a design target |

### 6.4 Status, risks and open questions

Doc type: as-built, 2026-11-27. Differences from the status log, trusted from the code: (a) the log lists Ballast, Glide and Greed as relics without noting that Ballast and Greed give no benefit and slow the bot; (b) the log says "Two quick turns cannot reverse the serpent", true, but the second press also overwrites the first (one buffer slot); (c) the log does not say that pickups are drawn identically and the relic text is only known after pickup; (d) the third-set doc says `?autopilot` works in three games; the code also has it here (the status log already notes this).

| Risk or question | Test that would answer it |
|---|---|
| Two of three relics make runs worse and the kept relic is forced, so the meta is a ratchet that ends after 3 deaths | Playtest: do players dislike the kept relic? Fix: give Ballast and Greed a bonus (points per cell) or make relics a choice |
| Relic pickups are indistinguishable | Screenshot check; fix: a different shape or colour per relic with a label |
| First run: the serpent hits the wall 0.8 s after Play and the demo finger is too slow to help | Playtest: count first-run deaths under 3 s; fix: a ready state |
| Food can be walled in by spikes (0.04% of floors, up to 0.07% on floors 9 to 13) | Re-run the flood script after adding a reachability check |
| The bot ignores relics, so relic balance is untested | Add a relic-aware bot and re-run the relic script |
| Deaths and relics end the roguelike meta quickly (3 deaths) | Playtest runs per session; consider a larger relic pool |
| Hold the last turn only (1 slot) loses a fast second turn | Record double-swipes per run in a playtest |
| Palette near Beam Blend's (design-system distance 0.034) | Compare screenshots side by side |
| A corrupt `relics` array with an unknown name would throw in the HUD | Write `["x"]` into storage and reload |
| Sound licence unconfirmed | Add the Kenney licence file (S3-29) |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | One verb-led sentence names the steering and the relic-on-death twist |
| 0.2 | 1 | Device, orientation, session length from the bots and iframe given, but the audience is "not known yet" |
| 0.3 | 1 | Names genre references and states the thin difference, but no hook check and nothing verified on a portal |
| 1.1 | 2 | Loop table with tick times, sounds and points per step |
| 1.2 | 1 | Names the evidence and the test, but fun is unmeasured and floor timings are estimates |
| 1.3 | 2 | States three measured reasons the relic trade-off is flawed and the best strategy |
| 1.4 | 2 | Table with swipe threshold, tick range, buffer depth, forgiveness and the absence of shake |
| 1.5 | 2 | Full per-floor table with every figure, the end-of-board arithmetic and the missing curve test named |
| 2.1 | 1 | Table is honest that only dying unlocks relics, but minutes 5 and 15 are bot-based |
| 2.2 | 1 | Replay drivers listed, but first session and runs per session are "not known yet" |
| 2.3 | 2 | Reward table with intervals and the weak long-term goal stated |
| 2.4 | N/A | No ad or purchase code exists in the game; the doc says where a break would go |
| 3.1 | 2 | Load 2.3 s, instant start, the 0.8 s wall timing against the demo timing worked out from the code |
| 3.2 | 2 | Two ASCII wireframes with coordinates, a priority list and the 1 px text miss |
| 3.3 | 2 | Table with what is done and not, including same-shape spikes and relics and the hidden glide charge |
| 3.4 | 1 | Devices given, but real-phone swipe feel and portal iframe sizes are unknown |
| 4.1 | 2 | Brief, palette, Pixel direction, fonts and drawing rules tied to the mechanic, with a 9 of 12 critique (29 Nov); spikes and relics still share one shape |
| 4.2 | 2 | Per-action table, sources, licence gap, silence and the absence of juice stated |
| 4.3 | 1 | Names moments but admits none is built or verified and cover and video status is unchecked |
| 5.1 | 2 | Renderer, sim split, shared parts and exactly what is deterministic |
| 5.2 | 1 | Load and idle frame measured; bundle for this game, in-play frame time and memory are not |
| 5.3 | 2 | In, cut and next with reasons |
| 5.4 | 2 | Pause, save keys, blocked storage and age rating with actual behaviour; the corrupt-array case flagged |
| 6.1 | 2 | Glossary with exact names and zero-based floor note, banned-word scan clean |
| 6.2 | 2 | Full edge-case table, with a measured soft-lock rate and the missing restart |
| 6.3 | 1 | Pass lines given with commands, but real-player lines are unmeasured |
| 6.4 | 2 | Doc type, date, four differences from the log, ten risks each with a test |

**Total:** 43 of 52 (83%). **Result:** pass. **Gaps to close:** 0.2, 0.3, 1.2, 2.1, 2.2, 3.4, 4.3, 5.2 and 6.3 are 1s because no real player, hook check or in-play measurement exists: run the 5-player cold playtest with `?playtest=1`, a 3-game hook check and a bundle and in-play frame measure. The game itself should change: (1) fix the relics: make Ballast and Greed beneficial, show which relic a pickup is, and stop forcing a relic on death; (2) add a ready state or countdown before the first run (the serpent hits the wall at 0.8 s) and a Menu on the pause card; (3) check that food is reachable from the head after placing spikes, and validate the saved `relics` names.
