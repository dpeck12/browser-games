# Isle Rivals design doc

- **Folder:** `games/territory` (in-game title and game id are Isle Rivals / `isle-rivals`)
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/territory.md](../games/territory.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it. No real player has played this game yet, so nothing below is playtest evidence.

## 0. Concept

- **Hook (one sentence, verb-led):** Drag troops along bridges from your growing towns to take neutral islands and wipe out a rival ruler, in a four-minute real-time match against a rival with its own personality.
- **Audience and session:** Phone (landscape only) and desktop players who like real-time strategy in small doses. A match ends at 240 s at the latest (`RULES.timeLimitS`, `src/sim/world.ts`), so one map is at most 4 minutes plus overlays; the code does not state a target session length and the real one is not known yet. Played in a portal iframe or on itch. `docs/ROADMAP.md` records no portal listing for this game yet.
- **Nearest live games and the difference:** No hook check exists for this game ([research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers the five second-set games only). From general knowledge, not looked up in this session: Galcon style and Mushroom Wars style drag-to-send games. The claimed difference is bridge-only movement on mirror-symmetric island maps, and three named rulers with a one-line motto each ("Sails wherever the wind blows", "Builds a wall, then waits", "Strikes where you are thinnest"). Whether that shows on a thumbnail is not known yet; the test is a hook check plus the thumbnail test in [game-quality-framework.md](../game-quality-framework.md).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Read the map | Looks at troop numbers on each island | Your towns (purple, triangle marker), rival towns (olive, diamond marker), neutral towns (grey, no marker); a red ring on a town at its cap | Continuous | None |
| 2. Select | Press or tap one of your towns | Pulsing ring on it, a thin ring on every linked town, select blip (`SFX.select`, square 660 to 880 Hz, 0.05 s) | Instant | Feedback only |
| 3. Send | Drag onto a linked town, or tap it; default sends 50% of the troops (floor), keys 1 / 2 / 3 change it to 25 / 50 / 100% | A circle squad runs along the bridge (size grows with troops); send sound | Bridges are 140 to 480 px long at 150 px/s, so 0.9 to 3.2 s of travel | Troop number on the source drops |
| 4. Arrive | Nothing | Friendly: troops added. Enemy or neutral: troops subtracted; if the attackers outnumber the defenders the town flips with the remainder; particle burst (8 on your arrival, 26 on a capture) | At arrival | Capture sound for you; a thud on a failed or friendly arrival |
| 5. Grow and repeat | Waits and plans | Owned towns gain troops: 0.55 per second per size unit, up to 25 per size unit | A size-1 town refills from 0 to 25 in about 45 s | More troops to send |
| 6. Match ends | Nothing | "Victory!" or "Defeated" panel; 70 particles and a win sound on a win | Rival has no towns and no squads, or 240 s: more total troops wins, a tie goes to you | Next map unlocks on a win |

### 1.2 Why one loop is fun on its own

Intent: every send is a small, visible bet (move now with a thin margin, or wait for growth), and the board changes owner as a result. Evidence so far is AI-versus-AI only (`src/sim/world.test.ts`): all 8 maps can be won against the easy rival by a reference AI in at least 2 of 3 seeded tries, and harder rivals beat easier ones at least 70, 60 and 50 percent of the time (hard over easy, medium over easy, hard over medium). Nobody has recorded a hand playtest of pacing (status log). Whether a person finds a 2 to 4 minute match worth repeating is not known yet. Test: 2 minutes of self-play on maps 1 and 4, then a cold playtest of 5 people logged with `?playtest=1` (not wired into this game, see 6.3), counting second matches.

### 1.3 Choices and risk versus reward

- **Where to expand.** Moves go only along bridges, so each neutral island is reached through a neighbour.
- **Attack, expand or reinforce.** Combat is exact subtraction: attackers minus defenders, no randomness and no defender bonus. A squad that exactly ties leaves the town with 0 troops and its owner (`arrive`, `src/sim/world.ts`). Squads on a bridge do not fight each other; they pass through.
- **How much to send.** 25, 50 or 100% by keyboard only. Sending thins the source and invites a counter-attack; waiting wastes growth once a town reaches its cap (the red ring).
- **Neutral towns never grow.** They hold their starting troops (for example 6, 12), so taking them early is cheap. At 240 s total troops decide, which rewards owning more towns.
- **Best known strategy:** not known yet. The rules suggest expanding to every neutral island you can afford, never idling at the cap, and attacking where the defender is short after accounting for their growth during travel (the AI does exactly this, `arrivalGrowth` in `src/sim/ai.ts`). A dominant opening ("expand everything, then 100% pushes") is plausible and untested. Test: bots with fixed strategies (expand-only, attack-only, always 100%) against each rival on each map.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Simulation step | Fixed 30 Hz (`new FixedStep(1 / 30)`) | `src/play.ts` |
| Growth | 0.55 troops per second per size unit; cap 25 per size unit (size 1 / 2 / 3 = village / town / city) | `RULES`, `src/sim/world.ts` |
| Squad speed | 150 px per second | `RULES.speed` |
| Match clock | 240 s, shown as m:ss | `RULES.timeLimitS`, `src/hud.ts` |
| Send fractions | 25 / 50 / 100%, default 50%, keys 1 / 2 / 3 only | `SEND_FRACTIONS`, `src/play.ts` |
| Minimum send | floor(troops x fraction) must be at least 1, otherwise nothing happens and there is no feedback | `World.send` |
| Town hit area | Drawn radius (34 / 42 / 50 px for size 1 / 2 / 3) plus 22 px | `townRadius`, `townAt` |
| Input to response | Selection draws on the next frame; a send happens on release (or second tap) and the sim sees it within one 33 ms step. End-to-end latency: not known yet | `handlePointer` |
| Forgiveness | None needed for timing; no undo and no cancel after a send | `src/play.ts` |
| Camera | Fixed map, 1280 px wide, centred on wider screens; no zoom | `src/render.ts` |
| Shake | 0.35 trauma when you lose an island (10 px max); no hit-stop | `src/play.ts` |

### 1.5 Challenge and variety

Maps are mirror-symmetric, so neither side starts ahead (`src/sim/maps.ts`). Every map starts you with 10 troops in a size-2 town (size 3 on map 8). Counts below are read from the code on 2026-11-27.

| Stage | What changes | Where defined |
|---|---|---|
| 1 Two Shores | 5 towns, 6 bridges, 3 neutral; rival Captain Drift | `src/sim/maps.ts` |
| 2 Stepping Stones | 9 towns, 10 bridges, 7 neutral; Captain Drift | same |
| 3 The Fork | 8 towns, 10 bridges, 6 neutral; Captain Drift | same |
| 4 Crown Isle | 9 towns, 12 bridges, 7 neutral (centre city holds 30); Admiral Tide | same |
| 5 Ring of Reefs | 11 towns, 12 real bridges plus 2 zero-length self-bridges (see 6.4), 9 neutral; Admiral Tide | same |
| 6 Long Causeway | 11 towns, 14 bridges, 9 neutral; Admiral Tide | same |
| 7 Archipelago | 14 towns, 18 bridges, 12 neutral; Queen Undertow | same |
| 8 The Maelstrom | 13 towns, 18 bridges, 11 neutral, your start is a size-3 city; Queen Undertow | same |

| Rival | Think every | Mistake rate | Attack margin (extra troops wanted) | Aggression / caution / greed | Where |
|---|---|---|---|---|---|
| Captain Drift, maps 1 to 3 | 2.2 s | 0.30 | 1 | 0.40 / 0.20 / 0.50 | `RIVALS`, `src/sim/ai.ts` |
| Admiral Tide, maps 4 to 6 | 1.7 s | 0.10 | 4 | 0.55 / 0.60 / 0.70 | same |
| Queen Undertow, maps 7 and 8 | 0.6 s | 0.00 | 6 | 0.75 / 0.65 / 0.90 | same |

The status log says the biggest AI lever was the attack safety margin, not reaction speed. The rival changes only twice in eight maps, so difficulty rises in two steps plus bigger maps; there is no curve test for this game (compare [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md)) and the 240 s limit and squad speed are untuned. Rivals attack with at most 80% of a town's troops.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Map 1 (Two Shores) against Captain Drift | Default |
| Minute 5 | Map 1 or 2: a match lasts up to 240 s, so at most the second map is reached if the first match is won in about 3 to 4 minutes. Estimate | A win unlocks the next map (saved) |
| Minute 15 | Maps 3 to 5 at the earliest if every match is won on the first try; Admiral Tide appears at map 4. Estimate | Wins |

A returning player opens on the highest unlocked map. There is no map picker: after a loss you retry the same map, after finishing map 8 the next tap restarts at map 1 but the save keeps map 8 unlocked.

### 2.2 Playtime and replay

- First session: not known yet. Upper bound for map 1: 240 s.
- Runs per session: not known yet; each match is one "run" for the ad counter.
- Time to see everything: at most 8 x 240 s = 32 minutes of match time if every map is won first time (derived from the clock). Real figure not known yet.
- Replay drivers: retrying a lost map. The rival's random choices are seeded from the clock, so a replay differs slightly. No campaign unlocks, unit types, daily map or rewarded ads (all in the status log's "Planned, not built").

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Select blip, send whoosh | Select, send | Per action |
| Capture sound and 26 particles | You take a town | Per capture; the earliest on map 1 is about 5 s into play (see 3.1) |
| Thud and 8 particles | Your squad arrives | Per squad |
| "Victory!", 70 particles, next map | Match won | At most every 240 s |
| Strength bar (your share of all troops) | Continuous | Every frame |

Only your own squads make send and arrive sounds, so the rival's moves are heard only as the "island lost" sound.

### 2.4 Monetisation

Ads only, no purchases and no rewarded ads. `RunBreaks` counts every match end, win or lose (`runEnded()` in `onOver`); `beforeNextRun()` runs on the tap from the result panel and asks for a break only on every second match with at least 90 s since the last. Never before the first match, never on resume from pause, never mid-match. After an ad the map card still waits for a tap, so play never starts straight out of an ad. A failed ad call returns false and the next map loads. The itch driver has no ads (`packages/portal/src/itch.ts`).

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.9 s to the first drawn screen, 224 KB transferred (display test, throttled Chromium iPhone 15 landscape, CPU 4x slower, 4 Mbit/s, 25 Nov, before the 26 Nov changes; `docs/display-test-perf.md`). The map card ("Map 1 of 8", rival name and motto) needs a tap; that tap is ignored until the portal SDK is ready (the prompt reads "Loading..." meanwhile; worst case the 8 s `INIT_TIMEOUT_MS`). The first drag can then be made at once. First reward: the send sound is instant. The earliest capture on map 1 is derived from the rules: the nearest neutral town (6 troops, 232 px away, 1.55 s of travel) needs 7 or more troops sent, which at the default 50% needs 14 troops, which takes 3.64 s of growth from the start value of 10 at 1.1 per second. So about 5.2 s after play starts at the earliest. A player who follows the demo at once sends 5 troops, which fails (the island is left with 1; derived, not run).
- What teaches the game: a ghost hand drags from your start island to the nearest linked neutral island with the caption "Drag to send troops" (`src/teach-steps.ts`), only on a fresh save, only while playing, finishing on your first send; a Skip button (bottom left) ends it without sending. A text hint at the bottom reads "Drag from your town to a linked town to send troops" until the first send. The map card carries the rival's motto.

### 3.2 Screens and hierarchy

Screens: map card (intro), play, pause, result panel. Result and intro panels are 880 x 440 design px.

```
Play screen (1280 x 720 design px; wider phones add sea at the sides)
+------------------------------------------------------------------------------------+
| Two Shores . vs Captain Drift (31)  [<=== strength bar 420x20 ===>]   [mute] [||]   |
| Send 50% (1/2/3) . 3:41 (31)         ^ you      you share   rival: <>   88x88 each  |
|                                                                                    |
|        (14)====bridge====(6)          ____          (6)====bridge====(14)          |
|       ^ purple town        \        (12) grey      /        <> olive town           |
|       radius 42           (circle squad -> )       \ <- (diamond squad)             |
|                                                                                    |
| [Skip]                                                                              |
|           Drag from your town to a linked town to send troops  (31, muted)          |
+------------------------------------------------------------------------------------+
Towns: troop number inside (33 to 37 px), triangle above yours, diamond above the rival's, red ring at cap.
```

```
Result screen (panel 880 x 440, whole screen is the tap target)
+------------------------------------------------------------------------------------+
|                                  VICTORY!   (52 px)                         [mute]  |
|                         Captain Drift retreats.   (32 px)                           |
|                              [ Tap for the next map ]  (40 px)                      |
+------------------------------------------------------------------------------------+
Other titles: "Defeated" / "Captain Drift holds the islands." / "Tap to try again"; "The seas are yours!" / "Tap to play again" (map 8); "Paused" / map name / "Tap to resume".
```

What the player must read, in priority order:
1. Troop numbers on towns and ownership (colour plus triangle or diamond).
2. Which towns are linked (bridges and the ring on linked towns once one is selected).
3. The strength bar and the clock.
4. The send percentage (top-left status line) and the hint (until first send).
5. The panel text on intro, pause and result.

The win panel text is the same whether you eliminated the rival or won on troops at 240 s ("retreats" either way); the timeout win has no explanation.

Text sizes: map title and status 31, troop labels 33 to 37, overlay body 32, prompt 40, titles 52: nothing under the 31 design px minimum in [design-system.md](../design-system.md). Pause and mute are 88 x 88 (`src/hud.ts`, tested).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Ownership has shape cues as well as colour: triangle marker and round squads for you, diamond marker and diamond squads for the rival, no marker for neutral, ink outline on every fill; the rival colour (olive) is far in hue from the player's purple (`src/render.ts`) | Cap ring (red) and the drag line have no non-colour twin beyond the number |
| Text size | Minimum 31 design px everywhere | No text-size setting |
| Controls | Drag or tap-tap both work; presses on pause, mute or Skip never select or send | Send percentage can only be changed with keys 1 / 2 / 3, so touch players always send 50%, yet the status line shows "(1/2/3)" to them. The game cannot be played from a keyboard at all (town selection needs a pointer). No remapping |
| Audio cues | All sounds have visual twins (particles, panel) | Rival moves are silent by design; no captions |
| Motion | Screen shake is turned off when the browser asks for reduced motion (read once at start, `src/play.ts`); mute button and M key exist | Particles and the pulsing select ring are not reduced |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Drag from a town, or tap then tap | Landscape only; upright shows a rotate notice and pauses a match; safe-area insets respected by `Game`; wide screens expand sideways to 21:9 and centre the map |
| Desktop | Mouse drag or click-click; keys 1 / 2 / 3 send size; Esc / P pause; M mute | 16:9 design 1280 x 720 |
| Portal iframe | As desktop | `e2e/iframe.spec.ts` covers 800x450, 907x510, 1280x720, 1920x1080; not rerun for this doc. `tapTargets()` in `src/play.ts` reports only the pause button, not mute, so display checks miss the mute target |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting sea, mood heroic, mode light, energy medium, action hue shift -90. In `src/theme.ts`: pale sea background (`#b1e8fe`) darkening to `#99d5ed`, purple primary for you (`#7d45a2`), olive-gold for the rival, Oswald headings and Nunito body, ink outlines. The map is grass-green islands with wooden bridges on a sea gradient; towns are discs with a ring of small houses (more houses for bigger towns). The look serves the mechanic: ownership colour is the main thing the player scans, so it is the only strong colour on the map, and shapes carry it for colour-blind players.

**Art direction: Paper cut-out (#272, 29 Nov 2026; supersedes the Oswald font, gradient sea and ink outlines above).** Brief gains `art: "paper"`: Baloo 2 700, no ink outlines, radius 24, panel 30, soft offset shadow 6. The sea is a flat ground with three wavy sheets of deeper card and grain instead of a gradient; islands are two sheets (sand under grass) on soft offset shadows; bridges are strips of card; towns are paper discs filled with the ownership colour and a darker cut edge. Ownership still has colour plus shape (triangle marker, round or diamond squads). The pale-blue clash with Merge Dock was a theme-level collision and stays resolved by the check (`check-portfolio.mjs`); sea is still a light blue, now flat. Layout, tap targets, text sizes, AI and maps unchanged. Critique 8 of 12 (`test-results/critique/territory/critique.md`, scored by the drawing agent).

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Select one of your towns | Pulsing ink ring, thin ring on linked towns | Blip (only if the selection changed) |
| Send | Squad dot leaves the town | Rising whoosh (sine 260 to 520 Hz) |
| Your squad arrives (no capture) | 8 particles | Soft thud |
| You capture a town | 26 particles in your colour and white | Rising chime (500 to 900 Hz) |
| Rival captures your town | 26 particles in their colour, shake 0.35 | Falling saw (260 to 90 Hz) |
| Match won | 70 particles | Win sweep |
| Match lost | Panel | Falling tone |

Audio sources and licences: all sound is synthesised in the browser (`src/sfx.ts`, nothing to license). Music is the procedural `isleRivals` preset (96 bpm, volume 0.18, `packages/core/src/music-presets.ts`), on only while a match is playing; silent on cards, panels and ads. Not checked: the recorded-audio-only rule applied to Merge Dock for Playgama (commit 1370503 subject, "Playgama 3.3.1, 3.3.2"). Loudness not measured.

### 4.3 Shareable moments

Built for it: none specifically. A last-second capture or a full-map win with 70 particles is the likely clip; there is no replay or screenshot button. Store assets: no `store/` folder and no `thumbnail.ts` in this game (status log, confirmed). `release/itch-covers/territory-cover-*.png` exist in four sizes, which the status log did not know about. No GIF cover exists for this game. Whether the covers read at 150 px is not known yet (thumbnail test).

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS draws shapes; there is no physics engine, because the rules are a graph with growth and subtraction (`src/sim/world.ts`). Core parts used: `Game`, `FixedStep` (30 Hz), `Rng`, `GameAudio`, `MuteButton`, `MusicBed`, `Particles`, `Shake`, `TeachOverlay`; `@bg/ai` `Opponent` (the rival picks a move kind and a planner turns it into a send); `@bg/portal` `RunBreaks`. The sim is pure TypeScript and deterministic for a given `Rng` seed, which is what lets the tests run full AI matches and check that all maps are winnable; in the live game the rival's `Rng` is seeded from `Date.now()`, so live matches vary.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.9 s to first drawn screen, 224 KB transferred (25 Nov, before the 26 Nov changes; throttled Chromium) | `node e2e/perf-report.mjs`, `docs/display-test-perf.md` |
| Frame rate | 60 fps | Median 16.7 ms, p95 33.4 ms on the idle first screen (not during a match) | same |
| Bundle size | 918 KB gzip per build | Not listed per game (second-smallest transfer of the 16 games, 224 KB); all 90 portal builds within budget, largest 311 KB (`docs/performance.md`) | `npm run perf:bundle` |
| Memory | Not set | Not known yet | Test: heap snapshot after 5 matches on map 7 |
| Worst-case entities | Not set | 14 towns and 18 bridges (map 7); squads are not capped by the rules; particle pool 300 | Counted from `src/sim/maps.ts`; `src/play.ts` |

Frame time during a busy match on a real low-end phone is not known yet. Test: phone check on map 7 with many squads in flight.

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 8 maps, 3 rivals, one unit type, saved progress | In | Built |
| Sound cues, music, mute, 88 px pause, juice, RunBreaks, ghost-hand teach | In (26 Nov) | Status log |
| Touch control for send percentage | Next (proposed) | Found missing: phones always send 50% |
| Fix the two zero-length self-bridges on map 5 | Next (proposed) | Found in this doc |
| Thumbnail, screenshots, store folder | Next | None exist in the game folder |
| Tune the 240 s limit and squad speed by hand | Next | Status log: untuned, no hand playtest |
| Unit types (scouts, heavies, towers), campaign unlocks | Planned | Variety |
| Rewarded ads (start with a bonus town, retry from half-way) | Planned | Revenue; none built |
| Breaking bridges, fog, more rival styles, trained AI | Planned | Variety |
| Small first map for the demo | Planned | The first map is not tiny |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden pauses only while playing; upright phone (`game.blocked`) pauses; `onAdStart` sets `game.paused` and mutes; resume restarts the clock with no ad. `gameplayStart` on the map-card tap and resume, `gameplayStop` on pause and match end |
| Ad calls | `portal.commercialBreak()` via `RunBreaks` only; `rewardedBreak` unused; `onPortalMute` is passed to `createPortal` |
| Saved data (keys, contents) | Namespace `isle-rivals`: `unlocked-v1` = highest unlocked map index (a number), written on a win; teach flag `first-send`; mute setting (shared). No mid-match save |
| Storage blocked | `SafeStorage` memory fallback; progress lost on reload; game runs |
| Age rating | No rating declaration recorded for this game. Content is abstract troop movement with no gore. CrazyGames checklist asks for PEGI-12 (`docs/crazygames-checklist.md`) |

## 6. Document quality

### 6.1 Glossary and exact names

- **Town:** an island with a troop count; size 1 village, 2 town, 3 city. **Bridge:** a link between two towns; troops move only along bridges.
- **Squad:** troops in transit (circle for you, diamond for the rival). **Capture:** attackers strictly outnumber defenders; the remainder becomes the garrison.
- **Neutral:** unowned; never grows. **Cap:** 25 troops per size unit; growth stops there (red ring).
- **Strength:** troops in towns plus troops in squads for one side; decides a 240 s timeout (tie to you).
- **Map:** one of 8 (`MAPS`); **rival:** Captain Drift, Admiral Tide or Queen Undertow (`RIVALS`).
- Units: design pixels (1280 x 720), seconds, troops. Note: the `World.send` comment says "fewer than 2 troops" but the code only needs floor(troops x fraction) of 1 or more.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | "Defeated" panel with "holds the islands", tap = same map again with a freshly seeded rival; progress is unchanged |
| Restart mid-run | No restart control. Pause then resume only; leaving the page loses the match (nothing is saved mid-match) |
| Tab hidden or ad playing | Hidden tab pauses only while playing and the clock stops; ad: game paused and muted, then the next map card waits for a tap |
| Ad fails to load | `RunBreaks` swallows the error and returns false; the next map card loads |
| Storage blocked or save corrupt | Blocked: memory fallback. A non-number save falls back to 0; an out-of-range number is clamped to a real map (`clampMap`) |
| Resize or rotate | Layout recomputed from the view width; world unaffected; the teach demo restarts on resize while it is active; upright touch device pauses |
| Double tap or key mash | Each send takes a fraction of the current troops, so two quick sends send 50% then 25% of the start; there is no cooldown. A send of under 1 troop does nothing and gives no feedback. On panels the first tap sets "busy" and later taps are ignored |
| Soft-lock possible? | Not found: the match always ends at 240 s (a stalemate resolves on troops). Map 5 has two self-bridges (a town linked to itself, zero length); the player cannot send to the town they selected, and the AI cannot pick it, so it is harmless as built |

### 6.3 Success measures

All are proposed targets (not yet measured). The Stage 3 lines are from [game-quality-framework.md](../game-quality-framework.md).

| Measure | Pass line | How measured |
|---|---|---|
| Start unaided | 4 of 5 cold testers make a first send within 30 s of the map card, no help | Silent recording; `?playtest=1` once wired in (`packages/core/src/playtest.ts`; only five other games call `attachPlaytest` today) |
| First capture | 4 of 5 testers capture a town within 60 s of play | Stopwatch in the cold playtest |
| Win map 1 | 3 of 5 testers win map 1 within 3 tries | Same |
| Second match | 3 of 5 testers start a second match | Same |
| Median session | 8 minutes or more | Same; portal dashboard after launch |
| Bots | Each map winnable; difficulty order holds | `src/sim/world.test.ts` from PowerShell |

### 6.4 Status, risks and open questions

Doc type: as-built, 2026-11-27, commit e9c712f. The status log's old claim of no thumbnail still holds for `store/`, but covers do exist under `release/itch-covers/`.

| Risk or question | Test that would answer it |
|---|---|
| Touch players cannot change the send percentage but the HUD shows "(1/2/3)" | Cold playtest on a phone: how many look for a way to change it |
| The first demo send fails to capture if made within 3.6 s of the start (5 troops against 6) and gives no "attack failed" message | Run map 1 on a fresh save and follow the ghost hand at once |
| Map 5 contains two zero-length self-bridges (R3 to R3 and R4 to R4) from the mirroring code (`build`, `src/sim/maps.ts`) | Unit test: no bridge joins a town to itself |
| Possible dominant strategy (expand first, then 100% sends); combat has no randomness or defender bonus | Bot variants against each rival on all 8 maps |
| A 240 s tie goes to the player, and a timeout win reads the same as an elimination | Self-play: let a match time out and read the panel |
| Difficulty rises in only two rival steps over 8 maps; 240 s and squad speed untuned | Cold playtest, attempts per map |
| No keyboard way to play; no map picker; after map 8 you always return to map 8 | Cold playtest question: "what would you do next?" |
| No store thumbnail or screenshots | Run `?thumbnail` equivalent or add one; thumbnail test with 5 people |
| Synthesised audio against recorded-audio rules on some portals | Read each target portal's rule before submission |
| Whether a person finds a 2 to 4 minute match fun with no meta | Cold playtest, 5 people |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook is verb-led and names the twist (drag troops along bridges, rival with a personality) |
| 0.2 | 1 | Landscape and the 240 s cap are stated, but target session length and real device mix are not known yet |
| 0.3 | 1 | Names Galcon and Mushroom Wars style games from general knowledge and says no hook check exists |
| 1.1 | 2 | Six-step table with timings (0.9 to 3.2 s travel, 45 s refill, 240 s cap), feedback and rewards |
| 1.2 | 1 | Gives AI-only evidence and admits no hand playtest; fun without meta untested with a named test |
| 1.3 | 1 | Names the choices and the rules that shape them, but states the best strategy is not known and a dominant opening is untested |
| 1.4 | 2 | 1.4 table covers step rate, growth, cap, speed, send sizes, hit area, shake and the lack of undo and hit-stop |
| 1.5 | 1 | Map and rival tables have real numbers, but no human curve and difficulty rises in two steps only |
| 2.1 | 1 | Table filled with estimates; no measured match lengths |
| 2.2 | 1 | 32 minute upper bound derived; real session length and runs per session not known yet |
| 2.3 | 2 | 2.3 table with triggers and intervals, including the earliest first capture |
| 2.4 | 2 | Cadence, who triggers it, post-ad tap, failure behaviour and the no-ad driver |
| 3.1 | 2 | 2.9 s load, SDK wait, derived 5.2 s earliest capture, the failing demo send, and what teaches the game |
| 3.2 | 2 | Two wireframes from the UI code, priority list, sizes and the unexplained timeout win |
| 3.3 | 2 | Table with done and not done, including touch-only 50% sends, no keyboard play and partial reduced motion |
| 3.4 | 1 | Table complete, but iframe results not rerun and the mute target is missing from the display-test hook |
| 4.1 | 2 | Brief, hex colours, fonts and the reasoning for ownership colour plus shape |
| 4.2 | 2 | Per-action feedback table, audio sources, preset values, silent rival moves and the Playgama caveat |
| 4.3 | 1 | Admits no shareable-moment features and no store folder; covers listed but untested |
| 5.1 | 2 | Says why no physics, which core parts, and why determinism serves the AI tests and not the live game |
| 5.2 | 1 | Load and idle-frame figures cited but pre 26 Nov and idle only; no memory figure |
| 5.3 | 1 | In, next and planned items with reasons, but reasons for the planned items are thin |
| 5.4 | 2 | Table covers pause, ad calls, save key and type, blocked storage and rating gap |
| 6.1 | 2 | Glossary defines town, bridge, squad, capture, cap, strength and units; no banned words in prose |
| 6.2 | 2 | Eight situations with real behaviour including silent failed sends and the self-bridge case |
| 6.3 | 1 | Pass lines are proposed only; `?playtest=1` is not wired into this game |
| 6.4 | 2 | As-built, date, a note on the status log, each risk paired with a test |

**Total:** 42 of 54 (78%). **Result:** pass. **Gaps to close:** Doc: 0.2, 0.3, 1.2, 1.3, 1.5, 2.1, 2.2, 3.4, 4.3, 5.2, 5.3, 6.3 are 1 because no player, hook check or in-match measurement exists (run the cold playtest with `?playtest=1`, hook check, bot strategy tests, iframe test and a map 7 frame trace, then update). Game: (1) add a touch control for send percentage (or hide "(1/2/3)" on touch) and a keyboard way to play; (2) make the first demo send succeed or explain a failed attack, and remove the two self-bridges on map 5; (3) explain timeout wins on the result panel, add a map picker, and add a store thumbnail.
