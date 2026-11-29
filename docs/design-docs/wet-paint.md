# Wet Paint design doc

- **Folder:** `games/wet-paint`
- **Doc type:** as-built (written from the code on 2026-11-27; the game was built first)
- **Last checked against the code:** 2026-11-29, meta layer added for #251 (daily board, streak with grace days, paint chips, achievements and share text on the shared `Meta`, `src/meta.ts`). The rest of the doc was last checked on 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/wet-paint.md](../games/wet-paint.md) (and the shared [third-set-games.md](../games/third-set-games.md), whose Wet Paint row is from 25 Nov and out of date)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game. Every statement about difficulty comes from the solver and tile counts in the code, not from people.

## 0. Concept

- **Hook (one sentence, verb-led):** Walk a painter over every floor tile exactly once, where each tile you leave stays wet and cannot be stepped on again, so you must plan a route that does not paint you into a corner.
- **Audience and session:** Players of short logic puzzles, phone first. Landscape only (`orientation: "landscape"` in `src/main.ts`; an upright touch device shows a rotate notice and pauses). A level has 12 to 31 steps in the campaign (floor tiles minus the start, from `src/levels.ts`), with no timer. Real level time and session length: not known yet; the test is five cold playtests (`?playtest=1` is not wired into this game, see 6.4). Played on itch.io first, in the browser (`.env.itch`, status log).
- **Nearest live games and the difference:** From general knowledge, not from a portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set). Roller Splat and similar "paint every tile" swipe games: the ball slides until it hits a wall. One-line or "Hamiltonian path" puzzle apps: draw one line through every cell. Wet Paint's difference is the framing and a step-by-step walk: one tile per move, no sliding, with unlimited undo whose count sets the stars. The mechanic itself is the standard one-visit grid path; the hook check has not been run.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Read | Looks at the board | Dry tiles are light, walls dark, the painter is an accent dot, legal next tiles have a green ring | Not measured | None |
| 2. Step | Taps a green-ringed neighbour, drags across tiles, or presses an arrow key | The tile turns water blue with an inner ring, 8 particles splash, a "step" sample plays | Instant on input (one step per tile entered) | "N / M painted" counter rises |
| 3. Dead end | Notices no way on | If no dry neighbour is left and floor remains: "Stuck!", a shake (0.45), a "stuck" sample, overlay with Undo, Retry, Menu | After 0.5 s the buttons respond | None |
| 4. Recover | Presses Undo (or Z) to unpaint the last step | Pop of 5 particles, "undo" sample, tile dries | Instant | None; the undo count goes up by 1 |
| 5. Win | Paints the last floor tile | 40-particle burst, "win" sample, "Every tile dry", stars, Next and Menu | After 0.5 s the buttons respond | 1 to 3 stars |

The campaign steps per level are 12, 14, 16, 15, 19, 22, 22 and 31 (floor tiles minus the start, counted from `CAMPAIGN` in `src/levels.ts`). Time per step and per level: not measured.

### 1.2 Why one loop is fun on its own

Intent: each step is an easy local choice with a delayed consequence, so the pleasure is spotting the route before committing. It works without any meta; the game only has a campaign and star counts. Evidence is solver and unit tests only: `src/levels.test.ts` proves every campaign level has a route and 300 generated seeds are solvable and non-trivial, and `src/sim/grid.test.ts` covers the rules. They prove every board can be won. They say nothing about whether finding the route is enjoyable or too easy: the solver finds a route with a depth-first search, which says nothing about how hard it is for a person. Test that would settle it: two minutes of self-play on levels 1 to 8, then five cold playtests recording undos and time per level.

### 1.3 Choices and risk versus reward

- **Which neighbour to step to.** From each tile the player chooses among up to three open neighbours. A wrong early choice can make the board unwinnable several steps before the game says so: "Stuck" appears only when the painter has no dry neighbour, not when the remaining floor is already cut off.
- **Undo or press on.** Undo is unlimited, but each use counts: 3 stars with 0 undos, 2 with 1, 1 with 2 or more (`stars()` in `src/play.ts`). Stars are the only stake.
- **Best known strategy:** look ahead for tiles with one open neighbour (they must be the last tile, the same rule the solver uses to cut dead branches in `src/sim/solver.ts`), and keep the unpainted floor in one connected region. It is the only strategy; there is no alternative path to the goal except trial and undo.
- **The star reward is weak.** Retry (on the stuck screen) starts the level again with undos back at 0, so a player who got stuck can restart and still earn 3 stars (see 6.4).

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Step input | Tap an open neighbour, press and drag across tiles (one step per tile entered), or arrow keys (one step per press) | `inputTarget` in `src/play.ts` |
| Input to response | A step is applied in the frame of the input (no fixed step; this is a turn-based sim) | `doMove` in `src/play.ts` |
| Undo | Undo button bottom left (always visible in a level), `Z`, or the stuck-screen button; unlimited; refused at the start tile | `doUndo`, `undo` in `src/sim/grid.ts` |
| Tile size | `min(84, floor(480 / max(w, h)))` design units: 84 for boards up to 5 wide or tall, 80 for 6 | `boardLayout` in `src/teach.ts` |
| Drag lock | A press that starts on mute, skip, undo, an overlay, or right after a level start, resume or undo, cannot step the painter until released | `dragLocked` in `src/play.ts` |
| Shake | `Shake(12, 0, 2.5)`; stuck 0.45; scaled to 0 under `prefers-reduced-motion` | `src/play.ts`, `src/fx.ts` |
| Particle pool | 160; step splash 8, undo pop 5, win burst 40 | `src/fx.ts` |
| Buttons delay | Win and stuck buttons accept input after 0.5 s | `update()` in `src/play.ts` |
| Pause | Esc or P; tap, Esc or P resumes; tab hidden and wrong orientation pause | `update()`, `onVisibility` |
| Input buffer, hit-stop, coyote time | None | not in code |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Campaign 1 to 8 | Boards 4x4, 4x4, 4x6, 5x4, 5x4, 6x4, 5x5, 6x6 with 13, 15, 17, 16, 20, 23, 23 and 32 floor tiles and 3, 1, 7, 4, 0, 1, 2 and 4 walls (counted from the rows) | `CAMPAIGN` in `src/levels.ts` |
| Shape of the ramp | Floor count dips at level 4 (16 after 17) and jumps 39% at level 8 (23 to 32). Level 5 is a plain 5x4 rectangle with no walls | arithmetic from `CAMPAIGN` |
| Endless after level 8 | Random boards 4 to 6 wide and 4 to 6 tall, wall chance 10% to 25%, at least 12 floor tiles and 3 walls, kept only if the solver finds a route within 3000 nodes; board n uses seed 1000 + n | `generateLevel` in `src/levels.ts` |
| What stops one strategy | Nothing needed; each board needs fresh route-finding. Not known yet: whether endless boards are easier than level 8 (they average fewer tiles than 32) | `levels.ts` |

There is no difficulty-curve test for this game ([difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md) covers only the second set). `src/levels.test.ts` asserts only that the second half of the campaign has a higher average floor count than the first.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Level 1 (13 tiles, 12 steps) with a ghost-hand demo of the first move | A fresh save |
| Minute 5 | Further campaign levels (up to the 8 available, depending on solving speed; not measured) | Winning the previous level raises `unlocked` |
| Minute 15 | Level 8, then endless boards by pressing Next | Winning level 8; endless progress is not saved |

There is no level select: Play always starts at the highest level reached (`startLevel(this.unlocked)` in `src/play.ts`).

Meta layer (#251, `src/meta.ts` on the shared `Meta` in `packages/core/src/meta.ts`): a first-time player sees the title and the Play button exactly as before, and Play goes straight to level 1. After the first board is painted (`isReturning`), the title shows a second button, Daily board, beside Play and one extra line ("3-day streak · Daily board open"). The daily board is `generateLevel(seed)` with the date seed (`Meta.daily().seed % 1,000,000`), so it is the same for everyone on a date; `generateLevel` only returns boards the solver has proved solvable (`levels.test.ts`), and `meta.test.ts` re-proves 30 consecutive daily seeds. Its score is the undo count (fewest counts), the same star rule as the campaign.

| Time | Meta layer |
|---|---|
| Minute 1 | Nothing new. Title, Play, level 1 as before |
| Minute 5 | After the first board: the Daily board button and the streak line on the title; a result line when a chip or achievement is earned (the first achievement, "Eight boards painted", needs 8 boards) |
| Day 2 to 7 | The streak grows by painting any board on consecutive days; each flawless (no undo) campaign level collects its paint chip (8 in all) |
| Day 7 | One grace day is earned at every 7th streak day, at most 2 held: a single missed day keeps the streak and the result says "(grace day used)" |

### 2.2 Playtime and replay

- First session: not known yet. The whole campaign is 151 minimum steps (12 + 14 + 16 + 15 + 19 + 22 + 22 + 31, arithmetic from `CAMPAIGN`), plus thinking and undos.
- Replay drivers: stars per level (saved, but never shown again after the win screen; there is no level select to see them), and endless boards, which are deterministic by index (board n is always the same) but whose progress is not saved: winning level 8 does not raise `unlocked` above 7 (`onWon` in `src/play.ts`), so Play after quitting an endless run restarts at level 8.
- Hours to see everything: the campaign is short; endless is unbounded (board seeds 1000 and up) but unsaved. How long players stay: not known yet.
- Replay drivers added by the meta layer: one daily board per date (unbounded: a new seed every day), a streak with grace days, eight paint chips (a flawless clear of each campaign level), six achievements (8 and 50 boards, 10 without an undo, 10 endless boards, 7 and 30 dailies) and a spoiler-free share text. Counters cannot be farmed: the daily counts once per date for "boards" and "dailies"; the chip needs 0 undos; the daily result is not stored with the level stars (a new id each day would grow the save). The chips are a progress display only: there is no cosmetic they unlock yet. Since there is still no level select, a chip can only be chased on the level the game opens on (a Retry, or the Menu then Play) — see 6.4.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Splash and step sample | Each step | Every move |
| "N / M painted" counter | Each step | Every move |
| Win burst, "Every tile dry", stars | Level complete | Once per level, 12 to 31 steps apart in the campaign |
| Stars saved | Better star count than the saved one | Per level |
| Long-term | Highest level reached (`unlocked`) | Per level |
| Paint chip, achievement line | A flawless campaign level; a counter reaches its target | One line shown per win; 8 chips and 6 achievements in total |
| Streak line | A board painted on consecutive days | Once per day |
| Daily share text | Share button after the daily board | Per daily |

### 2.4 Monetisation

Itch build: no ads (`ItchDriver.hasAds = false`, `packages/portal/src/itch.ts`) and no purchases. Portal builds: none wired. This game has no `RunBreaks` and no `commercialBreak` call (status log, confirmed in `src/play.ts`), so a portal build would show no ads at all. `portal.gameplayStart` and `gameplayStop` bracket each level. No rewarded ads or purchases, so nothing favours paying. A break after a level win (not stuck) would be the natural place if revenue is wanted later.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.7 s measured on a phone profile with the CPU slowed 4x, 4 Mbit/s and 70 ms latency ([display-test-perf.md](../display-test-perf.md), 2026-11-25, 256 KB transferred, frame median 16.7 ms, p95 16.8 ms). It predates the juice and music commits of 26 Nov. One tap on Play starts level 1 at once. First reward: the first step's splash and sample, at the player's first tap or drag.
- What teaches the game (no wall of text): the title reads two lines ("Walk every tile. Each tile you step on stays wet." / "You can't step on wet paint. Undo costs you a star."). On level 1 of a fresh save, a ghost hand drags from the start tile to the next tile on the solver's route with the label "Drag to the next tile" and a Skip button (top centre); the first legal move or Skip ends it (`firstMoveSteps` in `src/teach.ts`). Whether a stranger understands "plan ahead" from this: no evidence yet.

### 3.2 Screens and hierarchy

Screens: title (rules, Play), play (HUD and board), paused ("Paused / Tap to resume"), stuck (Undo, Retry, Menu), won (stars, Next, Menu). No level select, no settings. Positions are design units at 1280 x 720 (`buildHud`, `showOverlay` in `src/play.ts`; `boardLayout` in `src/teach.ts`).

```
Play screen (1280 x 720), example 5 x 4 board
+----------------------------------------------------------------+
| Level 5                        [ Skip ]               [mute]   |
| 7 / 20 painted . 0 undos       (demo only,           (88x88)   |
|                                 x 565, y 20)                   |
|            y 150 (field top)                                   |
|              [~][~][~][ ][ ]                                   |
|              [~][@][o][ ][ ]    ~ wet (blue, inner ring)       |
|              [ ][ ][ ][ ][ ]    @ painter (accent dot)         |
|              [ ][ ][ ][ ][ ]    o open next move (green ring)  |
|            y 630 (field bottom)   # wall (dark tile)           |
|   [ Undo ]                                                     |
+----------------------------------------------------------------+
Board centred at x 640 in the 480-high field; tile 84 units
for boards up to 5 across, 80 for 6. Undo button at (150, 640).
```

```
Win screen                              Stuck screen
+------------------------------+        +------------------------------+
| +--------------------------+ |        | +--------------------------+ |
| |      EVERY TILE DRY      | |        | |         STUCK!           | |
| |       ***   0 undos      | |        | |  No dry tile next to you.| |
| |                          | |        | |  Undo a step, or retry.  | |
| |  [ Next ]     [ Menu ]   | |        | | [Undo] [Retry]  [Menu]   | |
| +--------------------------+ |        | +--------------------------+ |
+------------------------------+        +------------------------------+
Panel 960 x 470 at x 160, y 110. Title y 190, body y 335, buttons y 470.
Win: Next x 470, Menu x 810. Stuck: Undo x 340, Retry x 640, Menu x 940.
```

(Numbers and star glyphs shown are example text, not results.) What the player must read, in priority order: 1) which neighbouring tiles are open (green ring), 2) where the painter is, 3) which tiles are wet, 4) the painted counter, 5) the level name. Text sizes come from `theme.scale`: no readable text under 31 design units ([design-system.md](../design-system.md)), except the Skip label at 30 (`TeachOverlay`). Board tiles are 80 to 84 units, below the 88-unit tap-target rule; the display test checks buttons only. Not known yet whether 80-unit tiles are hard to hit on a phone (phone test). The display test reports tap-size, safe-area, text-size and off-screen all "ok" for this game on four device sizes ([display-test-findings.md](../display-test-findings.md), 2026-11-26), on the title and the first play screen only.

**Probable layout flaw, from reading the code, not seen on a screen:** the game uses `fit: "expand"` (the view widens past 16:9, `viewWidth` up to 21:9), but the board (`x0` from 640), the overlay dim and panel (1280 wide, centred at 640), and the mute button (`1280 - 88 - 24`) use fixed design x with no offset for `viewWidth`. On an iPhone 15 landscape (852 x 393, view about 1561 units wide) the board would sit about 140 units left of centre and the overlay dim would end 281 units short of the right edge. Test: a screenshot at 852 x 393 and 1280 x 720.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Wet and dry tiles differ by an inner ring as well as hue (`draw()` in `src/play.ts`); open moves are a ring shape; walls are dark | The painter dot, wet blue and open-move green rely on colour against light floor; no palette check was run |
| Text size | Nothing below 31 design units except the Skip label (30) | No text-scale option |
| Controls | Tap, drag, or arrow keys; Z undoes; Esc or P pauses | No remapping; no hint button; no way to restart a level in play (Retry appears only on the stuck screen) |
| Audio cues | Mute button and `M`; every sample has a visual twin (splash, shake, overlay); nothing needs sound | No separate volume control |
| Motion | `prefers-reduced-motion` sets shake to 0 | Particles cannot be switched off; they are short (0.15 to 1.1 s) |

Gap to close: a hint or "show route" option for players who cannot find a route, and a restart button available during play.

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Tap or drag on tiles; Undo button | Landscape only; portrait blocks play and pauses. Real phone: not tested. See 3.2 for the probable off-centre issue on wide phones and the 80-unit tiles |
| Desktop | Click, drag, arrow keys, Z, Esc or P | Arrow keys move only to a neighbour that is dry |
| Tablet | Tap | Narrower than 16:9 fits the full design width |
| Portal iframe | Same as desktop | Scaled by `expandFit` up to 21:9 (`packages/core/src/scale.ts`) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting candy, mood playful, mode light, energy medium. Resulting theme (`src/theme.ts`): background `#fecee8` (pink), primary `#02736e` (teal), secondary `#eda4cc`, accent `#941862` (painter), danger `#d33a3c`; fonts Fredoka 700 and Nunito 600. Tiles are rounded squares: dry floor is the lightest theme colour, wet tiles are the water material with a darker inner ring, walls are ink (`src/play.ts`). The paint metaphor is carried by wet tiles that turn blue and cannot be re-entered, which is the rule itself. Whether the candy look shows on screen: not checked by anyone yet.

**Art direction: Soft toy (#270, restyled 29 Nov 2026, [art-directions.md](../art-directions.md)).** The brief gains `art: "toy"`: `src/theme.ts` keeps Fredoka 700 and Nunito 600 (31 KB) with the Soft toy shape language (radius 28, panel 32, outline 5, lip 8, object rounding 0.4, lit). The candy look is now checked on screen (the "unchecked" note above is closed by the 29 Nov critique shots): each floor tile is a painted block with a lip inside its cell (`drawToyBlock`: lip, fill, gloss bar, thick outline), wet tiles are the water blue with the darker inner ring, the painter is a glossy ball (`drawToyDisc`), walls stay flat recessed ink slots, buttons carry a gloss bar, and two shelves of fat blocks (`drawToyScenery`) stand behind the board. Tile grid, hit areas, the sim, 88-unit buttons and the first-minute flow are untouched. Critique 29 Nov (self-scored): hierarchy 2, depth 2, cohesion 2, thumbnail 2, total 8 of 12. Known: the ghost-hand caption is dark on the dark ball at the phone size (existing).

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Step | 8 particles in the paint colour, tile turns blue | Kenney sample `step.ogg` at 0.5, synth `click` fallback |
| Undo | 5-particle pop, tile dries | `undo.ogg` at 0.5, synth `click` fallback |
| Stuck | Shake 0.45, overlay | `stuck.ogg` at 0.6, synth `lose` fallback |
| Win | 40-particle burst, stars | `win.ogg` at 0.7, synth `win` fallback |
| Play starts | None | Music starts |

Audio sources and licences: four recorded effects in `games/wet-paint/public/sfx/` (`step.ogg`, `undo.ogg`, `stuck.ogg`, `win.ogg`), described in code comments as Kenney Interface Sounds (CC0). **No licence or credits file ships in the game folder** (audit item R3, [audit-2026-11-25.md](../audit-2026-11-25.md)). Music is the shared procedural `wetPaint` preset (E dorian, 72 bpm, energy 0.3, `packages/core/src/music-presets.ts`), synthesised in code, playing only in play mode. Mute persists. No one has seen the juice or listened to the sounds and music.

### 4.3 Shareable moments

Intended: the win burst over a fully blue board, and the last step into a tight route. The daily board has a share text, built by `dailyShare` in `src/meta.ts` through `Meta.share`: `Wet Paint daily 2026-12-03`, `Score: ★★☆`, `1 undo`, plus `Streak: N days` above 1. It shows stars and undos and never the route. The Share button replaces Next on the daily win screen (Share left, Menu right); on a phone it opens the Web Share sheet, elsewhere it copies and reads "Copied!" for 1.8 s, and if both fail it reads "Not copied". Covers exist in `release/itch-covers/` in four sizes (`wet-paint-cover-16x9-1280x720.png`, `1x1-1080x1080`, `2x3-1080x1620`, `630x500`, seen in a directory listing on 2026-11-27; the status log's "no covers" is out of date). Whether they show the wet-paint twist: not looked at. No GIF cover or preview video exists. Test: capture an `?autopilot` run (dev build only) of level 8.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

Pixi 2D drawing with Graphics only (no sprites), using `packages/core` (`Game`, `GameAudio`, `MuteButton`, `MusicBed`, `TeachOverlay`, `Particles`, `Shake`, theme helpers) and `createPortal`. No physics engine and no fixed step: the game is turn-based, so only particles and the shake depend on frame time. The sim (`src/sim/grid.ts`) is pure and deterministic; `src/sim/solver.ts` is a depth-first search that cuts a branch when more than one unpainted tile has at most one open neighbour. The solver does four jobs: it checks campaign levels in tests, it filters endless boards, it draws the first-move demo, and the dev autopilot replays its route. Endless board n uses seed 1000 + n through a small seeded generator, so the same index gives the same board.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.7 s (throttled phone profile) | `e2e/perf-report.mjs`, [display-test-perf.md](../display-test-perf.md), 2026-11-25 |
| Frame rate | 60 fps | Median frame 16.7 ms, p95 16.8 ms on the idle first screen. Not measured during play | `e2e/perf.spec.ts` (idle screen only) |
| Bundle size | Under 918 KB gzip ([performance.md](../performance.md)) | Display-test build JS: 846,697 bytes raw, 236,157 bytes gzip (`gzip -c`, 2026-11-27, `games/wet-paint/dist-display/assets`). The itch build was not measured separately | `gzip -c` on the built file |
| Level generation | Under 100 ms per board | The test bound is 100 ms over seeds 1 to 300 (the real maximum is not recorded); budget 3000 solver nodes, 40 attempts | `src/levels.test.ts` |
| Memory, worst-case entities | Not set | At most 36 tiles and 160 particles; memory not measured | `src/levels.ts`, `src/fx.ts` |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 8-level campaign, endless boards, undo, stars, stuck and win screens, pause, teach demo, juice, mute, music | In | Built (status log, code) |
| Daily board, streak with grace days, paint chips, achievements, share text (`src/meta.ts`, 11 tests) | In (#251) | A reason to come back; no first-minute change |
| Daily reward currency, cosmetics for the chips | Not built | Nothing to spend or unlock yet |
| Level select, saved endless progress, star display after winning | Cut so far | Not built; `unlocked` caps at level 8 |
| A real par or move-based stars | Cut | Every full route is the same length, so undo count is the only measure (comment in `src/play.ts`) |
| Run-end ad break on portal builds | Cut so far | Not wired; itch needs none |
| `?playtest=1` log | Cut so far | Only 5 other games have `attachPlaytest` in `main.ts`; needed for G1 |
| Phone test | Next, needs a person | Never tested on a device |
| More mechanics (one-way tiles, switches) | Not planned | The status log notes one mechanic only |
| Itch page, build and upload | Next | `build:itch` exists; no `release/wet-paint-itch-*` zip was found on 2026-11-27 |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden and wrong orientation pause a playing level; window blur alone does not. An ad sets `game.paused` and mutes audio (`src/main.ts`). Resume needs a tap, Esc or P with no delay |
| Ad calls | None for breaks. `gameplayStart` and `gameplayStop` around each level. After Undo from the stuck screen the level plays on but `gameplayStart` is not called again (`doUndo` in `src/play.ts`) |
| Saved data (keys, contents) | `wet-paint:unlocked` (number), `wet-paint:stars` (object of level id to stars), `wet-paint:taught:first-move` (boolean), `wet-paint:meta` (the shared versioned `Meta` record: streak, grace days, daily best, chips, counters, achievements, a 30-entry history), `wet-paint:muted` (`SafeStorage`, `packages/core/src/storage.ts`) |
| Storage blocked | Falls back to memory for the session; progress, stars, the streak and the chips are lost on reload; no message |
| Age rating | Not recorded for this game. Abstract tiles, no violence or text input; to be set on the portal form |

## 6. Document quality

### 6.1 Glossary and exact names

- **Board:** `w` by `h` grid; **floor** tiles can be walked, **walls** (`#`) cannot; `S` marks the start tile (also floor).
- **Painted or wet:** a tile the painter has stood on, including the start tile. **Open move:** an unpainted floor neighbour of the painter's tile, drawn with a green ring.
- **Path:** the ordered list of painted tiles; its last item is where the painter stands.
- **Stuck:** the painter has no open move and floor remains. **Won:** painted count equals the floor count.
- **Undo count:** undos used in this attempt; **stars:** 3 with 0, 2 with 1, 1 with more.
- **Campaign:** levels 1 to 8; **endless:** generated boards from level 9 on, index 8 and up. **Design units:** the 1280 x 720 canvas.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | There is no loss. Stuck shows an overlay with Undo, Retry and Menu; the buttons respond after 0.5 s |
| Restart mid-run | No restart control while playing. Undo steps back one tile at a time (each counts). Retry exists only on the stuck screen. Menu then Play restarts the highest level reached, so mid-level progress is not saved |
| Tab hidden or ad playing | Hidden tab pauses and music stops; an ad sets `game.paused`. The pause screen waits for a tap |
| Ad fails to load | Not applicable: no ads are called |
| Storage blocked or save corrupt | Blocked: memory only. A corrupt `unlocked` of the wrong type is replaced by 0 and a corrupt `stars` by an empty object (`SafeStorage.get` type check) |
| Clock moved | `Meta` ignores a clock earlier than the last played day (no streak change, no second daily); a jump forward past the grace days resets the streak and the win screen says "(was N)". The daily board follows the device date |
| Resize or rotate | The board is laid out from the current board size at fixed design x (see 3.2); portrait on touch pauses the run |
| Double tap or key mash | One step per tile entered (`dragTile`); a repeated tap on the same tile does nothing, a tap on a wet or non-adjacent tile is ignored; arrow keys step once per press. Undo mashing is allowed and each press costs a star until the start tile |
| Soft-lock possible? | No hard lock: unlimited undo returns to the start. A doomed position (remaining floor cut off, painter not yet stuck) is not announced; the player keeps walking until stuck or until they undo |

### 6.3 Success measures

These are proposed pass lines from the Stage 3 table in [game-quality-framework.md](../game-quality-framework.md), not results.

| Measure | Pass line | How measured |
|---|---|---|
| Started without help | 4 of 5 testers | Cold playtest; needs `?playtest=1`, not wired in this game |
| Second run | 3 of 5 testers play 2 or more levels | Same |
| Median session | 8 min or more | `sessionMs` in the playtest log |
| First fun moment | Under 10 s from first input to first step | Needs measuring |
| Level 1 solved | 4 of 5 testers finish level 1 within 60 s | Playtest log |
| Campaign solvability (existing) | All 8 campaign levels and 300 endless seeds solvable, generation under 100 ms | `src/levels.test.ts` (not re-run for this doc) |

### 6.4 Status, risks and open questions

| Risk or question | Test that would answer it |
|---|---|
| The mechanic is the standard one-visit grid path; the hook is weak (status log, one mechanic only) | Hook check against live portal games; a cold playtest |
| Stars depend on undo count only, and Retry resets the count, so a stuck player can restart and still earn 3 stars | Decide whether Retry should keep the count; playtest |
| Stars are saved but never shown again, and there is no level select | Playtest: do players come back for stars |
| The daily score is the undo count and Retry resets it, so a daily can be "improved" by restarting; paint chips can only be chased on the current level | Playtest; if it matters, keep the undo count across Retry for the daily, or add a level select |
| The Daily board button sits beside Play on the title only for returning players; whether they notice it is not known | Cold playtest, second session: count taps on Daily board |
| Endless progress is not saved: after level 8, Play restarts at level 8 | Fix `unlocked` handling, or accept |
| Endless boards (random 4 to 6 squared, at least 12 tiles) may be easier than level 8 (32 tiles), so the ramp may fall after level 8 | Average solver nodes per endless board against levels 1 to 8; playtest |
| Campaign ramp dips at level 4 and jumps at level 8 (tile counts only; tile count is not difficulty) | A solver-search-size measure per level, as Beam Blend has |
| No hint, no restart in play, no warning for a doomed position | Playtest: watch for players who walk on after the board is lost |
| Tiles are 80 to 84 units, under the 88-unit tap-target rule | Phone test |
| The play area is probably off-centre on screens wider than 16:9 (3.2) | Screenshot at 852 x 393 |
| After Undo from the stuck screen `gameplayStart` is not called again, so a portal may think play stopped | Check with the portal SDK driver; add the call |
| No ads on portal builds, so no revenue there | Decide after the itch result; add `RunBreaks` |
| The sound files claim CC0 Kenney with no licence file in the folder (audit R3) | Add `CREDITS.md`, as Merge Dock has |
| `?playtest=1` is not wired | Add `attachPlaytest`; run `e2e/playtest.spec.ts` |
| Sound, music and juice never seen or heard | Play on a phone with sound |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook sentence is verb-led and names the twist: wet tiles cannot be re-entered |
| 0.2 | 1 | Landscape, steps per level and platform stated; device mix and session length are "not known yet" |
| 0.3 | 1 | Names Roller Splat and one-line puzzles from memory and admits the mechanic is standard, but no hook check exists |
| 1.1 | 2 | The loop table has five steps with feedback and counts; time per step is stated as not measured |
| 1.2 | 1 | Names the solver tests and the playtest, but no evidence the search is enjoyable |
| 1.3 | 1 | Choices and the strategy are stated and the weak star stake is admitted, but there is one strategy to test |
| 1.4 | 2 | The feel table gives input, tile size, drag lock, shake, pool and delays, and says no buffer exists |
| 1.5 | 1 | The ramp table has exact tile counts and notes the dip, but no difficulty-curve test exists |
| 2.1 | 1 | Table is concrete (level 1, level 8, endless) plus the meta rows, but minute 5 depends on solve speed not measured (re-scored for #251: still 1) |
| 2.2 | 1 | Gives 151 minimum steps, the unsaved endless issue and the daily, chip and anti-farming rules; session length is not known yet (re-scored for #251: still 1) |
| 2.3 | 2 | The reward table has trigger and interval for each reward, with step and level counts, now with chips, streak and share |
| 2.4 | 2 | No ads on itch, none wired for portals (stated), no purchases, and where a break would sit |
| 3.1 | 2 | Load 2.7 s measured with source, first input and reward stated, teach steps exact |
| 3.2 | 2 | Three wireframes follow `showOverlay` and `boardLayout` coordinates; priority list given; layout flaw recorded |
| 3.3 | 2 | The table lists real gaps (no hint, no restart, Skip at 30) and a fix line |
| 3.4 | 2 | Device table covers phone, desktop, tablet, iframe; the real-phone test and the 80-unit tiles are flagged |
| 4.1 | 2 | Brief, colours and the Soft toy direction quoted from `src/theme.ts` and `src/play.ts`, checked on screen by the 29 Nov critique (8 of 12) |
| 4.2 | 2 | Four actions with visual and audio feedback, sources, the missing licence file, "never heard" noted |
| 4.3 | 1 | Two moments named and covers listed, but no clip or GIF exists and covers were not judged |
| 5.1 | 2 | Renderer, no physics, turn-based reasoning, the solver's four jobs and determinism |
| 5.2 | 2 | Load, frame time, bundle and generation bound given with measured values and scripts; the 100 ms is flagged as a bound |
| 5.3 | 2 | Table of in, cut and next with a reason on each line |
| 5.4 | 2 | Pause, ads, save keys, blocked storage and age rating answered; the gameplayStart gap is stated |
| 6.1 | 2 | The glossary defines board, wet, open move, stuck, stars, campaign and endless; banned-word scan clean |
| 6.2 | 2 | Eight situations with real behaviour, including no restart in play and doomed positions |
| 6.3 | 1 | Pass lines come from the framework and the level tests, but nothing can be measured because `?playtest=1` is missing |
| 6.4 | 2 | As-built status and date given, fourteen risks, each with a test |

**Total:** 45 of 54 (83%). **Result:** pass. **Gaps to close:** 0.2, 0.3 (audience and hook check); 1.2 (cold playtest); 1.3 (a stronger star stake, which is a game change); 1.5 (a per-level solver-search-size measure); 2.1, 2.2 (measure time per level); 4.3 (record a clip, check covers); 6.3 (wire `attachPlaytest`). Game changes: Retry that keeps the undo count, saved endless progress, a level select that shows stars, a hint and an in-play restart, tiles of at least 88 units, centring for `viewWidth`, a `gameplayStart` after undo, ad breaks on portal builds, a licence file for the sounds, and the playtest hook.
