# Beam Blend design doc

- **Folder:** `games/light-puzzle` (in-game name Beam Blend, game id `beam-blend`)
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-12-01, a Playgama-only leaderboard of total stars (#309; not built when this line was written, see 2.2, 3.2 and 5.4; the rest of this line is unchanged). Before that, 2026-11-29, render depth (cast shadow, lit edge and hit glow on pieces, walls and sources), white beam as a clean core, neutral one-line footer hidden under 420 px height (CrazyGames wording only when `VITE_PORTAL` is crazygames), Undo and Restart captions spaced. Before that, 2026-11-29, Beam Blend polish: stars count hints and moves made (Undo no longer lowers the counter), a mixing level is level 4, HUD text 32 px, keyboard play and reduced motion. Before that, 2026-11-29, meta layer added for #251 (the streak with grace days, world badges, achievements and the daily share text go through the shared `Meta`, `src/meta.ts`; the game's own streak code is removed). The rest of the doc was last checked on 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/light-puzzle.md](../games/light-puzzle.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it. No real player has played this game yet, so nothing below is playtest evidence.

## 0. Concept

- **Hook (one sentence, verb-led):** Turn mirrors and drag loose tiles so red, green and blue beams mix into exactly the colour each lantern wants, in the fewest moves.
- **Audience and session:** Puzzle players on phone or desktop, landscape (`orientation: "landscape"`, GamePix build `"any"`, `src/main.ts`), in a portal iframe or on itch.io. The status log estimates 20 s to 2 min a level; session length is not known yet. The test is a cold playtest of 5 people with `?playtest=1` (wired for itch and local builds only).
- **Nearest live games and the difference:** From [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) (search snippets only): Laser Reflections (turn mirrors so a laser reaches lights; bombs restart the level), Beam (guide one beam to exit points) and Laser Maze - Puzzle on Poki (place mirrors and blocks). Beam Blend mixes red, green and blue beams (a lantern lights only for its exact colour), with splitters, colour filters, loose tiles, par and stars, 40 levels and a daily puzzle. The hook check's verdict: mirror puzzles exist, so colour mixing is the real difference. Its caveat applies here: level 1 is a plain red beam; since the polish pass the first mixing level is level 4, "Mix" (red and blue make purple, par 2, no loose tile), reached about a minute in. Before it, the first mixing level was level 14.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Look | Reads sources (arrow boxes with a colour symbol), mirrors, lanterns and walls. | Beams already drawn from the starting board; unlit lanterns dim. | Player-paced, not measured | None |
| 2. Move | Taps a mirror or splitter to turn it (one move), or drags a loose tile to an empty cell (one move). | The beam is recomputed on the same frame (`trace` in `doMove`); the piece eases to its new angle at about 22 per second of remaining angle (`src/render.ts`); move sample at volume 0.5. | Under a second | Beams change instantly |
| 3. Light | A lantern receives exactly its colour. | 14 sparks in that colour, lantern sample at 0.6. | Immediate | A lantern is lit |
| 4. Solve | The last lantern lights. | 0.7 s pause (`WON_PAUSE_S`), flash fading over 0.5 s, board pops 4%, shake 0.7, 28 sparks per lantern, win sample at 0.7. | 0.7 s then the panel | 1 to 3 stars, "Lit!" |
| 5. Next | Taps Next or Levels. | Panel with moves, stars, goal bar. | Under 1 s | Next level opens |

A level takes 1 move (level 1) up to 10 (par of the hardest). Source: `src/levels.ts`, `src/play.ts`.

### 1.2 Why one loop is fun on its own

Each level is a small puzzle with an immediate visual answer: every tap redraws the beams, so trial is cheap (undo is free but does not refund the move). The reward (a lit lantern, a burst, a chime) comes with no meta around it. The proof that levels are solvable and have the stated par is automatic (a breadth-first solver, `src/sim/solver.ts`, run by `src/levels.test.ts`). Whether the puzzles are fun rather than fiddly is not known yet, especially the generated levels 21 to 40 (status log: "playing the new levels by hand: not checked"). A 2-minute self-play of levels 14 to 24 and 5 cold playtests would settle it.

### 1.3 Choices and risk versus reward

- **What to turn or move, and in what order.** The only decisions are which piece to turn and where to put the loose tiles. There is no time pressure and no way to fail, so the trade-off is effort against stars: 3 stars need par moves or fewer.
- **Stars versus ease.** Stars now cost something to experiment. The move counter is the number of moves made on this attempt (`moveCount` in `src/play.ts`); Undo steps the board back but does not lower it, so trial and undo cannot reach par. Restart starts a fresh attempt at 0 (a clean second try is legitimate play). A solve that used a hint earns at most 2 stars (`HINTED_MAX_STARS`, `starsFor(moves, par, assisted)` in `src/stars.ts`); hint use is remembered per level for the attempt and Restart does not clear it. The save records it as `assisted[levelId]` next to `best`: a hint-free solve that matches or beats the best clears it, and saves from before this rule have no `assisted` entries, so every old best counts as clean and keeps its stars. Whether the penalty feels fair (an undone misclick costs a move) is not known yet; the playtest log of moves, hints and attempts would show it.
- **Best strategy.** Trace the beam from each source, decide each lantern's colour needs first, then place loose tiles last. It is not the only one: undo-driven search also works. Whether players prefer thinking or trying is not known yet; hint use and attempts are logged per level (`hints`, `attempts` in the save) and would show it.
- **Hints.** The Hint button highlights the first move of the solver's best path from the current board for 6 s (`TUNING.hintSeconds`). With ads it needs a rewarded video; on itch (`portal.hasAds` false) it is free and unlimited, but a level solved with a hint cannot score 3 stars. The result says "With a hint: 2 stars at most" when a hinted solve was at par.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Grid size | at most 10 wide by 7 high; cell at most 104 px, fitted to the board area | `src/sim/board.ts` (`TUNING`), `src/render.ts` |
| Turn | tap a piece and release on the same cell | `src/play.ts` (`updatePlaying`) |
| Drag | press on a loose piece, move more than 18 px, release on an empty floor cell | `TUNING.dragThreshold` |
| Illegal drop | cell is a wall, source, lantern, filter or occupied: nothing happens, piece stays | `src/sim/board.ts` (`isFreeCell`) |
| Piece turn animation | eases toward target; about 22 per second of remaining angle, minimum speed 4 rad/s | `src/render.ts` |
| Beam update | same frame as the move | `src/play.ts` (`doMove`) |
| Hint highlight | 6 s | `TUNING.hintSeconds` |
| Win pause | 0.7 s; flash 0.5 s | `WON_PAUSE_S`, `WIN_FX_S` |
| Undo, restart | Z or button; R or button; Undo is off with nothing to undo, Restart with 0 moves made | `src/play.ts` |
| Keyboard | Arrows or WASD move a cursor over the board; Enter or Space turns the piece under it (and presses Play, Next, Resume); E picks up a loose piece and E, Enter or Space drops it on an empty cell; H hint | `updateKeyboard` in `src/play.ts` |
| Timer, hit-stop, input buffer, coyote time | none: turn-based, no timer | not applicable |
| Input to response | Tap is read in the frame it happens; milliseconds not measured: not known yet | `src/play.ts` |

Rules of light: red 1, green 2, blue 4 as a bitmask (`src/sim/types.ts`); mixes are yellow (red and green), purple (red and blue), cyan (green and blue), white (all three). A lantern lights only when it receives exactly its colour. Beams pass through each other. A mirror turns a beam; a splitter sends light two ways. A colour filter lets through only primaries in its own colour. Bolted pieces cannot turn and loose pieces can be dragged.

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| World 1 (levels 1 to 10) | Mirrors, a first colour mix at level 4, bolted mirrors, loose tiles; the first five levels need at most 3 moves and have no loose tiles | `src/levels.ts`, `src/levels.test.ts` |
| World 2 (11 to 20) | Splitters (level 11), purple with a loose mirror (14), yellow (16), white (17) | `src/levels.ts` tips |
| World 3 (21 to 30) | Colour filters (first filter tip at level 27 "Hall of Mirrors") and longer solutions | `src/levels.ts` |
| World 4 (31 to 40) | Par up to 9, at most 3 loose tiles | `src/levels.test.ts` |
| Whole game | Par runs 2, 2, 2, 3, 5, 6, 7, 8 in windows of 5; biggest step x1.5; levels 21 to 40 never get easier by par | [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md), `src/levels.test.ts` |
| Daily puzzle | One of 50 solver-proved levels (par 6 to 8) by local date | `src/daily.ts`, `src/daily-pool.ts` |

These are solver minimum-move counts, not measures of how hard a person finds a level. What stops one strategy working forever: new pieces arrive one at a time, and late levels have more beams and tiles.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Level 1 (par 1) opens straight after the Play tap on a fresh save; the goal picture and tip show. Level 4 (Mix, "Red and blue make purple") is the first colour mix; at 10 to 20 s a level it comes inside the first minute (not timed with a real player) | nothing |
| Minute 5 | Not known yet. Levels open one at a time (each clear opens the next) up to the world gate. | clears |
| Minute 15 | Not known yet. World 2 opens at 10 total stars (levels 11 to 20, including colour mixing), world 3 at 25, world 4 at 45 (`WORLD_GATES` in `src/stars.ts`). The Daily button is on the select screen at any time. | stars |

The meta layer (`src/meta.ts`, on the shared `Meta` in `packages/core/src/meta.ts`) adds no gate and changes nothing in the first minute: a first-time player still goes from Play straight into level 1. Returning players see, on the select screen, the streak under the Daily button; on a result, one line for the first badge or achievement earned; on a daily result, a Share button. Four world badges (one per world, earned when every level of the world has been solved) and seven achievements appear as result lines (10, 45 and 120 stars; 20 levels lit; 10 at the fewest moves; 7 and 30 dailies).

A player needs at least one star on every level of a world to open the next, but not the one after: world 3 needs 25 stars and worlds 1 and 2 give only 20 at one star each, so at least 5 levels must be replayed for 2 or 3 stars. World 4 needs 45 of the 90 available in worlds 1 to 3.

### 2.2 Playtime and replay

- Content: 40 levels (120 stars), plus a daily puzzle from a 50-level pool, so no repeat for 50 days, then the cycle restarts.
- First-session length, levels per session, hours to finish: not known yet (no playtest).
- Replay drivers: stars (par and half par), world gates that force replays, the daily puzzle and its streak (now with grace days: one is earned at every 7th streak day, at most 2 held, one spent per missed day), four world badges, seven achievements, a spoiler-free share text for the daily. Counters cannot be farmed: "levels lit" counts a level once, "at the fewest moves" counts a level once (the first time it reaches par), a daily counts once per date. Playing any level counts as playing today for the streak; only dailies fill the daily best. No procedural levels in the game (the generator `src/sim/gen.ts` runs offline). Integration, not duplication: the level pool, `dailyDone` (fewest moves per date) and the stars stay in `src/daily.ts` and `src/progress.ts`; the old `dailyStreak` and `dailyLast` fields are removed from `Progress` and the streak is only in `Meta` (no live build existed to migrate).
- **Playgama leaderboard (#309, Playgama build only):** one all-time leaderboard, id `total_stars`, that ranks players by their total stars (0 to 120, the number on the select screen). Why stars and not moves: stars are the one figure every player builds up, a move count is per level and has no total. The leaderboard is a Playgama "Bridge SaaS" leaderboard (Playgama has no native one) in the default **Best** score mode, so the game always sends the player's current total and a repeat or late send cannot double count (the **Sum** mode would). The total is sent when a non-daily solve adds stars, and once when the game starts if the player already has stars. Every other build (itch, GamePix, CrazyGames and the rest) has no leaderboard code path and no button. It adds no gate and nothing to the first minute; it is a reason to replay for 3 stars once a player has seen their rank. Not known yet whether it changes replay or session length: the test is the Playgama dashboard's leaderboard participants and the 30-day targets (5 minutes average play time) against the first sandbox numbers.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Move click | Every move | Many per level |
| Lantern sparks and chime | A lantern becomes lit | One to several per level |
| Win burst and 1 to 3 stars | A solve | Each level, 20 s to 2 min per the status log |
| "+N stars" line | A replay earns more stars | Per replay |
| World opens | Total stars reach 10, 25, 45 | Three times in total |
| Daily streak | A new date solved | At most once a day; "(grace day used)" or "(was N)" when a gap was covered or the streak was lost |
| World badge, achievement line | Every level of a world solved; a counter reaches its target | One line shown per result; 4 badges and 7 achievements in total |
| Leaderboard rank (Playgama only) | The player opens the Leaderboard button on the select screen; stars are sent when a solve adds any | On demand; the rank is not pushed at the player, no toast or sound |

The end-of-level goal bar shows stars toward the next world's gate. Short-term hits are frequent; the long-term goal is the gates and 120 stars.

### 2.4 Monetisation

No purchases. Ads: `playBreak` on the Play button; `commercialBreak` after every Next or Levels tap on the level-complete panel and on Levels from the pause panel (`afterComplete`, `toMenuWithBreak` in `src/play.ts`), with no cadence of its own, so it relies on the portal SDK's throttle. Because a level takes 20 s to 2 min, a portal that does not throttle would show an ad every level. Rewarded: the Hint button shows a video icon and asks for a rewarded ad only when `portal.hasAds`; it is optional and a failed ad gives no hint and returns to play. No ad appears in the first minute (Play on a portal with a pre-roll excepted). Hints never change stars, so nothing favours watching ads.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 1.8 s on the throttled profile (4x CPU, 4 Mbit/s, 70 ms; `docs/display-test-perf.md`, 2026-11-25). The Play button reads "Loading…" and is disabled until the portal SDK is ready. First input is the Play tap; on a fresh save it opens level 1 directly.
- First reward: level 1 ("First Light") is a red source, one mirror and one lantern, par 1: one tap on the mirror lights the lantern. Seconds from page load: not measured; the minimum is load plus two taps.
- What teaches the game: level 1 shows a picture card ("Light the lantern": beam in, lantern lit) and the tip "Tap the mirror to turn it". Each new piece has a one-line tip on the first level that uses it (for example "Red and blue make purple" on level 4, "Drag a loose tile onto an empty square"). Undo and Restart carry text captions until three levels are solved. Tips and cards can be dismissed and are remembered in the save (`seenHints`). No wall of text.

### 3.2 Screens and hierarchy

Screens: title (Play), level select (40 level buttons, stars, Daily), play, paused, level-complete panel, "Tap to start" gate (only after an ad). Positions are design px on a 1280 by 720 view (`resize()` in `src/play.ts`).

```
Play screen
+------------------------------------------------------------------------------+
| 7/40 ·Ricochet                  [ Hint 206x88 ] [undo][restart][mute][pause] |
| Moves 3                                                                       |
|          +----+----+----+----+----+                                          |
|          | R> |    |  / |    |    |   cells up to 104 px, board centred      |
|          +----+----+----+----+----+   in the area below the 136 px bar       |
|          |    |    |    |    |    |   (levels up to 10 x 7)                  |
|          +----+----+----+----+----+                                          |
|          |    |    | Lr |    |    |                                          |
|          +----+----+----+----+----+                                          |
|                  Tip line, 34 px (first level of each new idea)               |
+------------------------------------------------------------------------------+
```

```
Level-complete panel (800 x 680 at y 20)
+---------------------------------------------------------+
|                        LIT!   (88 px, y 100)             |
|                       ★   ★   ☆   (y 205)               |
|                  Solved in 4 moves                       |
|                  Can you do it in 3?                     |
|                  +1 star                                  |
|         World 2 opens at 10 stars   ★ 8 / 10  (goal bar) |
|          [ Levels ]            [  Next  ]   (y 590)      |
+---------------------------------------------------------+
```

The select screen has the title at y 14, a back button at the left, total stars at y 66, the next gate at y 104, the Daily button on the right (200 by 88) and 40 level buttons in 10 columns by 4 rows (100 by 92, gaps 16 and 22, first row at y 172 so the gate and Daily streak lines at y 104 do not touch it), each with its stars; the ring on the next level is redrawn after every resize.

On a Playgama build where the leaderboard is available (`Portal.leaderboardSupported()` is true after init), the select screen also has a **Leaderboard** button (secondary, 300 by 88) centred at x 640 and y 668, in the free band under the last level row (which ends at y 606; the button spans y 624 to 712 on the 720 stage). Where it is not available (every other build, or Bridge missing) the button is not created in the layout at all. It opens the leaderboard panel:

```
Leaderboard panel (over the dimmed select screen, 800 wide, y 20 to 700)
+---------------------------------------------------------+
|                  Total stars   (display, 44 px, y 60)     |
|   1.  Name of player one                          118    |
|   2.  Name of player two                          104    |
|   ...  up to 10 rows, 32 px text, 44 px apart (y 118 on) |
|   You: 37 stars                  (32 px, y 586)           |
|                      [  Close  ]  (260 x 88, y 650)       |
+---------------------------------------------------------+
```

The list is the first 10 entries from `getEntries` (all-time). While it loads the panel says "Loading…" in the list area; an empty list says "No scores yet. Solve a level!"; a failed or missing answer says "Leaderboard unavailable right now" and the panel still closes. Names are what Playgama returns, cut to 16 characters; the game stores and logs none of them. "You: N stars" comes from the local save, so it shows even when the list does not. Row text is 32 px (above the 31 px minimum) and Close is 88 px high. Close, Enter or Space closes it; mute works as on every screen; Esc is not used on this portal.

The title screen shows the game as a picture (`drawTitleArt` in `src/play.ts`): a red source and a blue source send beams into a mirror, which passes a magenta mixed beam to a lit lantern, with the one-line tagline above it and Play below. On a very small view (stage scale under 0.3, the 315 by 250 thumbnail) the tagline is shortened to "Mix the light. Light every lantern." at 56 px. Behind every screen is a backdrop layer (`src/backdrop.ts`): a soft radial glow centred on the board, the neon mood's vignette from the shared depth helpers, 18 drifting motes (still under reduced motion), and a shadow and under-glow under the board plate. Hint is a secondary button (206 by 88); the result panel of a daily has no goal bar, since a daily gives no world progress.

What the player must read, in priority order:

1. The board: beams, mirrors, lanterns and which lanterns are lit (world, no text).
2. The level tip or goal card when one is showing.
3. The move count (`Moves N`, 32 px, top left).
4. Hint, undo and restart buttons.
5. Level number and name.

Minimum sizes: caption 31 design px, buttons 88 px (`theme.ts`). The move counter is 32 px (`HUD_TEXT` in `src/play.ts`), above the minimum. The layout check in `docs/display-test-findings.md` (2026-11-26) reports tap size, safe area, text size and off-screen as ok on the title and first gameplay screen; the select and level-complete screens are not covered.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Beams differ by pattern: red solid, green dashed, blue dotted (side by side when they share a path). Sources, filters and lanterns show a symbol: red triangle, green square, blue circle, and lit lanterns are filled (`src/render.ts`, `drawSymbols`). | No simulator check. Mixed colours (yellow, purple, cyan) are shown as the stacked patterns of their parts; white is one white core with the three thin patterns inside it, darkened to show on white (2026-11-29, still no simulator check). |
| Text size | Smallest canvas text 31 design px; the move counter is 32. | No text-scale setting. |
| Controls | Mouse or touch for pieces; or keyboard only: arrows or WASD move a cursor, Enter or Space turns, E picks up and drops a loose tile, H hint, Z undo, R restart, Esc or P pause, M mute. Enter or Space also presses Play, Next and Resume. | The level select screen is pointer only (a keyboard player reaches the next level through Next, and Esc then Levels). No remapping. Not tried with a screen reader or by a real keyboard-only player. |
| Audio cues | Move, lantern and win sounds each have a visual twin (piece turn, sparks, burst and stars). Mute button and M key; portal mute respected. | No captions. |
| Motion | The game reads `prefers-reduced-motion: reduce`: the win shake, the 4% board pop, the blinking prompt and tip, and the cursor pulse are switched off. | The piece-turn easing is skipped under reduced motion (`reducedMotion` in `src/render.ts`); the beam pattern animation still plays; the win flash (0.5 s) and sparks remain; no in-game setting. |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Touch phone or tablet | Tap to turn, drag loose tiles (18 px threshold), buttons 88 px | Landscape; upright shows the rotate notice and pauses a level. GamePix build allows any orientation. Safe-area insets handled by `Game`. |
| Mouse | Same as touch | `fit: "expand"`: wider windows get more margin; the board is fitted to the area. |
| Keyboard | Full play: arrows or WASD, Enter or Space, E, H, Z, R, Esc, P, M | See 3.3. Level select is pointer only. |
| Portal iframe sizes | CrazyGames 800x450, 907x510, 1280x720, 1920x1080 in `e2e/iframe.spec.ts` | Cell size at 800x450 (stage scale about 0.575) is not recorded here; the 88 px tap rule is checked on the first gameplay screen only. |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting neon, mood calm, mode dark, energy low, art direction **Dark neon** (#267), hue shift -40 and action shift 60.

Palette from `src/theme.ts`: background #0a0621 (violet black), surface #1b1536, text #f0f1fc, primary #9dc7fe, accent #ffc29a. Beam colours are fixed pure primaries: red #ff5a5a, green #4dff8a, blue #5a8dff, yellow #ffe14d (`COLOR_HEX` in `src/render.ts`). Fonts Chakra Petch (display, upper case) and Nunito. Shapes: radius 6, 3 unit outlines. The board is a near-black plate with a thin lit edge, a faint line grid and scanlines instead of a checkered floor; mirrors, splitters and lanterns are neon outlines (loose tiles squares, rotating tiles circles, fixed tiles square with bolts), and a lit lantern is a solid disc with a halo.

How it serves the mechanic: a near-black board makes the glowing beams the brightest things on screen, which is the only information that matters; the primaries are kept pure so that a mix visibly equals its parts; the calm mood and no timer suit a thinking game, and low energy means nothing moves unless the player moves it. Text stays at 31 units or more and buttons at 88; layout, rules and levels are unchanged.

Visual critique (`node scripts/design/critique-shots.mjs light-puzzle`, 29 Nov 2026, rubric in `docs/visual-quality-rubric.md`): hierarchy 2, depth 2, cohesion 3, thumbnail 1, total 8 of 12. Scored by the agent that drew the art, because no second agent was available. Screenshots and `critique.md` are kept in `test-results/critique/light-puzzle/` (not committed). Phone-size check at 852 x 393 and 315 x 250 done; text 31 units or more and 88 unit buttons come from the unchanged type scale and `Button`.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Turn or drag a piece | Piece eases to angle; dragged piece drawn 10% larger | `move.ogg` at 0.5 (Kenney, CC0) |
| Lantern lights | 14 sparks in the lantern's colour | `lantern.ogg` at 0.6 |
| Solve | 28 sparks per lantern, beams flash white 0.5 s, board pop, shake 0.7 | `win.ogg` at 0.7 |
| Hint | Pulsing outline on the piece and an arrow to the target cell for 6 s | none |
| Undo or restart | Pieces snap back | none |
| Music | none visible | `beamBlend` preset, on from the first move until the level ends or the game pauses |

Audio sources and licences: three Kenney Interface Sound files in `public/sfx` (4.3 KB, 6.3 KB, 14.2 KB), CC0, with a synthesised fallback if a file fails to load. Music is the generated `beamBlend` preset in `packages/core/src/music-presets.ts` (code-synthesised, which Playgama rejects, see Merge Dock's credits). Loudness not measured and the mix was never heard by a person: not known yet. Silent on purpose: undo, restart and hint.

### 4.3 Shareable moments

- A multi-lantern solve: beams flash white and every lantern bursts at once.
- A white beam made from three primaries meeting.
- The daily share text, built by `dailyShare` in `src/meta.ts` through `Meta.share`, for example `Beam Blend daily 2026-12-03`, `Score: 7 moves (par 7)`, `Streak: 4 days` (only above 1) and `★★★`. It shows moves against par and stars, never the solution. The Share button sits between Levels and Next on a daily result; on a phone it opens the Web Share sheet, elsewhere it copies and reads "Copied!" for 1.8 s, and if both fail it reads "Not copied".
- Covers: `release/itch-covers/beam-blend-cover-630x500.png` and a GIF cover set exist; what they show was not reviewed for this doc. The status log's thumbnail concept is three coloured beams crossing a prism into one white lantern; the hook check says colour mixing should lead the cover. Not verified; the 150 px thumbnail test would settle it.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS drawing, no physics, no fixed step: the game is turn-based and `update(dt)` only advances timers and animations (`docs/performance.md` section 2 lists it as frame-rate independent by construction). Beam tracing (`src/sim/board.ts`), the solver (`src/sim/solver.ts`, 400,000-state cap) and the level parser (`src/sim/parse.ts`) are pure and deterministic. That matters here because par is proved by the solver, the in-game hint runs the same search, and the daily pool is re-proved by `src/daily.test.ts`. Levels are text maps; the generator in `src/sim/gen.ts` is offline only. Core parts used: `Game`, `Scene`, `Button`, `EndPanel`, `MusicBed`, `MuteButton`, `Particles`, `Shake`, themed panels; `rampReport` in tests.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 1.8 s throttled (4x CPU, 4 Mbit/s, 70 ms), 2026-11-25 | `node e2e/perf-report.mjs`, [display-test-perf.md](../display-test-perf.md) |
| Frame rate | 60 fps | Idle first screen: median 16.7 ms, p95 16.7 ms. During play: not measured | same |
| Bundle size | 918 KB gzip | 247.6 KB gzip (itch build, 5 files); 259 KB transferred in the load test | `npm run perf:bundle`, [performance.md](../performance.md) |
| Hint solve time | no target set | not measured; late levels are capped at 60,000 solver states by test, and the hint runs on the main thread | not known yet; time `solve()` on levels 21 to 40 |
| Worst-case entities | 70 cells, at most 3 loose tiles in levels 21 to 40, particles 240 | not profiled | not known yet |
| Memory | no target set | not measured | not known yet |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Mirrors, splitters, loose and bolted pieces, colour mixing, filters | In | the mechanic |
| 40 levels, stars, 4 worlds, daily puzzle, undo, restart, hint | In | content and retention |
| Streak with grace days, world badges, achievements and daily share on the shared `Meta` (`src/meta.ts`, 11 tests) | In (#251) | A reason to come back and a way to compare the daily |
| Daily reward currency | Not built | Nothing to spend it on |
| Music, sounds, ghost-free picture tutorial on level 1 | In | |
| Portals, timed shutters, moving blockers, hex grid | Cut | in the original plan, not built; "prisms" became splitters |
| Move a mixing level into the first minute | In | level 4 "Mix" (replaced the old "Gallery"); not timed with a real player |
| Hand-play levels 21 to 40 and the daily pool | Next | generated, never hand-played |
| Keyboard play, reduced motion, 32 px move counter | In (level select by keyboard: Next) | accessibility gaps in 3.3 |
| Count hints and undo against stars | In | hinted solves cap at 2 stars, Undo does not refund a move |
| Playgama leaderboard of total stars (id `total_stars`, Best mode, 10 rows, Playgama build only) | In (#309) | The platform has no native leaderboard; Bridge SaaS gives one with no server of ours. Per-level or daily boards, weekly and monthly tabs and a rank line on the result panel are Next, after the first sandbox numbers |

Items marked Next are not yet on the project board.

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Hidden tab pauses a level; Esc, P and the button pause; upright touch pauses. An ad sets `game.paused` and mutes audio; after an ad a "Tap to start" gate waits for a tap. |
| Ad calls | `playBreak` on Play, `commercialBreak` after the complete panel and from pause to Levels, `rewardedBreak` for hints when `portal.hasAds`, `gameplayStart` on the first input, `gameplayStop` on solve, pause and menus. |
| Saved data (keys, contents) | `progress-v1`: `unlocked`, best moves by level id, `assisted` (level ids whose best used a hint; absent in older saves), attempts, hints, seconds per level, dismissed tips, daily results (newest 30 dates). `meta` (a second key, the shared versioned `Meta` record): streak, grace days, daily best, world badges, counters, achievements, a 30-entry history. Saves use the portal save module when there is one (`useSaveBackend` then `markReady` re-reads). |
| Storage blocked | `SafeStorage` keeps memory only; progress is lost on reload; no warning. |
| Leaderboard (Playgama build) | `playgama-bridge-config.json`, emitted by `playgamaPlugin({ leaderboard })` in `vite.shared.ts`, carries `saas.publicToken` (the game's Playgama id, public by design), `saas.leaderboards.platforms` `["playgama", "qa_tool"]` and `leaderboards: [{ "id": "total_stars" }]`. `PlaygamaDriver` reads `bridge.leaderboards.type`: only `in_game` counts as available, and it calls `setScore` and `getEntries` with every failure swallowed (`Portal` methods `leaderboardSupported`, `submitScore`, `leaderboardEntries`). The leaderboard itself is created in the Playgama developer dashboard (Bridge SaaS, Leaderboards) with the same id, score mode Best, sort high to low. Nothing is saved locally for it. |
| Age rating | Not known yet; no portal form filled. No violence, text input or personal data. |

## 6. Document quality

### 6.1 Glossary and exact names

- **Source:** where a beam starts (colour and direction). **Lantern:** a target that lights only for its exact colour. **Filter:** tinted glass that passes only its own colour.
- **Mirror:** turns a beam; **splitter:** sends light two ways. **Bolted (fixed):** cannot turn or move; **rotate:** turns in place; **loose:** turns and can be dragged.
- **Move:** one turn or one drag; the counter is moves made on this attempt and Undo does not lower it. **Par:** the solver's proved minimum number of moves.
- **Stars:** 3 for at most par; 2 for at most par plus half of par (rounded up, at least 1 extra); 1 for any solve; a solve that used a hint is capped at 2.
- **World:** a block of 10 levels; **gate:** total stars needed to open it (0, 10, 25, 45). **Daily:** the date-chosen puzzle from `DAILY_POOL`. **Design px:** units of the 1280 by 720 stage.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | There is no failing. A level ends only when solved. |
| Restart mid-run | Restart or R returns the board to its start and resets moves to 0; it does nothing with 0 moves. The attempt count is incremented when a level opens, not on restart. A hint used earlier still caps the solve at 2 stars. |
| Tab hidden or ad playing | Hidden: level pauses and the level timer stops; tap to resume. Ad: game frozen; a "Tap to start" gate follows. |
| Ad fails to load | A failed commercial break continues to the next screen. A failed rewarded hint returns to play with no hint. |
| Storage blocked or save corrupt | Blocked: memory only. Corrupt: an invalid or wrong-type top-level save gives a fresh one; nested maps such as `best` are only defaulted when missing and are not type-checked field by field (Ringhop's loader is stricter). A locked level button is disabled unless it is at most `unlocked` and its world is open. |
| Resize or rotate | Board refits to the area; upright touch pauses with a notice. |
| Double tap or key mash | Two quick taps on a mirror turn it twice, which returns it to its start but counts 2 moves. Buttons on panels set mode "busy" so a second tap is ignored. A press on mute or pause is not also a piece tap. |
| Soft-lock possible? | No. Every move is reversible (a turn by turning again, a drag by dragging back or Undo), nothing is destroyed, Restart is always available, and every level and every daily pool entry is proved solvable by test. |
| Leaderboard fails | Bridge missing (a local run, a blocked script) or `leaderboards.type` not `in_game`: no button, no calls. Offline, a timeout or an SDK error on send: ignored, the next star gain sends the total again. On open: "Loading…", then the list; an empty list says "No scores yet. Solve a level!"; an error or a timeout (6 s) says "Leaderboard unavailable right now". Close always works; nothing waits on the leaderboard and no screen is blocked. A late answer after Close is dropped. |
| Clock changed | The daily puzzle and streak follow the device date, so a changed clock gives another day's puzzle. `Meta` ignores a clock earlier than the last played day (no streak change); a jump forward past the grace days resets the streak and the result says "(was N)". |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Start playing without help | 4 of 5 cold testers | `?playtest=1` log (itch and local builds) |
| Second level or retry | 3 of 5 | same |
| Median total session | 8 minutes or more | same |
| Input to first solve | under 10 s on level 1 | same |
| Hints per level and attempts per level | no wall: no level where most testers quit or use more than 2 hints | saved `hints`, `attempts`, `seconds` and the playtest log |
| Level 14 (first mixing) reached | not set yet | playtest log; no data |
| Leaderboard use (Playgama) | not set yet | Playgama dashboard, Bridge SaaS, Leaderboards: number of players with a score, against the Sandbox's plays; no event of ours |

### 6.4 Status, risks and open questions

This is an as-built doc written on 2026-11-27 from commit e9c712f.

| Risk or question | Test that would answer it |
|---|---|
| Stars now count moves made (Undo does not refund) and cap hinted solves at 2; whether a misclick plus undo feels too harsh is not known | Playtest: compare moves, undos and hints per level; ask testers if stars felt fair |
| The colour-mixing hook now appears at level 4, but a level of 10 to 20 s is an estimate | Time the first-time player from Play to the "Mix" level; count testers who reach it |
| Levels 21 to 40 and the daily pool are generated and never hand-played; par 6 to 9 with a loose tile may be fiddly | Hand-play 10 of them; log attempts and seconds |
| The Daily button is open to a brand-new player and every daily is par 6 to 8 | Watch a first-day tester open Daily |
| World gates force replays (world 3 needs 5 levels replayed) and may read as grind | Playtest quit points at the gates |
| Hint runs the solver on the main thread; time on late levels unknown | Time `solve()` on levels 21 to 40 on the throttled profile |
| Keyboard play has only been checked by code and a typecheck, not by a keyboard-only tester; level select is pointer only | Hand-play levels 1 to 6 with the keyboard; add a cursor to the select grid |
| Every Next requests an ad break with no game-side cadence | Check each portal's limits; add `RunBreaks` if needed |
| Nested save fields are not type-checked | Unit test a save with `best` as a string |
| The real Playgama SDK has not run the leaderboard: the code is tested against a fake Bridge built from the documentation (`bridge.leaderboards.type`, `setScore`, `getEntries` returning `name`, `score`, `rank`) | After upload, open the sandbox build, solve a level, open the Leaderboard button and read the dashboard; fix any field name that differs |
| A leaderboard of 120 possible stars may be topped by the first dedicated player within days, which flattens it | Read the top scores after a week; then add weekly and monthly tabs (the SaaS service keeps them from the same scores) |
| Player names from Playgama are shown in the game; if the platform returns real names this is personal data on screen | The game stores and logs none; check what a sandbox entry shows before the full release |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook is verb-led and names the twist (mix red, green and blue into the lantern's exact colour). |
| 0.2 | 1 | Device mix and venue stated; session length is "not known yet". |
| 0.3 | 2 | Three named competitors with the difference, a hook-check link and its caveat about level 14. |
| 1.1 | 2 | Five-step table with 0.7 s win pause, 0.5 s flash, 6 s hint; beam updates on the same frame. |
| 1.2 | 1 | Argues cheap trial and instant answer; fun of generated levels is admitted unknown. |
| 1.3 | 1 | Names choices and the star trade-off but admits the risk side is weak and the best strategy unproven. |
| 1.4 | 2 | Constants table with files (18 px drag, 6 s hint, 104 px cells, 22 per second easing). |
| 1.5 | 2 | Stage table plus measured par windows and test links. |
| 2.1 | 1 | Minute 1 concrete and gates exact; minutes 5 and 15 "not known yet". |
| 2.2 | 1 | Content size, replay drivers, grace and anti-farming rules; no session figures (re-scored for #251: still 1). |
| 2.3 | 2 | Reward table with triggers and intervals, short versus long term. |
| 2.4 | 2 | Exact ad calls, the no-cadence weakness and the free-hint note. |
| 3.1 | 1 | Load 1.8 s measured; first-solve time not measured. |
| 3.2 | 2 | Three wireframes with coordinates (the leaderboard panel added for #309), select screen layout, priority list, 32 px move counter. |
| 3.3 | 2 | Table states patterns, symbols, keyboard play and reduced motion done, and what is not (select screen by keyboard, piece easing, no screen-reader test). |
| 3.4 | 2 | Device table with orientation, keys, iframe sizes and unchecked cell size at 800x450. |
| 4.1 | 2 | Brief, palette, beam colours, fonts, Dark neon shapes, a passing visual critique and the reason they serve the mechanic |
| 4.2 | 1 | Per-action table and licences, but loudness unknown and the mix never heard. |
| 4.3 | 1 | Moments and the exact daily share text named; cover contents and thumbnail test not done (re-scored for #251: still 1). |
| 5.1 | 2 | Why no physics or fixed step, deterministic solver and what it proves. |
| 5.2 | 1 | Load, idle frame and bundle measured; hint solve time, memory and in-play frame time missing. |
| 5.3 | 2 | In, cut and next with reasons; proposals flagged. |
| 5.4 | 2 | Pause, ad calls, save contents, blocked storage, the Playgama leaderboard config and age rating stated (re-scored for #309: still 2). |
| 6.1 | 2 | Glossary defines move, par, stars, world and gate with the exact formulas. |
| 6.2 | 2 | Eight situations with real behaviour, including double-tap counting and soft-lock reasoning. |
| 6.3 | 1 | Pass lines given but nothing has been measured with players. |
| 6.4 | 2 | As-built status and the risks each with a test, three added for #309 (re-scored: still 2). |

**Total:** 44 of 54 (81%). **Result:** pass. **Gaps to close:** Doc: 0.2, 1.2, 1.3, 2.1, 2.2, 3.1, 4.2, 4.3, 5.2, 6.3 need real players, a by-ear audio pass, a thumbnail test or timing of the hint solver. Game: the four known gaps (stars counting hints and undo, a mixing level in the first minute, the 30 px move counter, keyboard-only play with reduced motion) are closed in code; what is left is a keyboard-controlled level select and checking all of it with real players.
