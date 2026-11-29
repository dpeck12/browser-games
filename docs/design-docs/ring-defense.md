# Ring Keep design doc

- **Folder:** `games/ring-defense`
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/ring-defense.md](../games/ring-defense.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game. Every statement about balance below comes from a bot in the unit tests, not from a person. Where this doc and the status log disagree, the code wins; the differences are listed in 6.4.

## 0. Concept

- **Hook (one sentence, verb-led):** Spin a ring of six tower slots with one finger so the right tower faces each wave marching on your keep.
- **Audience and session:** Players of tower defence and light strategy on portals, on phone or desktop, in landscape (`orientation: "landscape"` in `src/main.ts`, `"any"` only for the GamePix build). Designed runs: a 5-wave quick run and a 10-wave full run (`src/map.ts`); how long either takes a person is not known yet (test: `?playtest=1` sessions, see 6.3). Played in a portal iframe or on itch.io. The audience is a desk assumption from [research-portals.md](../research-portals.md), not data.
- **Nearest live games and the difference:** Tower Archer (CrazyGames, 3D, you rotate the camera to shoot from several directions), Magic Merge: Tower Defense 3D (merge and drag towers, drag to rotate the camera), Turret Defense (fixed turrets). Ring Keep rotates the towers, not the camera, in 2D, with towers you choose and a fixed keep. Hook check: [research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md), section "Ring Keep": "clear difference", no hook task.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

Times below are derived from the constants in `src/sim/battle.ts` and `src/map.ts`, not measured with a stopwatch.

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Read | Looks at the "Next wave" list (counts per enemy type, coloured dots) and the pulsing lane arrows at the arena edge | Arrows in the enemy's colour pointing inward at each lane; text such as "6 grunts" | Build phase has no timer | Knows where to aim |
| Aim | Drags anywhere (or holds A/D or the arrow keys) to spin the ring | Tower arcs (translucent wedges in each tower's colour) sweep round the keep | The ring follows the pointer within one 60 Hz step (16.7 ms); keys turn it at 3.6 rad/s | Arcs cover the lane |
| Start | Taps "Start wave" (or Space/Enter) | "Wave N" banner for 1.4 s, a whoosh, 0.15 shake | 1 tap | Enemies spawn from 0.5 s |
| Hold | Keeps the ring turned toward the thickest group while enemies walk in | Beams, splash rings, white flash on a hit enemy, particle burst and a floating "+6" on a kill, short pop sound (max one per 90 ms) | Wave 1 spawns over 10 s (6 grunts, 1.9 s apart, from 0.5 s); first cannon shot at about 1.6 s, first kill at about 2.7 s (grunt 32 hp, cannon 30 damage, 1.1 s reload) | Gold per kill (grunt 6) |
| Clear | The last enemy dies | "Wave cleared +25g" banner, coin sound, run saved | Wave 1 bonus is 25 gold (`waveBonus`) | Gold to spend |
| Spend | Taps an empty slot, picks a tower; or taps a standing tower to upgrade it | Selected slot ring pulses; build sound (Kenney sample) | 2 taps per tower, 1 per upgrade | A stronger ring |

### 1.2 Why one loop is fun on its own

The bet is that the aim-and-hold step is worth repeating with nothing wrapped around it: the player has no control over where enemies walk, only over which towers face them, so every wave poses the question "which side next". Evidence so far is machine only: `src/map.test.ts` and `src/maps.test.ts` prove that a bot which builds but never spins loses Crossroads and Switchback, and that a bot that spins toward the most enemies wins both with 5 or more keep left. That shows spinning is required; it does not show it is enjoyable. Not known yet whether a person finds it fun. Test: 5 cold players on the quick run with `?playtest=1`, count how many start a second run (pass line in 6.3).

### 1.3 Choices and risk versus reward

- **Which tower in which slot.** Six slots, five tower kinds (table below), one gold pool. A new tower costs 40 to 80 gold; an upgrade costs `round(cost x 0.75 x level)` and adds 50% of base damage per level up to level 3 (`TUNING.upgrade`). Spending on a new tower widens coverage; spending on an upgrade deepens it.
- **Where to point the ring.** The ring turns in every phase, including between waves, so a player can pre-aim at the lanes shown by the arrows. The risk is a wave that opens on one lane and swings to the opposite side (most Switchback waves from wave 3 on use lanes 180 degrees apart, such as lanes 0 and 2 or 1 and 3).
- **When to use the one reward.** "+100 gold" once per run, between waves, free on itch.io (no ads there).
- **Best strategy known:** the test bot (`BOT_BUILD_ORDER` in `src/sim/bot.ts`) builds frost, cannon, mortar, mortar, pulse in slots 1 to 5, upgrades whenever it can, and re-aims every step by trying every 5 degrees of rotation. Status log: several other build orders were tried and only some survived Crossroads. It is not the only way: the bot wins with a margin (5 or more keep, `map.test.ts`), so there is slack, but how much slack a human has is not known yet. No dominant strategy has been proven or ruled out; see 6.4.

| Tower | Cost | Damage | Reload (s) | Range | Half-arc (rad) | Extra | Source |
|---|---|---|---|---|---|---|---|
| Cannon | 50 | 30 | 1.1 | 230 | 0.6 | splash 40 px | `TUNING.towers` in `src/sim/battle.ts` |
| Frost | 40 | 6 | 0.35 | 210 | 0.75 | slows target to 45% speed for 1.3 s | same |
| Bolt | 70 | 16 | 0.75 | 250 | 0.5 | chains to 3 enemies within 80 px | same |
| Mortar | 80 | 55 | 2.4 | 340 | 0.4 | splash 70 px | same |
| Pulse | 60 | 11 | 0.9 | 165 | 1.0 | hits everything in its arc | same |

Armour subtracts from each hit (minimum 1 damage). Against a brute (armour 5) a Frost hit does 1, a Pulse hit 6, a Bolt hit 11, a Cannon hit 25, a Mortar hit 50 (calculated from `hit()` in `battle.ts`).

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Simulation step | fixed 1/60 s, up to 10 steps per frame | `FixedStep(1/60, 10)` in `src/play.ts` |
| Input to ring movement | pointer read once per frame, drained at most 0.3 rad per step (18 rad/s) | `TUNING.maxTurnPerStep`, `pendingTurn` in `src/play.ts` |
| Drag starts after | 12 design px of travel; ignored within 40 px of the keep centre | `DRAG_THRESHOLD`, `trackDrag` in `src/play.ts` |
| Keyboard spin | 3.6 rad/s (A/D, arrows) | `TUNING.keySpin` |
| Slot tap radius | 48 design px (nearest slot wins) | `tapField` in `src/play.ts` |
| Shake | max offset 10 px, no rotation, decay 2.2 per second; adds: wave start 0.15, brute kill 0.2, leak 0.35 (brute leak 0.6) | `new Shake(10, 0, 2.2)` in `src/play.ts` |
| Hit stop | 0.05 s on a brute kill, 0.06 s on a leak | `juiceEffects` in `src/play.ts` |
| Hit flash on enemy | 0.09 s white | `HIT_FLASH` in `src/render.ts` |
| Shot, pop and leak sound spacing | 80, 90 and 250 ms minimum | `SOUND_GAP_MS` in `src/feel.ts` |
| Particle and floating-text caps | 260 particles, 14 floaters, 0.7 s life | `Particles(260)`, `FLOATERS` in `src/play.ts` |
| Speed | 1x or 2x button, build and wave phases | `speedBtn` in `src/play.ts` |
| Input buffer, coyote time | none (no timing-critical input) | not applicable |

Input latency from touch to ring movement has not been measured end to end. Test: 240 fps camera on a phone, or the `scripts/frame-rate.test.ts` approach extended to drag input.

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Crossroads waves 1 to 3 | One lane (6 grunts), then two lanes, then runners join | `MAP.waves` in `src/map.ts` |
| Crossroads wave 4 | First brutes (armour 5, 3 keep damage) | same |
| Crossroads wave 5 | Three lanes at once; first armoured enemies. The quick run ends here | same, `QUICK_WAVES = 5` |
| Crossroads wave 6 | Splitters (leave two half-hp runners when shot) | same |
| Crossroads waves 7 to 10 | Pincer (24 runners from opposite sides), four-lane wave, brute march, and a six-group siege | same |
| Hit points | Every enemy gets +26% of base hit points per wave number (Endless +14%) | `TUNING.hpPerWave`, `MAP_ENDLESS.hpPerWave` |
| Switchback | 12 waves, five lanes (10, 100, 190, 280, 145 degrees); at least four waves send opposite sides at once | `MAP_SWITCHBACK`, `maps.test.ts` |
| Endless | No last wave; budget 14 + 10 per wave; runners from wave 2, brutes and splitters from wave 4, armoured from wave 6; 5 groups at most | `endlessWave` in `src/map.ts` |
| Run variants | After a player's first run, a seed from `SAFE_SEEDS` shuffles lanes and swaps neighbouring middle waves; each listed seed is proved winnable by the bot with 5 or more keep left | `variantOf`, `SAFE_SEEDS` in `src/map.ts` |

Enemy stats (`TUNING.enemies` in `src/sim/battle.ts`), before the per-wave hit point growth:

| Enemy | Hit points | Speed (units/s) | Armour | Keep damage | Bounty | Radius |
|---|---|---|---|---|---|---|
| Grunt (red) | 32 | 36 | 0 | 1 | 6 | 11 |
| Runner (gold) | 15 | 68 | 0 | 1 | 4 | 8 |
| Brute (cyan glow, inner ring) | 120 | 22 | 5 | 3 | 15 | 16 |
| Armored (metal, plate ring) | 50 | 28 | 6 | 2 | 12 | 13 |
| Splitter (bone, seam) | 40 | 30 | 0 | 1 | 8 | 13 |

What stops one strategy working for ever: lanes change from wave to wave, armoured and splitter enemies punish a ring built only for swarms (Pulse does 5 damage to armour 6, Frost does 1), and Endless grows without a cap. Difficulty curve test: `src/ramp.test.ts`, reported in [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md): total enemy hit points per wave never dip, steps of x1.06 to x1.6 from wave 5, an expert bot wins Crossroads and Switchback with 5 or more keep left, a novice bot (looks twice a second, half-speed turns, no upgrades) never wins and never loses more than 12 of 20 keep in one wave. Whether the curve feels fair to a person is not known yet.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

Wall-clock times are not known yet (no person has timed a run). The unlock order is exact:

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Quick run (5 waves) shown first to a new player; one cannon on the ring; 60 gold to spend on a second tower (cannon 50, frost 40); the first-build ghost hand | New save: `wins + losses === 0` in `showTitle` |
| Minute 5 | Probably the end of the quick run or the middle of the full run (not known yet): up to 4 or 5 towers, upgrades to level 2 or 3, armoured enemies from wave 5 | Gold from kills and wave bonuses |
| Minute 15 | Not known yet. By design, after a full Crossroads win the "Map" button appears and cycles Crossroads, Switchback and Endless; run variants apply from the second run | `otherMapsOpen` in `src/map.ts` (a full Crossroads win, or best wave of 10 or more); the quick run does not count |

Test that would settle the minute marks: log `?playtest=1` runs and read `runs[].durationMs` with `scripts/playtest-summary.mjs`.

### 2.2 Playtime and replay

- **First session:** not known yet. The shortest designed win is the quick run: 5 waves of the same seeds as Crossroads; `map.test.ts` asserts it takes fewer than 60% of the simulation steps of the full run.
- **Runs per session, hours to see everything:** not known yet. Content to see: 3 maps, 5 tower kinds, 5 enemy kinds, 3 upgrade levels.
- **Replay drivers:** run variants (lane shuffle) from the second run; Switchback and Endless after one full Crossroads win; a best wave per map saved in `bestByMap`; the end screen's progress bar (`src/goal.ts`): "Unlock new maps: best run N / 10 waves" until maps open, then "New best: wave N" or "Wave N / best M" in Endless.
- **Not present:** daily map, stars, new towers beyond five, new maps beyond three.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Gold, particle burst and floating "+N" (grunt 6, runner 4, brute 15, armored 12, splitter 8) | Each kill | Several per second in later waves |
| Wave bonus `20 + 5 x wave number` gold, banner and coin sound | Wave cleared | Per wave (25 gold after wave 1, 70 after wave 10) |
| Tower upgrade sound and a stronger tower | Player taps a tower with enough gold | Per build phase |
| Win or defeat sound and end screen with progress bar | Last wave cleared or keep at 0 | Per run |
| New maps open | One full Crossroads win | Once |
| +100 gold | Reward button, once per run | Once per run |

Short-term hits (kills, waves) are frequent; the long-term goal is the full-run win and then the other maps. The long-term goal is shown on the end screen only, not during play.

### 2.4 Monetisation

- **Where ads sit:** `playBreak()` on the Play tap (GameDistribution pre-roll, no-op elsewhere); `commercialBreak()` on the win or defeat screen buttons ("Play again", "Try again" and "Title"); `rewardedBreak()` for "+100 gold". All in `src/play.ts`.
- **Who triggers them:** the player, by tapping those buttons. No ad appears during a wave or on resume from pause.
- **Not in the first minute:** `playBreak` is the only ad before play and only resolves true on portals that run one. A failed or absent ad never blocks: `play()` falls through to `beginPlay()`.
- **After an ad:** a separate "Tap to begin" appears only if an ad really ran (`adShown`), so portals that require a tap after an ad get one and itch.io does not.
- **Rewarded:** optional, once per run, between waves only, free where `portal.hasAds` is false. The reward gives gold, which has no sink once all six slots are full and at level 3 (see 6.4).
- No purchases.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 3.0 s to the first drawn screen on a simulated low-end phone (iPhone 15 landscape, CPU slowed 4x, 4 Mbit/s, 70 ms latency), from [display-test-perf.md](../display-test-perf.md) (`e2e/perf.spec.ts`, 2026-11-25). First input is then one tap on the quick-run button, then one tap on "Start wave". First reward: about 2.7 s after Start wave (first kill, derived in 1.1).
- What teaches the game (no wall of text): the title says the goal in three lines ("Enemies march on your keep. Spin the ring to aim the towers. Survive every wave."); a ghost hand (`TeachOverlay` key `first-build`, `src/play.ts`) taps the glowing empty slot and then the first tower button until the player builds one, with a Skip button; a pulsing hint "Drag anywhere to spin the ring  ·  A / D" shows during wave 1 and 2 until the player has spun once. The first-build teach flag is saved (`taught`). Nothing teaches that tapping a standing tower upgrades it: the only cue is the label "Lv 1 · next 38g" under each tower in the build phase. This is a gap (6.4).

### 3.2 Screens and hierarchy

Screens: title (map button, run buttons, Continue), tap-to-begin hint (after an ad), build phase, wave phase, paused, end of run (won or lost). The play area is 1280 x 720 design px and widens sideways on wider screens (`fit: "expand"`); the field is a circle centred at (width / 2, 366) with the spawn radius scaled to 338 px.

```
Play screen, build phase (1280 x 720 design px; widens sideways)
+----------------------------------------------------------------------------------+
|+----------------+            [  "Wave cleared  +35g"  banner, 1.4 s  ]  [mute][||]|
|| Wave 4/10      |                                                            88x88 each
|| Gold 85        |                    .  .  .  . lane arrow (pulsing)               |
|| Keep 20/20     |               .                          .                       |
|| [=========   ] |             .      (T)--.        (T)       .      Tap an empty     |
|| Next wave      |            .      /    ring r=100  \        .     slot to build    |
||  o 2 brutes    |           .     (T)     [KEEP]      (T)      .                    |
||  o 8 grunts    |            .      \               /        .     +--------------+ |
|+----------------+             .       (+)---------(T)       .      | Cannon  Frost |  <- only after
|                                 .   lane arrow (pulsing)  .        |  50G     40G  |     a slot is
|                                   .  .  .  .  .  .  .  .           | Bolt   Mortar |     selected
|                                                                     |  70G     80G  |
|  Tower slots: (T) tower, (+) empty;  Lv/next-cost label outside     | Pulse         |
|  the ring under each standing tower                                 |  60G          |
|                                                                     +--------------+ |
|                                                          [ +100 gold (video icon) ] |
|  [ 1x ]       "Tap the glowing slot, then pick a tower"  [   Start wave   270x100 ] |
+----------------------------------------------------------------------------------+
Wave phase: same, but the "Next wave" list, tower buttons, Reward and Start are hidden;
side hint reads "Drag to spin the ring"; the speed and pause buttons stay.
```

```
End-of-run screen (overlay over the dimmed field; panel 700 px wide, top at y 28)
+----------------------------------------------------------------------------------+
|                    +----------------------------------------+                     |
|                    |             THE KEEP FELL              |   <- title 88 px    |
|                    |   Reached wave 7 of 10                 |   (won: "KEEP HELD!"|
|                    | [=====-----] Unlock new maps: best 6/10|    and keep left)   |
|                    |        [      Try again       ]  560x96|                     |
|                    |        [        Title         ]  560x88|        [Rate]       |
|                    +----------------------------------------+        [More games] |
|  [mute]  stays drawn above the overlay                                (itch only, |
|                                                                        if width    |
|                                                                        allows)     |
+----------------------------------------------------------------------------------+
```

What the player must read, in priority order: (1) where the next wave comes from (lane arrows and the "Next wave" list), (2) which way each tower arc points, (3) keep hit points (bar and "Keep 20/20"), (4) gold and the cost on each tower button, (5) wave number. Text sizes in `src/play.ts`: wave and gold 30 px, keep 24 px, "Next wave" list 24 px, level labels 24 px, floating gold 26 px, side hint 24 px. The design system minimum is 31 design px ([design-system.md](../design-system.md)), so the HUD text is under the minimum; this is a known gap. Button hit areas are 88 px or more (`TAP = 88`); tower pick buttons are 131 x 88.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Towers differ by shape (square, diamond, triangle, round with barrel, hexagon). Brute, armoured and splitter enemies have a ring, a plate ring and a seam. The wave list names each enemy in words | Grunt (red) and runner (gold) differ only by colour and size (radius 11 vs 8). No colour-blind palette option, not simulated |
| Text size | Overlay titles and buttons use the theme scale (button 40, body 32) | HUD text is 24 to 30 px, under the 31 px design-system minimum. No text scale setting |
| Controls | Touch or mouse drag, or A/D and arrow keys; Space/Enter starts a wave; Esc/P pauses | No remapping. No way to play without a pointer or those keys. Dragging needs continuous contact |
| Audio cues | Leaks and kills also have a visual twin (red keep flash, floating gold) | Wave start and wave clear have banners. No subtitles. Mute button and `M` key only, no separate music volume |
| Motion | Shake max 10 px with no rotation, hit stop under 0.1 s | No reduced-motion setting and no `prefers-reduced-motion` check in this game (Pebble Colony has one) |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Drag anywhere to spin; tap slots, tower buttons and Start | Landscape: on a touch device held upright `Game` shows a rotate notice and sets `blocked`, which pauses play (`this.game.blocked`). The GamePix build allows `"any"`, so portrait there is the same 1280-wide design scaled down (not checked). The canvas is inset by the safe area (`readInsets` in `packages/core/src/safe-area.ts`); the status log says safe areas were not done, but the shared `Game` now handles them. Not tested on a real notched phone |
| Desktop | Mouse drag, A/D or arrow keys to spin, Space or Enter to start a wave, 1/2 speed by button, Esc or P to pause, M to mute | Wider windows show more field sideways (`fit: "expand"`) and the side panel moves to the right edge |
| Portal iframe | Same as desktop | Footer strip with a privacy line sits under the canvas (`index.html`). Behaviour at the smallest portal iframe sizes: not known yet; the e2e display tests ran on `iphone-15-landscape` only (see `docs/display-test-findings.md`) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy): forest, heroic, dark, medium (`scripts/design/briefs.mjs`, applied to `src/theme.ts`). Deep green ground (`bg #00270d`, `surface #103a1c`), orange primary, cyan accent, fonts Oswald (display) and Nunito (body), outline 4 px, radius 16 px. A stone keep sits in the middle, a grey band is the ring, wooden lane strips lead in. The palette rule that supports the mechanic: enemies use the hazard red and cool or pale materials, towers use warm and bright ones, so the two sets never share a hue (comment in `src/render.ts`). Tower arcs are drawn as wedges in the tower's colour because the arc is the thing the player is aiming.

**Art direction: Pixel (#269, restyled 29 Nov 2026, [art-directions.md](../art-directions.md)).** This replaces the forest and Oswald look described above. The brief is now desert, heroic, dark, medium energy with `art: "pixel"` (`scripts/design/briefs.mjs`), which moves the ground from deep green (`#00270d`) to dark brown (`bg #2d1b00`, `surface #432b01`) with a blue primary (`#55c4fe`) and fixes the dark-green clash with Hold Still. Fonts are Press Start 2P (display) and Nunito 600 (body), 28 KB (Oswald files removed); radius 0, outline 4, lip 4, hard shadow 4, 4-unit grid. `src/render.ts` draws everything on the grid with the core pixel helpers: the field and ring band are stepped discs and rings, lanes are runs of squares, the keep, enemies and tower icons are stepped discs, diamonds and rasterised polygons with a one-pixel outline, shots are square-step lines, and the tower arcs are a coarse fan of straight segments (an arc would be a curve). Two layers of stepped columns stand behind the field. In `src/play.ts` the status bar, buttons and pause icon are square and snapped, the tower pick buttons use Nunito 24 (Press Start 2P does not fit "Cannon" in 131 units) and the core `Button` now steps its label down, then switches to Nunito, when a label is wider than the button (title screen "Quick run · 5 waves"). Layout, 88-unit tap targets, the sim, bot and first-minute flow are untouched. Critique 29 Nov (self-scored): hierarchy 2, depth 2, cohesion 2, thumbnail 2, total 8 of 12. Known: the tutorial Skip button overlaps the Wave Cleared banner at the phone size (existing layout).

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Tower fires | Beam or ring in the tower's colour for 0.22 s; cannon and mortar draw a splash disc; cannon dust | Synth click at pitch 0.55 to 0.65, volume 0.5, throttled to one per 80 ms |
| Enemy killed | Particle burst (6, brute 14), floating "+gold", expanding ring; brute adds 0.2 shake and 0.05 s hit stop | Synth "hit", volume 0.45, one per 90 ms |
| Enemy reaches keep | Red flash on the keep (0.35 s), 10 red particles, 0.35 shake (brute 0.6), 0.06 s hit stop | Synth "explode", volume 0.5, one per 250 ms |
| Wave start | "Wave N" banner 1.4 s, 0.15 shake | Synth "whoosh", volume 0.8 |
| Wave cleared | "Wave cleared +Ng" banner | Synth "coin", volume 0.5 |
| Build or upgrade | Selection ring, ghost hand (first time) | Kenney samples `build.ogg`, `upgrade.ogg` (synth click or coin if the file did not load) |
| Win or defeat | End panel | Kenney `win.ogg` or `lose.ogg` |
| Music | none visible | Generated loop, `ringKeep` preset (A phrygian, 112 bpm, drums join as energy rises), on during build and wave phases |

Audio sources and licences: four Kenney Interface Sounds samples in `public/sfx/` (CC0 per the status log; [audit-2026-11-25.md](../audit-2026-11-25.md) item R3 says there is no credits file to verify this); synth effects from `GameAudio`; music generated from music-theory rules in `packages/core/src/music-presets.ts`, "written from music-theory rules, not by ear" and not yet approved by a listener. Fonts Oswald and Nunito, SIL OFL (licence files in `public/fonts/`). Loudness has not been measured. Silent on purpose: the title and the paused screen (music is off outside build and wave).

### 4.3 Shareable moments

- A mid-spin ring with arcs sweeping across a column of enemies; a mortar blast on a clump; a splitter bursting into two runners at the edge of the ring; a late siege wave with many lanes arrowed.
- Assets that exist: `release/itch-covers/ring-keep-cover-630x500.png`, `release/itch-gif-covers/ring-keep-cover-630x500.gif`, and preview videos `release/preview-videos/webm/ring-defense-16x9-1280x720.webm`, `-1x1-1080x1080.webm`, `-2x3-1080x1620.webm`. What those files show was not checked for this doc.
- There is no share button or share text in the game.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS 2D `Graphics` only (no sprites), through `@bg/core`: `Game`, `Scene`, `FixedStep`, `Shake`, `HitStop`, `Particles`, `Button`, `MuteButton`, `MusicBed`, `TeachOverlay`, `EndPanel`, `Rng`, `SafeStorage`. No physics engine: the simulation (`src/sim/battle.ts`) is plain functions over a state object, with polar positions (angle and distance from the keep). Deterministic: fixed 60 Hz step, a seeded `Rng` per wave from `hashSeed("<map id>:<wave index>")`, and lane jitter of plus or minus 0.07 rad. This matters because the bot tests, `SAFE_SEEDS` and a saved run's Continue all rely on a wave replaying exactly. The sim is separate from rendering so the tests run without a browser.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 3.0 s to first drawn screen (CPU 4x slow, 4 Mbit/s, 70 ms); the slowest of 16 games | `e2e/perf-report.mjs`, [display-test-perf.md](../display-test-perf.md), 2026-11-25 |
| Frame rate | not set in the repo (the sim steps at 60 Hz) | Idle first screen: median 16.7 ms, p95 33.4 ms on the same setup. In-wave frame time with 40 or more enemies: not known yet | same; test needed: record frame time during Crossroads wave 10 and a late Endless wave |
| Bundle size | 1.5 MB gzip per build | 257.6 KB gzip (845.7 KB raw, 6 files), about 17% of the budget; 270 KB transferred in the display test | `npm run perf:bundle`, [performance.md](../performance.md), 2026-11-25 |
| Memory | not set | not known yet | test: Chrome heap snapshot after 10 Endless waves |
| Worst-case entities | not set | Crossroads wave 10: 38 enemies from the authored groups, plus up to 6 runners from splitters. Particles capped at 260, floaters at 14. Endless has no cap on enemies per wave (budget 14 + 10 per wave) | derived from `src/map.ts` and `src/play.ts`; no measurement |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Ring of 6 slots, 5 towers, 3 upgrade levels, 5 enemy kinds | In | The core of the hook |
| 3 maps (Crossroads, Switchback, Endless), 5-wave quick run, run variants | In | Replay without new art |
| Saves: run at each build phase, records, taught flag | In | Portals need Continue after a closed tab |
| Reward ad (+100 gold) | In | Only ad that helps a stuck player |
| Music and Kenney samples | In (status log says no music; the code has `MusicBed`) | Added after the log was written |
| Hand tuning on a phone | Not done | Needs a person with a phone |
| Selling or moving a tower | Not built | No sink for late gold (6.4) |
| More towers, more maps, stars, daily map | Not built | Only after real players; the status log lists "Content after the prototype" |
| Share button | Not built | No evidence anyone wants it |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | `visibilitychange` to hidden pauses in build or wave (`onVisibility`); `game.blocked` (portrait on a phone) pauses; an ad sets `game.paused` and mutes audio through `createPortal` callbacks in `src/main.ts`. Resume is a tap on "Resume", with no ad |
| Ad calls | `playBreak` on Play; `commercialBreak` on end-screen buttons; `rewardedBreak` for +100 gold; `gameplayStart` after the tap, `gameplayStop` on pause and end. No ads mid-wave |
| Saved data (keys, contents) | Through `game.storage`, namespace `ring-keep`: `progress-v1` holds wins, losses, best wave, `winsByMap`, `bestByMap`, map choice, the run in progress (wave, gold, keep, ring angle, towers, levels, gold spent, reward used, quick flag, map id, seed), a log of the last 100 runs, and the `taught` flag; `taught:first-build` is the ghost-hand flag. The mute setting is saved by `GameAudio` (key not checked). On CrazyGames saves go through the portal's data module |
| Storage blocked | `SafeStorage` falls back to memory for the session: play works, Continue and records are lost on reload, with no message to the player |
| Age rating | Not known yet. Content: cartoon circles shot by towers, no text chat, no user content, no purchases. Test: fill in each portal's age questionnaire when uploading |

## 6. Document quality

### 6.1 Glossary and exact names

- **Keep:** the central stone circle, 20 hit points (`keepHp`), radius 44 sim units.
- **Ring:** the band of 6 slots at radius 112 sim units; turning it rotates every slot together. Slot i faces `ring + i x 60 degrees`.
- **Slot:** one of 6 places for a tower. Slot 0 starts with a cannon.
- **Arc and half-arc:** a tower hits enemies within plus or minus its half-arc (radians) of the direction its slot faces, within its range from the slot, so the total cone is twice the figure in the table.
- **Sim unit:** one unit of the simulation; the view scales 380 sim units (the spawn radius) to 338 design px, a factor of about 0.89.
- **Design px:** the 1280 x 720 layout units.
- **Lane:** a fixed direction in degrees (0 = right, 90 = down) enemies walk straight in from; `laneJitter` is plus or minus 0.07 rad.
- **Group:** a run of one enemy kind down one lane (`kind`, `count`, `lane`, `at`, `gap`).
- **Wave:** a list of groups; `wave` in the state is a 0-based index, the screen shows index + 1.
- **Build phase and wave phase:** `phase` is `build`, `wave`, `won` or `lost`. The world freezes in build; the ring still turns.
- **Quick run:** the first 5 waves of Crossroads, same seeds (`MAP_QUICK`).
- **Variant and seed:** a per-run shuffle of lanes and wave order (`variantOf`); seed 0 is the authored map.
- **Armour:** damage taken per hit is `max(1, damage - armour)`.
- **Leak:** an enemy reaching the keep: it costs keep hit points, pays no gold, and a leaking splitter does not split.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Keep at 0: phase `lost`, `gameplayStop`, run recorded and the saved run cleared, end screen "The keep fell" with "Reached wave N of M". "Try again" starts a new run after the commercial break |
| Restart mid-run | Pause then "Quit to title": the saved run is the state at the start of the current build phase (plus builds made since), so a wave in progress is lost and replayed from its start with the keep and gold of that moment. Starting a new run from the title (`play(true, ...)`) replaces the saved run with no confirmation |
| Tab hidden or ad playing | Hidden tab: pauses in build or wave. Ad: whole game paused and muted; after an ad that ran, a "Tap to begin" is required |
| Ad fails to load | `playBreak`, `commercialBreak` and `rewardedBreak` resolving false never block: play starts. A failed reward gives no gold ("Tap to continue" where ads exist) |
| Storage blocked or save corrupt | Blocked: memory only, no warning. Corrupt or wrong-shaped: `validRun` drops the run (checks slot count, tower kinds, level range, keep above 0) and the other fields fall back to zero; an unknown map id falls back to Crossroads (`mapOf`) |
| Resize or rotate | `resize()` re-lays out HUD and field. Upright phone: rotate notice and pause. Mid-drag resize: not tested |
| Double tap or key mash | Tapping a standing tower upgrades it on the first tap and again on a second tap if gold allows, with no confirm. Start wave twice: second press ignored (`beginWave` needs `build` mode). Tower buttons only work with a slot selected |
| Soft-lock possible? | None found. With all slots full and at level 3 gold has no use, but play continues. A player with 0 gold and no affordable tower can still start the wave and spin. The reward button is gone after one use |

### 6.3 Success measures

These are the shared Stage 3 lines from [game-quality-framework.md](../game-quality-framework.md); no Ring Keep-specific number has been set yet.

| Measure | Pass line | How measured |
|---|---|---|
| Cold start | 4 of 5 testers start playing without help; the first tower is built in the first run | `?playtest=1` log (`attachPlaytest("ring-defense")`, itch and local builds only); the `taught` flag |
| Second run | 3 of 5 testers play a second run | `runCount` in the playtest summary (`scripts/playtest-summary.mjs`) |
| Session length | Median 8 minutes or more | `sessionMs` and `playMs` in the same summary; itch analytics after launch |
| Time to first fun moment | Under 10 s | `firstInputMs` plus the derived 2.7 s to first kill |
| Phone test | No layout break, no accidental scroll or zoom | Real phone in landscape; not done |

### 6.4 Status, risks and open questions

Status: as-built, 2026-11-27, commit e9c712f. `npx vitest run games/ring-defense` (with three other games) passed 223 tests in 22 files on 2026-11-27. Nothing has been hand-played by anyone but the author.

Differences from the status log: the log says `hpPerWave` 0.3 in one place and 0.26 in another (code: 0.26); it says "Out: music" (code has a generated music bed); it says safe-area insets are not done (the shared `Game` now insets the canvas); it lists the reward as once per map (code: once per run, `rewardUsed` resets in `initialState`); it describes 3 towers with 3 levels in "Prototype scope" (code: 5 towers).

| Risk or question | Test that would answer it |
|---|---|
| Upgrading is one tap on a standing tower with no confirm or undo, and nothing says it exists except the small "Lv 1 · next 38g" label; an accidental tap spends gold | Cold playtest: watch whether players find upgrades and whether any spend by accident |
| After 6 slots are full at level 3 (total cost for six cannons 978 gold), gold has no use: no selling, no extra slots, and the reward ad adds only gold | Bot run on Crossroads logging unspent gold per wave from wave 6 |
| The Bolt tower is not in the bot's build order and may never be worth building (16 damage minus armour 5 or 6 leaves 10 or 11) | Run the bot with each tower swapped for Bolt on all three maps and compare keep left |
| A single build order (frost, cannon, mortar, mortar, pulse) may be the dominant strategy | Run all ordered picks of 5 towers through `runMap` and count how many win with 5 or more keep |
| Balance, Endless pacing and Switchback waves 1 to 3 were tuned only against bots | 5 cold playtests; read keep lost per wave from `log` in `progress-v1` |
| Quitting during a wave restarts it from the build-phase snapshot, so a losing wave can be abandoned and replayed | Decide whether to count it as a loss; check in a playtest whether anyone does it |
| HUD text is 24 to 30 px, under the 31 px minimum; grunt and runner differ only by colour and size | Real phone check at arm's length; colour-blind simulation of the screen |
| No reduced-motion option and no separate music control | Add a setting, or read `prefers-reduced-motion` as Pebble Colony does |
| Frame time during a late wave, memory and touch latency are unmeasured | Frame recording on a mid-range phone during wave 10 and Endless wave 15 |
| Whether players understand that spinning aims the towers (the `Drag anywhere to spin` hint shows only in waves 1 and 2 until the first spin) | Cold playtest: count players who never spin in wave 1 |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook sentence is verb-led and names the twist (spin the ring to aim towers) |
| 0.2 | 1 | Device, orientation and portals given, but session length and audience are admitted as unknown with no data |
| 0.3 | 2 | Three named games, the one difference, and a link to the hook check |
| 1.1 | 2 | 1.1 table has action, feedback, time and reward per step, with the derivation of 1.6 s and 2.7 s |
| 1.2 | 1 | Bot proof that spinning is needed is given; whether it is fun is marked not known yet |
| 1.3 | 1 | Choices and tower table are exact, but the best strategy is only the bot's and dominance is untested |
| 1.4 | 2 | 1.4 table gives step, drag, shake, hit stop and sound spacing in numbers; latency honestly unmeasured |
| 1.5 | 2 | 1.5 table by stage with sources, plus the ramp test and its figures |
| 2.1 | 1 | Unlock order exact but minute marks are not known yet |
| 2.2 | 1 | Replay drivers listed; first-session and hours figures are not known yet |
| 2.3 | 2 | 2.3 table gives reward, trigger and interval including gold amounts |
| 2.4 | 2 | 2.4 states each ad call, who triggers it, tap after ad, and no purchases |
| 3.1 | 2 | 3.1 gives 3.0 s load (measured), tap count and 2.7 s to first kill, and the teaching device |
| 3.2 | 2 | Two wireframes from the layout code, priority list, text sizes and the under-minimum gap admitted |
| 3.3 | 2 | 3.3 table lists what is and is not done, including no reduced motion and colour-only grunt versus runner |
| 3.4 | 2 | 3.4 table covers phone, desktop and iframe with untested items named |
| 4.1 | 2 | 4.1 gives the five brief choices, palette values and how colour rules serve the mechanic |
| 4.2 | 2 | 4.2 table per action with volumes and throttles; sources, licence caveat and unlistened music stated |
| 4.3 | 1 | Moments and existing asset paths listed, but what the cover and videos show was not checked |
| 5.1 | 2 | 5.1 says why Graphics only, which core parts, and why determinism matters here |
| 5.2 | 1 | Load, bundle and idle frame measured with scripts; no frame target, memory or in-wave figure |
| 5.3 | 2 | 5.3 table with status and one-line reasons for each item |
| 5.4 | 2 | 5.4 table covers pause, ads, exact save contents, blocked storage and unknown age rating |
| 6.1 | 2 | 6.1 defines every term and unit used; no banned words in prose |
| 6.2 | 2 | 6.2 table gives actual behaviour for every row, including the abandoned-wave retry |
| 6.3 | 1 | Only the shared framework lines are used; no Ring Keep specific pass line |
| 6.4 | 2 | Status, date, differences from the log, and ten risks each with a test |

**Total:** 46 of 54 (85%). **Result:** pass. **Gaps to close:** 0.2, 1.2, 1.3, 2.1, 2.2, 4.3, 5.2 and 6.3 need real player data (cold playtests with `?playtest=1`), an in-wave frame and memory measurement, and a look at the cover and videos. In the game itself: add a visible upgrade cue and a confirm or undo; give late gold a use (sell, or more slots); raise HUD text to 31 px or more; add a reduced-motion setting; test whether the Bolt tower and the single bot build order are worth fixing.
