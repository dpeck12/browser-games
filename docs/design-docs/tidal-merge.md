# Tidal Merge design doc

- **Folder:** `games/tidal-merge`
- **Doc type:** as-built (written from the code on 2026-11-27; the game was built first)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/tidal-merge.md](../games/tidal-merge.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Tidal Merge" is a working title; it has not been checked on itch.io search (comment in `src/main.ts`). No real player has played this game. Every balance statement below comes from three bots or from arithmetic on the constants.

## 0. Concept

- **Hook (one sentence, verb-led):** Drop sea pieces into a jar and merge two of a kind into the next one up, while a tide rises with every drop and falls with every merge, so you cannot just stack and must keep merging.
- **Audience and session:** Players of Suika-style merge games, phone or desktop. The game is landscape only (`orientation: "landscape"` in `src/main.ts`; touch devices held upright are blocked with a rotate notice). A run has no fixed length. The only rate limit is a 0.45 s drop cooldown (`DROP_COOLDOWN` in `src/sim/jar.ts`). Run length for a person: not known yet; the test is five cold playtests (the `?playtest=1` log is not wired into this game, see 6.4). Played on itch.io first, in the browser (comment in `src/main.ts`).
- **Nearest live games and the difference:** From general knowledge, not from a portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set). Suika Game and its many browser clones: drop fruit, merge equal pairs, lose when the pile passes a line. Our own Merge Dock is an order-filling merge game, not a drop game. Tidal Merge's one difference is that the floor itself moves: each drop lifts it 0.16 m and each merge lowers it 0.55 m (`TIDE_PER_DROP`, `TIDE_PER_MERGE`). The status log already names the look-alike risk and says the tide is the only differentiator. Whether it is enough: no evidence yet; a hook check and a cold playtest settle it.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Aim | Presses near the jar (within 120 px of its sides) and drags sideways, or uses Left/Right or A/D | The dropper circle follows the pointer's x at the jar top; a faint column and a guide line show where it lands; the "next" piece is shown at the left | Free; no time limit | None |
| 2. Release | Lets go (or Space, Enter, Down) | Piece falls from y 0.9 m at 1 m/s start speed under gravity 10 m/s squared; soft plop (sine 520 to 260 Hz, 0.09 s) | Drop cooldown 0.45 s, dropper dims to 35% while waiting | Tide target +0.16 m |
| 3. Land and touch | Waits | Piece settles on the floor or other pieces | A few seconds of physics | None |
| 4. Merge | Nothing, if two equal pieces touched | Two pieces become one of the next tier, particles (10 + 4 x tier), shake, a merge tone one whole tone higher per tier (`mergePitch`) | Same step the contact starts | Score (tier+1)(tier+2) x combo; tide target -0.55 m |
| 5. Check the line | Reads the tide meter and the red line | Water surface rises or falls at up to 2.2 m/s; the red dashes glow as the lose timer builds | Lose timer 2.2 s | Staying alive |

One full loop (aim, release, land, merge) is a few seconds; no measured figure exists. A piece needs about 1.5 s to fall the full jar height from rest at a low tide (arithmetic from gravity 10 and 11 m of fall, not measured).

### 1.2 Why one loop is fun on its own

Intent: "where does this one go" is the whole decision, and the tide makes the cost of a bad drop visible at once (the water climbs). It needs no shop or unlocks; the game has none. Evidence is bots only. `src/sim/jar.test.ts` asserts that random tapping ends between 20 and 250 drops, that the aim bot lasts more than 1.3 times as many drops as random and scores more, and that stacking in the middle is worst. These tests prove skill matters. They do not prove it is enjoyable, and the status log says the aim bot's tide stays low, so the tide may be too gentle for a good player. Test: two minutes of self-play by the owner, then five cold playtests, asking "did the tide make you change what you did".

### 1.3 Choices and risk versus reward

- **Where to drop (x position).** The piece can sit on a match, beside a match, or in empty space. The bot finding (status log): dropping on a match did worse than random; dropping beside it so the new piece touches on the floor is the skill. A human has to find that out; the game does not say it.
- **Drop or wait.** The player can wait as long as they like, because the tide only moves on drops and merges, never with time (`step` in `src/sim/jar.ts`). Waiting costs nothing. That is the main design weakness (see 6.4).
- **Merge now or build for a chain.** Merges within 1.1 s of each other raise the combo (x2, x3, ...), so setting up a chain scores more but leaves the pile higher for longer.
- **Best known strategy:** keep the pile low and merge as early as possible; one drop adds 0.16 m and one merge removes 0.55 m, so one merge per 3.4 drops holds the tide level. It is not the only strategy because score rewards big chains and late tiers, but no alternative has been tested. Not known yet: whether a patient player can play indefinitely (the run only ends when the pile stays above the line for 2.2 s). Test: the aim bot uncapped, with 100 seeds, recording how many end at all.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Fixed step | 1/60 s; scene accumulator capped at 5 steps | `src/sim/jar.ts` (`STEP`), `src/play.ts` |
| Input to response | Drop happens on release, in the same frame (not at the next step); tide and merges follow in the next step, at most 16.7 ms later | `drop` in `src/sim/jar.ts`, `updatePlaying` in `src/play.ts` |
| Drop cooldown | 0.45 s; first drop allowed after 0.3 s | `DROP_COOLDOWN`, `newJar` |
| Input buffer | None. A release during the cooldown is discarded and the press ends (no drop, no message) | `updatePlaying` in `src/play.ts` |
| Jar | 8 m x 12 m (400 x 600 px at 50 px per metre) | `JAR_W`, `JAR_H`, `src/sim/jar.ts`; `units.ts` in `packages/physics` |
| Piece radii | 0.34, 0.48, 0.62, 0.78, 0.96, 1.16, 1.38, 1.6, 1.84, 2.1 m | `RADII` |
| Piece physics | density 1, friction 0.3, restitution 0.12; planck, gravity 10 m/s squared, 8 velocity and 3 position iterations | `addPiece`, `packages/physics/src/world.ts` |
| Dealt tiers | Tier 1 to 4 at 40%, 30%, 20%, 10% (seeded) | `dealTier` |
| Tide | +0.16 m per drop, -0.55 m per merge, clamped 0 to 6 m, speed up to 2.2 m/s, moved by floor velocity so pieces are lifted | `TIDE_*`, `step` |
| Lose rule | A piece older than 1.4 s whose top is above y 2.2 m (from the top) for 2.2 s in total; the timer drains at double speed when clear | `LINE_Y`, `LOSE_TIME`, `step` |
| Combo | Merges within 1.1 s chain; resets after 1.1 s | `processMerges` |
| Shake | Merge 0.08 + 0.05 x combo; Sun bonus 0.8; `Shake(10, 0, 2.5)` | `handleEvents` in `src/play.ts` |
| Hit-stop, coyote time | None | not in code |
| Pointer rule | A press starts aiming only inside the jar's x range plus 120 px each side; after that the x follows the pointer anywhere | `updatePlaying` |
| Keys | Left/Right or A/D move the dropper at 6 m/s; Space, Enter or Down drops; M mutes | `updatePlaying` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Whole run | Nothing changes over time. The deal odds, tide rules and cooldown are constant; difficulty comes only from the growing pile | `src/sim/jar.ts` |
| Early (few pieces) | Tide near 0; the line at 2.2 m from the top is far away | arithmetic |
| Late (big pieces) | Large pieces (Turtle r 1.6 m, Whale r 1.84 m, Sun r 2.1 m) fill a jar only 8 m wide; at tide 6 m a single Sun (diameter 4.2 m) resting on the floor already has its top at y 1.8 m, above the line | `RADII`, `TIDE_MAX`, `LINE_Y` (arithmetic) |
| Reaching a Sun | A Sun is 512 pebble-units, the dealt mean is 2.6 units, so about 197 perfect drops for one Sun and about 394 for the pair that triggers the 500 x combo bonus (arithmetic from `dealTier`). The aim bot test stops at 400 drops (`play` in `src/sim/bots.ts`) | `jar.ts`, `bots.ts` |
| What stops one strategy | Stacking in one spot is worst (bot test). Nothing stops a patient aim-for-matches strategy from working for ever, if it exists | `jar.test.ts` |

There is no difficulty-curve test for this game ([difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md) covers only the second set).

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Everything: the same jar, ten tiers, the tide, combo scoring | Nothing; there are no unlocks |
| Minute 5 | The same game; a best score is kept | Nothing |
| Minute 15 | The same game | Nothing |

New things a player meets with time are higher tiers only (Pebble first, up to the Sun, see 1.5), and Merge points rise with tier.

### 2.2 Playtime and replay

- First session and runs per session: not known yet. A run of random tapping ends between 20 and 250 drops (test band); at the 0.45 s cooldown that is at least 9 s to 112 s of dropping. Test: playtest log.
- Replay drivers: one best score (`best` in save data) and the New best line. There are no modes, daily seeds or levels; each run is seeded from `Math.random` (`seed()` in `src/play.ts`).
- Hours to see everything: reaching the Sun and the pair bonus needs hundreds of drops (1.5); how many players ever see them is not known yet.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Merge tone, particles, small shake | Each merge | Every few drops at good play (one merge per 3.4 drops holds the tide level) |
| Combo text "combo x2" and bigger shake | Merges within 1.1 s | Occasional |
| Score | Each merge: (tier+1)(tier+2) x combo; Sun pair 500 x combo | Per merge |
| Big bonus tone and shake 0.8 | Two Suns merge | Not known yet how often; about 394 perfect drops (1.5) |
| New best line | Score above the saved best at run end | Once per run at most |

### 2.4 Monetisation

Itch build: no ads (`ItchDriver.hasAds = false`, `packages/portal/src/itch.ts`) and no purchases. Portal builds: `RunBreaks` (`packages/portal/src/run-breaks.ts`) asks only when the player taps "Play again": never after the first run, only every 2nd finished run, never within 90 s of the last break; a failed ad never blocks play. After an ad the game goes to the title and the player taps Play (`playAgain` in `src/play.ts`). Nothing is for sale and no rewarded ads are used, so nothing favours paying and no ad appears in the first minute.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: not measured. This game is not in [display-test-perf.md](../display-test-perf.md); 16 other games measured 1.6 s to 3.0 s on a throttled phone profile. From the title, one tap on Play starts a run and the dropper is live after 0.3 s. First reward: the first merge, which needs two equal pieces to touch; not measured (the deal is 40% tier 1, so a first match is likely within the first few drops, arithmetic only).
- What teaches the game (no wall of text): the title shows four short lines of rules ("Drag anywhere to aim...", "Two of the same merge...", "The tide rises with every drop and falls with every merge...", "...red line"). On a fresh save a ghost hand sweeps across the jar with the caption "Drag to aim, release to drop" and a Skip button; it ends on the first real drop (`src/sim/teach.ts`, `TeachOverlay` id `first-drop`). Players with a saved best score are marked taught. Whether a stranger understands the tide from this: no evidence yet.

### 3.2 Screens and hierarchy

Screens: title (rules, Play, legal line), play (HUD), end of run ("The tide won", score, drops and merges, Play again, Menu). There is no pause screen and no menu in play (see 6.2). Positions are design units at 1280 x 720 (`layout()` in `src/play.ts`); the jar is centred, and the left column and ladder move with the view width on wide screens.

```
Play screen (1280 x 720, jar centred, jar top y 56, jar 400 x 600)
+--------------------------------------------------------------------+
|     1240                 | dropper O at y 101 |  [ladder panel]    |
|   (score, 80 px)         |- - - red line y166-|  (1) (2)  Pebble..  |
|   Best 3100              |                    |  (3) (4)            |
|                          |   o   O            |  (5) (6)            |
|   next                   |  OO  OOO           |  (7) (8)            |
|     ( o )                | OOOOOOOO           |  (9) (10)           |
|                          |~~~~~~~~~~~~~~~~~~~~|  names under each   |
|   tide                   |  water (tide)      |                     |
|   [====      ]           +--------------------+           [mute]    |
|   combo x3                                                         |
|   [ Skip ] (demo only)                                              |
+--------------------------------------------------------------------+
Score y50, best y150, next piece y370, tide meter y510 (180 x 22), combo y640.
```

```
End-of-run screen
+--------------------------------------------------------------------+
|                                                          [mute]    |
|                         THE TIDE WON                               |
|                                                                    |
|             Score 2210   .   Best 3100                             |
|                   64 drops . 31 merges                             |
|                        New best!  (only if true)                   |
|                                                                    |
|             [ Play again ]            [ Menu ]                     |
+--------------------------------------------------------------------+
Title y120, three text lines y330, buttons y540. Buttons ignore input for 0.7 s.
```

(Numbers shown are example text, not results.)

What the player must read, in priority order: 1) the dropper's x and its landing column, 2) the piece tiers near the pile (colour, size, and a number from Bead up), 3) the red line and how close the pile is, 4) the tide meter, 5) the next piece, 6) score and combo. The text size rule is 31 design units, and a piece's number only shows when its radius is at least 30 px (Bead and larger) because smaller pieces cannot hold 31 px text; the ladder on the right is the key for the small ones. The display test reports tap-size, safe-area, text-size and off-screen all "ok" for this game on four device sizes ([display-test-findings.md](../display-test-findings.md), 2026-11-26), covering the title and the first play screen.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Ten tiers differ in size (radius 0.34 to 2.1 m) as well as colour; numbers appear from tier 3 (Bead) up; the ladder lists number, colour and name; the lose line is dashed and glows as it fills | Tiers 1 and 2 (Pebble, Shell) have no number and are told apart by size and colour only; no colour-blind palette check has been run. The tide meter and the water are colour-only |
| Text size | Nothing below 31 design units in the HUD | No text-scale option; the piece number shrinks to 31 minimum |
| Controls | Touch, mouse and keyboard (Left/Right, A/D, Space, Enter, Down) | No remapping; no hold-free alternative; mouse hover does not aim, only press and drag |
| Audio cues | Mute button and `M`; every sound event also has a visual (particles, shake, text) | The big-bonus and game-over sounds have visuals but there is no caption of the tide state for a screen reader (not applicable to canvas games here) |
| Motion | None | No reduced-motion option; merge shake and wavy water cannot be switched off |

Gap to close: a reduced-motion toggle, a colour-blind check of the ten tier colours, and numbers on the two smallest tiers if they can be made to fit.

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Press near the jar, drag to aim, release to drop | Landscape only; a finger can cover the dropper, which the status log marks "keep your finger below the jar", mitigated by the landing column. Real phone: not tested |
| Desktop | Press-drag-release with the mouse, or keys | A single click drops at the click x |
| Tablet | Same as phone | Narrower than 16:9 fits the full design width |
| Portal iframe | Same as desktop | Scaled by `expandFit` up to 21:9 (`packages/core/src/scale.ts`); the jar stays centred |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting ice, mood heroic, mode dark, energy medium, action shift -120. Resulting theme (`src/theme.ts`): background `#00242c` (deep teal), primary `#9cb4fe`, secondary `#02515f`, accent `#ffc581`, danger `#ff645f`; fonts Oswald 700 for headings and Nunito 600 for body. The ten piece colours come from theme materials and roles, ordered so neighbours differ in hue (`src/ui.ts`). The sea names (Pebble to Sun) and the water-line floor carry the theme. Pieces are plain coloured circles with a highlight; the status log says faces or icons would help. Whether the "ice, heroic" brief shows on screen: not checked by anyone yet.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Drop | Dropper dims to 35% for 0.45 s; tide rises | Sine sweep 520 to 260 Hz, 0.09 s |
| Merge | Particles 10 + 4 x tier in the tier colour; shake 0.08 + 0.05 x combo; "combo xN" text | Sine 420 to 760 Hz, pitched up 2 semitones per tier (`mergePitch`) |
| Sun pair | Shake 0.8, music ducks | Triangle 520 to 1320 Hz, 0.6 s |
| Pile near the line | Red dashes get brighter and a red band grows with the timer | None |
| Game over | End screen | Sine sweep 320 to 70 Hz with noise, 0.7 s |
| Button click | None | Square 900 to 700 Hz, 0.05 s |

Audio sources and licences: all effects are synthesised in code (`src/sfx.ts`), so nothing is licensed. Music is the shared `MUSIC_PRESETS.tidalMerge`, energy 0.3 to 0.9 following the tide, faded out on the end screen. Mute persists. No one has listened to the sounds or music (status log).

### 4.3 Shareable moments

Intended: a chain of merges with "combo x3" and shake, and the pile rising towards the red line then a last-second merge dropping the water. Covers exist in `release/itch-covers/` in four sizes (`tidal-merge-cover-16x9-1280x720.png`, `1x1-1080x1080`, `2x3-1080x1620`, `630x500`, seen in a directory listing on 2026-11-27; the status log "none found" is out of date). Whether they show the tide twist: not looked at. No GIF or preview video exists for this game. Not known yet: whether either moment looks good as a 3 to 5 s clip. Test: record a `?bot` run (dev build only) and look for a clip.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

Pixi 2D with Graphics circles for pieces and a pooled set of 90 `Text` labels for piece numbers (`MAX_LABELS`), on `packages/physics` (planck, a Box2D port) and `packages/core`. The sim (`src/sim/jar.ts`) has no rendering code, uses a fixed 1/60 s step and a seeded `Rng`, so the same seed and drops give the same game (test "same seed"). That is what lets bots play whole games. The tide floor is a kinematic body moved by velocity so planck lifts pieces instead of teleporting through them. Merging is queued from `begin-contact` events and processed after the physics step. Not covered: determinism across different frame rates in a real browser (the scene accumulator is capped at 5 steps; there is no rate audit for this game).

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | Not measured for this game; 16 other games 1.6 to 3.0 s | `e2e/perf-report.mjs`; this game is missing from the 2026-11-25 table |
| Frame rate | 60 fps | Not measured | none for this game |
| Bundle size | Under 918 KB gzip ([performance.md](../performance.md)) | Display-test build JS: 1,262,816 bytes raw, 326,959 bytes gzip (`gzip -c`, 2026-11-27, `games/tidal-merge/dist-display/assets`). `performance.md` names this game's itch build as the largest of the 90 builds at 311 KB gzip, within budget | `gzip -c`; `npm run perf:bundle` |
| Memory | Not set | Not measured | none |
| Worst-case entities | Guidance "well under ~200 active" bodies on mobile (comment in `packages/physics/src/world.ts`) | Pieces are not capped. At 8 m x 12 m, a pile of Pebbles (r 0.34 m) could in theory be a few hundred bodies; the number a real run reaches is not known yet. Labels are capped at 90 so extra numbered pieces would go unlabelled | `src/play.ts`; test: log `pieces.size` over long bot runs |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Endless one-mode run, 10 tiers, tide, combo, best score, title, end screen, teach demo | In | Built (status log, code) |
| Pause screen, pause on blur | Cut | The game has no pause; a hidden tab stops the animation frames and the step is capped at 0.1 s per frame (`packages/core/src/game.ts`) |
| Levels, daily seed, modes | Cut | Not planned; one best score only |
| `?playtest=1` log | Cut so far | Only 5 other games have `attachPlaytest` in `main.ts`; needed for G1 |
| Phone test of drag-to-aim and finger covering the dropper | Next, needs a person | Never tested on a device |
| Tune `TIDE_PER_DROP` and `TIDE_PER_MERGE` by hand | Next | Status log: the tide may be too gentle for good players |
| Faces or icons on pieces, listen to sounds | Later | Readability and theme; sounds were written from rules, not by ear |
| Cover art, preview, itch page, title check | Next | Zips built (`release/tidal-merge-itch-2026-11-26*.zip`), not uploaded |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | An ad sets `game.paused` and mutes audio (`src/main.ts`). Window blur does not pause. A hidden tab stops frames. Nothing can be lost while idle unless the pile is already over the line |
| Ad calls | `RunBreaks.beforeNextRun()` before "Play again"; `portal.gameplayStart` and `gameplayStop` around each run |
| Saved data (keys, contents) | `tidal-merge:best` (number), `tidal-merge:taught:first-drop` (boolean), `tidal-merge:muted` (`SafeStorage`, `packages/core/src/storage.ts`) |
| Storage blocked | Falls back to memory for the session; the best score is lost on reload; no message |
| Age rating | Not recorded for this game. Cartoon circles, no violence or text input; to be set on the portal form |

## 6. Document quality

### 6.1 Glossary and exact names

- **Piece:** a circle of one of ten tiers (`RADII`, `NAMES`). **Tier:** index 0 to 9 in code, shown as 1 to 10 in the ladder and on pieces.
- **Dealt tiers:** tier 1 to 4 (Pebble, Shell, Bead, Pearl), the only ones dropped.
- **Tide:** the floor height raised from the bottom, in metres, 0 to 6; `tideTarget` is where it is heading, `tide` is where it is.
- **Line:** y 2.2 m from the jar top (`LINE_Y`). **Lose timer:** `overTimer`, 2.2 s to lose.
- **Combo:** count of merges within 1.1 s of each other. **Sun pair:** two tier-10 pieces touching.
- **Design units:** the 1280 x 720 canvas. **Metres:** physics units, 50 px each.
- **Aim bot, random bot, stack bot:** test bots in `src/sim/bots.ts`.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | The lose timer reaches 2.2 s; the sim stops; "The tide won", score, best, drops, merges; best saved if beaten; buttons accept input after 0.7 s |
| Restart mid-run | No restart or menu control during play. Only reloading the page leaves a run; its score is lost |
| Tab hidden or ad playing | Ad: `game.paused`, audio muted. Tab hidden: frames stop, physics does not run; on return the step is capped at 0.1 s. Blur only: the run keeps going |
| Ad fails to load | `beforeNextRun` catches the error and returns false; the next run starts at once |
| Storage blocked or save corrupt | Blocked: memory only. A corrupt `best` of the wrong type is replaced by 0 (`SafeStorage.get` type check) |
| Resize or rotate | `layout()` re-places the HUD and ladder; portrait on touch is blocked with a rotate notice; the jar is re-centred |
| Double tap or key mash | A release inside the 0.45 s cooldown is discarded; the dropper shows dimmed. Space held does not repeat (`wasPressed`). The end-screen buttons ignore input for 0.7 s |
| Soft-lock possible? | No found one: the run ends only by the lose rule, and a stuck pile above the line loses in 2.2 s. Not covered: a pile that stays just under the line for ever (the game would run on with no pressure, see 6.4) |

### 6.3 Success measures

These are proposed pass lines from the Stage 3 table in [game-quality-framework.md](../game-quality-framework.md), not results.

| Measure | Pass line | How measured |
|---|---|---|
| Started without help | 4 of 5 testers | Cold playtest; needs `?playtest=1`, not wired in this game |
| Second run | 3 of 5 testers play 2 or more runs | Same |
| Median session | 8 min or more | `sessionMs` in the playtest log |
| First fun moment | Under 10 s from first input to first merge | Needs measuring |
| Tide understood | Tester can say that merging lowers the water, after one run | Ask after the run |
| Bot balance (existing) | Random 20 to 250 drops; aim over 1.3 x random drops and higher score; stack worse than aim | `src/sim/jar.test.ts` (8 seeds each; not re-run for this doc) |

### 6.4 Status, risks and open questions

| Risk or question | Test that would answer it |
|---|---|
| The tide moves only on drops and merges, never with time, so waiting is free and there is no time pressure; a careful player may never lose | Aim bot uncapped over 100 seeds: how many runs end, and when |
| The tide may be too gentle for a good player (status log) and the Suika look-alike risk is high | Cold playtest question "did the tide change what you did"; tune `TIDE_PER_DROP` and `TIDE_PER_MERGE` |
| Dropping on a match loses and dropping beside it wins (status log) but nothing teaches this | Playtest; watch the first 10 drops |
| A finger can hide the dropper on a phone; the 120 px press zone and the landing column are the only mitigations | Phone test |
| A release during the 0.45 s cooldown is silently lost | Phone test: do players feel dropped inputs |
| No pause on blur and no menu or restart in a run | Decide whether any portal requires it (CrazyGames and Poki checklists) |
| Piece count is uncapped and labels stop at 90; real worst case unknown | Log `pieces.size` and frame time on a low-end phone |
| No reduced-motion setting | Add the setting |
| Load time and frame rate not measured; bundle is the largest of all games | Run the display perf script for this game |
| `?playtest=1` is not wired | Add `attachPlaytest`; run `e2e/playtest.spec.ts` |
| Sounds and music never heard; faces or icons on pieces missing | Listen on a phone speaker; art decision |
| Does "Tidal Merge" collide with an existing title | Search itch.io before upload |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook sentence is verb-led and names the twist: the tide rises with drops and falls with merges |
| 0.2 | 1 | Landscape and cooldown are stated; audience, device mix and session length are "not known yet" |
| 0.3 | 1 | Names Suika and Merge Dock from memory and the one difference, but no hook check exists |
| 1.1 | 2 | The loop table has five steps with constants, timings and feedback for each |
| 1.2 | 1 | Bot assertions and the playtest question are stated, but no evidence it is fun |
| 1.3 | 1 | Choices and the strategy are stated, but the free-waiting weakness means the trade-off may not exist |
| 1.4 | 2 | The feel table gives step, cooldown, tide, radii, shake, and says no buffer or hit-stop exists |
| 1.5 | 1 | Stages are exact, but the run has no ramp and no curve test exists |
| 2.1 | 1 | Honest "nothing unlocks" table, but no depth arc to score against |
| 2.2 | 1 | Replay drivers named; first-session length and Sun reach are not known yet |
| 2.3 | 1 | Table of triggers is present but intervals are "not known yet" for most rows |
| 2.4 | 2 | No ads on itch, `RunBreaks` rules with numbers, no purchases |
| 3.1 | 1 | Teach steps are exact but load time and first merge seconds are not measured |
| 3.2 | 2 | Both wireframes follow `layout()` coordinates and the priority list is given |
| 3.3 | 2 | The table lists real gaps (two smallest tiers unnumbered, no reduced motion) and a fix line |
| 3.4 | 2 | Device table covers phone, desktop, tablet and iframe, with the real-phone test marked missing |
| 4.1 | 1 | Brief and theme quoted, but the link between "ice, heroic" and the mechanic is thin |
| 4.2 | 2 | Six actions with visual and audio feedback, synthesised sources, "never listened" noted |
| 4.3 | 1 | Two moments named, but no cover check, clip or GIF exists |
| 5.1 | 2 | Renderer, physics, fixed step, seeded sim and kinematic floor reasoning stated; the gap in rate audit stated |
| 5.2 | 1 | Bundle is measured, but load, frame time and piece count are not (stated honestly) |
| 5.3 | 2 | Table of in, cut and next with a reason on each line |
| 5.4 | 2 | Pause, ads, save keys, blocked storage and age rating answered; rating unset is stated |
| 6.1 | 2 | The glossary defines tier index versus shown number, tide, line and units; banned-word scan clean |
| 6.2 | 2 | Eight situations with real behaviour, including the lost cooldown release |
| 6.3 | 1 | Pass lines come from the framework and bot tests, but nothing can be measured because `?playtest=1` is missing |
| 6.4 | 2 | As-built status and date given, twelve risks, each with a test |

**Total:** 41 of 54 (76%). **Result:** pass. **Gaps to close:** 0.2, 0.3 (audience and hook check); 1.2, 1.3 (an uncapped aim-bot run, cold playtest); 1.5 (add a ramp or accept none); 2.1 to 2.3 (measure runs and Sun reach with a bot); 3.1 and 5.2 (run the display perf script, log piece count and frame time); 4.1 and 4.3 (record a clip, check covers); 6.3 (wire `attachPlaytest`). Game changes: a tide that also rises with time or a turn limit, a reduced-motion setting, a restart or menu button in play, a visible cue when a drop is rejected by the cooldown, and the playtest hook.
