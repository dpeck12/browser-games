# Hold Still design doc

- **Folder:** `games/hold-still`
- **Doc type:** as-built (written from the code on 2026-11-27; the game was built first)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/hold-still.md](../games/hold-still.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Hold Still" is a working title. It has not been checked on itch.io search (comment in `src/main.ts`). No real player has played this game: every balance figure below comes from bots, not people.

## 0. Concept

- **Hook (one sentence, verb-led):** Drag to dodge a swarm and stop to shoot, because your weapon only fires while you stand still, so every few seconds you choose between staying alive and killing.
- **Audience and session:** Phone and desktop players of short survivor-like runs. The game is landscape only (`orientation: "landscape"` in `src/main.ts`; a phone held upright shows a rotate notice and play is blocked). One run is 120 s at most (`DURATION` in `src/sim/arena.ts`), so a session is runs of 20 s to 120 s. The target platform is itch.io first (comment in `src/main.ts`), played in the browser. Device mix and real session length: not known yet; the test is a five-person cold playtest with `?playtest=1` (not wired into this game yet, see 6.4).
- **Nearest live games and the difference:** From general knowledge, not from a portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set). Vampire Survivors and Brotato: the weapon fires all the time and the player only steers. Archero: the weapon also fires only when the hero stands still. Hold Still's difference: it is a 120 s run on one screen, with no walls or levels, and standing still is the only way to damage anything (the nova upgrade is the single exception). The hook check against live portal games has not been run; it would settle how crowded this space is.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Dodge | Drags a thumb or holds WASD or arrows to move away from the pack | Player disc is grey (`M.metal`) while moving, HUD text reads "moving: not shooting", virtual stick ring is drawn at the touch point | Until the nearest enemy is far enough to stand (the kiter bot stands again at 100 px, flees at 58 px, `src/sim/bots.ts`) | Stays alive; no damage taken |
| 2. Stand | Lets go | After `STILL_DELAY` 0.12 s the disc turns white with a pulsing glow ring, HUD reads "shooting" | 0.12 s delay, then one volley every 1/3 s at the base rate | Nothing yet |
| 3. Shoot | Waits | Shots (speed 640 px/s, range 430 px) leave toward the nearest enemy; a quiet blip sounds on every third shot | 3 volleys per second at base (`BASE_STATS.fireRate`); a bat has 2 HP and dies in 2 hits at damage 1 | Enemy bursts in its colour, drops one gem |
| 4. Collect | Moves to the gems | Green diamonds fly to the player inside the pull radius (70 px base, 480 px/s) | Seconds, set by how far the gems are | XP bar fills (`xpNeeded(level) = 3 + 1.5 * level`); a rising blip per gem |
| 5. Pick | Taps 1 of 3 cards when the bar fills | Run freezes, three cards "Name, text, Level a to b" | Leaving level 1 needs 4.5 XP, so about 5 gems; leaving level 5 needs 10.5 | A permanent in-run upgrade |

A full dodge, stand, shoot, collect cycle is a few seconds in the bot runs; the exact player timing is not known yet.

### 1.2 Why one loop is fun on its own

Intent: the pull is the constant small bet "can I afford to stop here". It works without the shop because the in-run level-up cards already give a reward every few gems. Evidence so far is bots only: `src/sim/arena.test.ts` asserts that a bot that never moves dies in a median under 35 s, a bot that never stops wins at most 3 of 12 runs, and a bot that stops when safe beats both (median over 1.5 times the stander, and above the runner) and wins between 15% and 85% of 12 seeded runs. Those tests prove the choice matters. They do not prove it is enjoyable. Test that would settle it: a two-minute self-play by the owner, then five cold playtests, asking each player to describe the rule back after the first run.

### 1.3 Choices and risk versus reward

- **Move or stand, every moment.** Moving is safe and starves you of kills and gems. Standing kills, and enemies close at 52 to 150 px/s while you do (`spawn()` in `src/sim/arena.ts`). Contact costs 1 of 4 HP, then 0.9 s of grace (`invuln`).
- **Gem collection is a deliberate risk.** Gems only pull from 70 px (`magnet`), so you must walk into the swarm's edge to level up. This was tuned on purpose: with a larger pull, the stander bot won 4 to 6 of 12 runs (status log, History).
- **Which upgrade (1 of 3 from the 8 in `UPGRADES`).** Damage, fire rate, fan, piercing raise the standing payoff; speed and magnet make moving cheaper; heart is a buffer; nova is damage that works while moving.
- **Best known strategy:** the kiter pattern, stand and shoot while the nearest enemy is over about 100 px away, run when one is under 58 px, fetch gems when nothing is within 150 px. It is not the only one by design (build choice, route choice), but no other strategy has been tested. Not known yet: whether a nova-first build lets a player win while mostly moving, which would make the title's rule optional. The bots prefer `shots, rate, damage, nova, heart, pierce, speed, magnet` (`playRun` in `src/sim/bots.ts`) and never test a nova-first or speed-first build. Test: bots with those preferences over 100 seeds, expecting win rate under the stander-plus-kiter band.
- **The boss is optional.** It arrives at 90 s, does not need killing, and drops 8 gems (`BOSS_GEMS`). Ignoring it and surviving to 120 s wins.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Fixed step | 1/60 s; scene accumulator capped at 5 steps | `src/sim/arena.ts` (`STEP`), `src/play.ts` (`updatePlaying`) |
| Input to response | Movement is applied in the next fixed step, at most 16.7 ms later. Firing needs 0.12 s of stillness (`STILL_DELAY`) | `src/sim/arena.ts` |
| Player speed | 230 px/s base; diagonal clamped to length 1; +12% per Light feet level, +4% per Quick start level | `BASE_STATS`, `choose`, `startStats` |
| Arena | 1280 x 720 design units; player radius 16, clamped inside the walls | `src/sim/arena.ts` |
| Stick | Floating: press anywhere, radius 70, dead zone 8 px; anchor follows if you drag past 112 px (1.6 x radius) | `STICK` in `src/play.ts` |
| Stop-to-shoot signal | Disc colour (white vs grey), glow ring pulse, HUD text "shooting" / "moving: not shooting" | `draw()` in `src/play.ts` |
| Fire | Nearest enemy within 430 px; shot speed 640 px/s, life 0.9 s; fan spread 0.16 rad per extra shot | `step()` in `src/sim/arena.ts` |
| Damage taken | 1 HP per contact, 0.9 s grace, hit radius = enemy r + 16 - 4 | `src/sim/arena.ts` |
| Hit feedback | Shake 0.5 on hurt, red screen flash 0.25 s, music duck (0.6, 0.2, 0.5) | `handleEvents` in `src/play.ts` |
| Shake | `new Shake(12, 0, 2.5)`; boss arrival 0.5, boss kill 0.8, nova 0.2 | `src/play.ts` |
| Hit-stop | None | not in code |
| Input buffer and coyote time | None; the 0.12 s stand delay is the only timing rule | not in code |
| Pause rule | Blur and tab-hidden pause the run; resume needs a fresh press, not within 0.3 s | `pauseRun`, `update` in `src/play.ts` |
| Upgrade cards | Input ignored for the first 0.25 s so a held finger does not pick | `update` in `src/play.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| 0 to 60 s | One spawn every `max(0.22, 1 - 0.0085 t)` s: 1.0 s at the start, 0.49 s at 60 s. Enemy HP is x(1 + t/60), so x2 at 60 s | `spawnInterval`, `hpScale` in `src/sim/arena.ts` |
| Enemy mix | Roll under 0.12 + 0.2 x late is a brute, under 0.32 + 0.2 x late a dasher, else a bat (late = t / 120): 12% brutes at start, 32% at 120 s | `spawn()` |
| Enemy stats | Bat HP 2, speed 85, r 15. Brute HP 6, speed 52, r 24. Dasher HP 1.5, speed 150, r 13. Speed grows up to +25% by 120 s | `spawn()` |
| After 60 s | 25% of spawns are doubles (two enemies at once) | `step()` |
| 90 s | Boss: HP 25, speed 32, r 38, enters from the side farthest from the player, warning banner "A big one is coming" for 2.8 s | `spawnBoss`, `BOSS_AT` |
| 120 s | Win | `DURATION` |
| What stops one strategy | Standing starves you of gems (pull 70 px); running earns nothing; the spawn floor 0.22 s and growing HP punish a slow build | `arena.test.ts` bot tests |

There is no difficulty-curve test for this game. [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md) covers only the five second-set games. The only balance checks are the four bot assertions in 1.2. There is also no cap on the number of enemies alive (see 6.4).

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | The first run: 4 HP, damage 1, 3 shots/s, and the first level-up card pick after about 5 gems | Nothing; a fresh save |
| Minute 5 | The coin shop (4 permanent upgrades, 5 levels each) after the first run ends: a 120 s win pays about 15 + 15 coins plus 1 per 6 kills (see 2.3); the cheapest level (Wide pull level 1) costs 5 | Coins from finished runs |
| Minute 15 | Not known yet. The whole shop costs 945 coins (Thick skin 280, Sharp start 280, Quick start 210, Wide pull 175, from `price()` in `src/meta.ts`). How many runs that takes depends on kills per run, which the tests do not record | Coins; test: a bot that buys the cheapest affordable item after each run, counting runs to buy out |

| After the first run, any day | A daily run (the same arena seed for everyone on a date, scored in kills), a day streak with earned grace days, a daily coin bonus into the shop (10 coins plus 1 per streak day, at most 25, once a day), and seven achievements | Finishing a run once; counters and `Meta` (`src/return-loop.ts`, `packages/core/src/meta.ts`) |

Nothing else unlocks: no new enemies, no arenas. The shop is the permanent-unlock layer and the daily bonus feeds it.

### 2.2 Playtime and replay

- First session: not known yet. A run ends in under 35 s for a bot that never moves, and at most 120 s. The kiter bot's median was about 83 s with a win rate of about 2 in 12 in the status log, a figure from before the boss and the level-up fix, not re-measured.
- Replay drivers in the code: the shop (945 coins in total), `bestTime`, `bestKills`, `wins` on the title screen, and run-to-run variety from random upgrade cards. Since 29 Nov (#250, shared meta system) a player who has finished a run also has a daily run (the arena seed is the date seed, `dailySeed` in `src/return-loop.ts`; your shop levels still apply, so scores compare within a build and shop level, not strictly), a day streak, a daily coin bonus of at most 25 (a small push on the 945-coin shop: about 38 days of bonuses alone), and seven achievements (10 runs, 1000 kills, a win, 10 and 20 shop levels, a 3-day streak, 3 daily runs). A new save sees none of it, so a first-time player still meets only Play and Upgrades. Normal runs stay random-seeded. There is no collection: the player and enemies are told apart by colour, so skins would break that. Bot runs (dev tests) never touch the loop. Whether any of it brings players back is not known yet; test: cold playtest, count players who open a second day.
- Hours to see everything: not known yet. Test: the bot-buys-everything run above.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Daily bonus coins, daily best, achievement lines on the run summary (three lines at most) | First run of a day; a daily run; a counter reaching its target | Once a day for the bonus; achievements rarely |
| Kill burst and quiet kill sound | Each kill | Several per second while standing |
| Gem pickup blip and XP bar growth | Each gem | After kills, when the player walks into the gems |
| Upgrade card pick | XP bar full: 4.5 XP at level 1, +1.5 each level | Not measured in seconds; about 5 gems for the first |
| Boss gem pile | Boss killed | Once, 8 gems, at or after 90 s |
| Coins | End of run: `floor(t / 8) + floor(kills / 6) + 15 if won` | Once per run (`runCoins` in `src/sim/arena.ts`) |
| Permanent shop level | Player buys it | Level n costs `base x n(n+1)/2`, bases 8, 8, 6, 5 |

### 2.4 Monetisation

Itch build: no ads (`ItchDriver.hasAds = false` in `packages/portal/src/itch.ts`) and no purchases. Portal builds: `RunBreaks` (`packages/portal/src/run-breaks.ts`) asks for a commercial break only before "Play again", never after the first run, only on every 2nd finished run, never within 90 s of the last break, and a failed ad never blocks play. No ad plays in the first minute or during a run. After an ad the next run is created but frozen on "Ready? Tap to play" (`playAgain` in `src/play.ts`). No rewarded ads are used and nothing is for sale, so nothing favours paying.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: not measured. This game is not in [display-test-perf.md](../display-test-perf.md) (16 other games are, between 1.6 s and 3.0 s). From the title, one tap on Play starts a run; the first enemy spawns at 0.8 s (`spawnTimer` in `newRun`) from outside the screen edge. First reward: not measured; the first shots can only fire once an enemy is within 430 px and the player has stood 0.12 s. Test: the display perf script for this game, plus `?playtest=1` first-input time.
- What teaches the game (no wall of text): the title reads three lines ("Drag to move. Let go to stand still." / "You only shoot while standing still." / "Survive 120 seconds."). On a save with 0 runs that has not been taught, a ghost hand demo shows a drag with the label "Drag to move, stop to shoot" and has a Skip button. It completes when the player moves for 0.25 s and then stands 0.3 s (`MoveStopWatch` in `src/teach-watch.ts`). After that the HUD text "shooting" or "moving: not shooting" is always on screen. Whether a stranger understands the rule from this: no evidence yet.

### 3.2 Screens and hierarchy

Screens: title (Play, Upgrades, best line, coin count, legal line), shop (4 rows, Back), play (HUD), pause ("Paused" or "Ready?", tap to resume), level-up cards (3 cards), end of run. Positions are design units at 1280 x 720 (`layout()` in `src/play.ts`). The view widens on wide phones (`fit: "expand"`), and the HUD sits at the view edges, the arena stays 1280 wide centred.

```
Play screen (1280 x 720)
+----------------------------------------------------------------+
| (o)(o)(o)(o)               58                          [mute]  |
| [=====xp bar====     ]     moving: not shooting        (88x88) |
|                    (only when the boss warning is up:          |
|                     "A BIG ONE IS COMING" at y 150)            |
|                                                                |
|        <>-- bat (winged diamond)          O brute (big disc)   |
|                         ( o )  <- player: white + glow = still |
|                  *gem            |> dasher (triangle)         |
|     ( )  <- floating stick ring appears where the thumb lands  |
|                                                                |
|                   [ Skip ]  (demo only, y 612)                 |
+----------------------------------------------------------------+
Hearts top-left (one per max HP), XP bar under them (300 wide),
seconds left top-centre (size 44), mute top-right.
```

```
End-of-run screen
+----------------------------------------------------------------+
|                                                       [mute]   |
|                        Overrun   (or "You held on!")           |
|                                                                |
|            73 s of 120   .   41 kills   .   level 7            |
|                          +21 coins                             |
|                          Best 83 s                             |
|                                                                |
|                        245 coins                               |
|                                                                |
|            [ Play again ]            [ Menu ]                  |
|                                                                |
+----------------------------------------------------------------+
Title y 130, three text lines y 316, coin total y 462, buttons y 560.
Buttons ignore input for the first 0.7 s of the screen.
```

(Numbers in the end screen are example text, not measured results.)

What the player must read, in priority order: 1) whether they are shooting or moving (disc colour, glow, HUD text), 2) enemy positions and the gap to the nearest, 3) hearts left, 4) seconds left, 5) XP bar, 6) the card text at level-up. Text sizes come from `theme.scale`: heading 52, body 32, caption 31, no readable text under 31 ([design-system.md](../design-system.md)). The display test reports tap-size, safe-area, text-size and off-screen all "ok" for this game on four phone and tablet sizes ([display-test-findings.md](../display-test-findings.md), 2026-11-26), on the title and first play screen only.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Enemy kinds differ by shape as well as colour: bat is a winged diamond, brute a big disc, dasher a triangle, boss a huge ringed disc (`draw()` in `src/play.ts`). Still versus moving is shown by text and glow as well as colour | The gem (green), hearts (red) and shots are colour-only against a near-black ground; no palette check for colour-blindness has been run |
| Text size | Nothing below 31 design units in play | No text-scale option |
| Controls | Touch, mouse, or WASD / arrows | No remapping. Upgrade cards cannot be chosen with the keyboard (mouse or touch only). No one-handed alternative |
| Audio cues | Mute button and `M` key; the hurt, boss and level-up events also have visuals (flash, banner, cards) | No visual twin for the shoot or gem sounds beyond the shots and bar growth themselves; nothing needed audio to play |
| Motion | None | No reduced-motion or shake-off setting; `Shake` runs up to 0.8 on a boss kill, plus a red full-screen flash on every hit (0.25 s) |

Gap to close: a reduced-motion toggle that disables shake and the hit flash, keyboard selection for upgrade cards, and a colour-blind check of gems and hearts.

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Floating touch stick, tap on cards and buttons | Landscape only; portrait shows a rotate notice and sets `game.blocked`, which pauses the run (`src/play.ts`). Display test sizes checked: 800 x 450 (CrazyGames mobile), iPhone SE and 15 landscape, iPad landscape. Real phone: not tested |
| Desktop | WASD or arrows; mouse press-drag works as the stick | Mouse is also the only way to pick cards |
| Tablet | Same as phone | Narrower than 16:9 fits the full design width with bars |
| Portal iframe | Same as desktop | Any size is scaled by `fitScale` or `expandFit` up to 21:9 (`packages/core/src/scale.ts`) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting swamp, mood tense, mode dark, energy high, action shift 15. Resulting theme (`src/theme.ts`): background `#021200` (near-black green), primary `#d8b501` (yellow, used for shots and the player outline), secondary `#2f5227` (arena border), danger `#ff645f`, accent `#b3d4ff`; fonts Barlow Condensed 700 for headings and Nunito 600 for body. Enemy colours come from theme materials (crystal bat, danger-red brute, water dasher, fire boss; `src/enemies.ts`). Reinforces the mechanic: a dark ground makes the white glowing player disc the brightest thing, so the still-or-moving state is the first thing the eye finds. Whether the brief's "swamp" reads on screen: not checked by anyone yet.

**Art direction: Poster (#271, 29 Nov 2026; supersedes the Barlow Condensed font and mood shapes above).** Brief gains `art: "poster"`: Oswald 700 display (upper case, 28 KB with Nunito), shapes radius 4, panel 6, outline 4, hard shadow 8. The arena is one big slab (surface fill, yellow keyline, hard offset shadow) on a halftone ground of `secondary` dots that thicken toward the edges; the title sits on a yellow slab with a hard shadow, label in `onPrimary`. The player and every enemy carry a hard offset shadow (6 units, `shadowInk`, lifted slab colour because black vanishes on this dark ground). Only yellow (primary) plus ink and the green ground are used as accents. Layout, tap targets, text sizes, sim and first minute are unchanged. Critique 8 of 12 (`test-results/critique/hold-still/critique.md`, scored by the drawing agent).

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Stand still 0.12 s | White disc, pulsing glow ring, HUD "shooting" | None |
| Shot fired | Yellow dot, speed 640 px/s | Square blip 880 to 520 Hz, 0.06 s, played every 3rd shot |
| Enemy killed | 8 particles in enemy colour plus white (50 for boss), gem drops | Triangle thud, volume 0.12 (0.7 scale) |
| Gem picked up | Gem flies in, XP bar grows | Sine blip 900 to 1350 Hz, 0.08 s |
| Hit taken | Shake 0.5, red flash 0.25 s, player blinks red for 0.9 s | Sawtooth + noise, 200 to 60 Hz, 0.28 s; music ducks |
| Level up | Cards overlay the frozen run | Triangle rise 440 to 880 Hz, then a pick blip 660 to 990 Hz |
| Nova | Expanding ring (0.4 s), shake 0.2 | Sine sweep 140 to 520 Hz plus noise |
| Boss arrives | Banner 2.8 s, shake 0.5 | Low sawtooth horn 90 to 60 Hz, 0.9 s; music ducks 1.2 s |
| Win or lose | End screen | Rising triangle (win) or falling sawtooth (dead) |

Audio sources and licences: all effects are synthesised in code (`src/sfx.ts`), so nothing is licensed. Music is the shared `MUSIC_PRESETS.holdStill` preset, energy rising from 0.35 to 0.95 over the 120 s, stopped on pause and the end screen. Mute is persisted (`GameAudio`). No one has listened to the sounds or music on a speaker (status log).

### 4.3 Shareable moments

Intended: the boss entering at 90 s with the banner and a screen full of kill bursts, and a nova ring clearing a swarm. Covers exist in `release/itch-covers/` (`hold-still-cover-*` in four sizes). No GIF cover has been decided for this game here and no preview video exists in the status log. Not known yet: whether either moment looks good in a 3 to 5 s clip. Test: record one boss arrival with `?bot&t=88` (dev build only) and look at the clip.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

Pixi 2D drawing with every shape drawn as Graphics (no sprites), using `packages/core` (`Game`, `GameAudio`, `Scene`, `Button`, `MuteButton`, `MusicPlayer`, `Particles`, `Shake`, `TeachOverlay`, theme helpers) and `@bg/portal` (`RunBreaks`, save backend). No physics engine; collisions are circle distance checks. The sim (`src/sim/arena.ts`) has no rendering code, uses a fixed 1/60 s step and a seeded `Rng`, so identical seeds and inputs give identical runs. That matters for the bots (12 seeded runs per bot) and for the rate audit in `src/rate-audit.test.ts`, which plays the same run at 60, 144 and 240 Hz, with and without jitter. The boss spawn draws no random numbers, so it does not change other runs.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | Not measured for this game. 16 other games measured 1.6 to 3.0 s | `e2e/perf-report.mjs`; this game is missing from the 2026-11-25 table |
| Frame rate | 60 fps; same run at 60, 144 and 240 Hz | The sim result is identical across rates (test). Real frame time: not measured | `src/rate-audit.test.ts`; no frame-time measurement exists for this game |
| Bundle size | Under 918 KB gzip (`docs/performance.md`) | Display-test build JS: 857,136 bytes raw, 239,602 bytes gzip (`gzip -c`, 2026-11-27, `games/hold-still/dist-display/assets`). The itch build was not measured separately | `gzip -c` on the built file |
| Memory | Not set | Not measured | none |
| Worst-case entities | Not set | Enemy count is not capped (see 6.4); particles are capped at 300 (`new Particles(300)`) | `src/play.ts` |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 120 s run, 3 enemy kinds, boss, 8 upgrades, level-up cards, 4-item shop, title, pause, end screen | In | Built (status log, code) |
| Ghost-hand teach demo, blur and hidden pause, rate audit | In | Fixes from 26 Nov, commits 57fabfb and later |
| Playtest log (`?playtest=1`) | Cut so far | Only 5 other games have `attachPlaytest` in `main.ts`; needed before G1 |
| Phone hand test of the floating stick | Next, needs a person | Never tested on a device |
| Listen to sounds and music, maybe swap for CC0 recorded sounds | Next, needs a person | Never listened to |
| More enemy shapes, haptics | Later | Variety beyond three shapes and a boss |
| Itch page, title check, preview video | Next | Zip built `release/hold-still-itch-2026-11-26-polish.zip`, not uploaded |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Window blur and `document.hidden` pause a playing run; resume needs a fresh tap 0.3 s later. An ad sets `game.paused` and mutes audio (`createPortal` hooks in `src/main.ts`). Level-up cards freeze the sim by themselves |
| Ad calls | `RunBreaks.beforeNextRun()` before "Play again"; `portal.gameplayStart` and `gameplayStop` around each run |
| Saved data (keys, contents) | `hold-still:progress` (coins, shop levels, bestTime, bestKills, runs, wins), `hold-still:meta` (shared `Meta` record: streak, daily, reward, achievements), `hold-still:taught:first-run`, `hold-still:muted` (`SafeStorage` in `packages/core/src/storage.ts`) |
| Storage blocked | Falls back to memory for the session; progress is lost on reload; no error shown |
| Age rating | Not recorded anywhere for this game. Cartoon shapes, no blood or text input; to be set on the portal form |

## 6. Document quality

### 6.1 Glossary and exact names

- **Run:** one attempt, up to `DURATION` 120 s. **Still:** `player.still` seconds since last move; fires once at or above `STILL_DELAY` 0.12 s.
- **Volley:** one firing event (1 shot plus `extraShots` fan bullets). **Nova:** the ring upgrade that hits for 2 x damage, works while moving.
- **Gem:** XP pickup. **Magnet:** gem pull radius in px. **Level:** the in-run XP level (starts at 1). **Shop level:** a permanent upgrade level, 0 to 5.
- **Design units:** the 1280 x 720 canvas. **Kiter, stander, runner:** the three test bots in `src/sim/bots.ts`.
- **Overrun:** the lose title; **You held on!:** the win title.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | HP reaches 0, the run ends ("Overrun"), coins and bests are saved, then the end screen; buttons accept input after 0.7 s |
| Restart mid-run | No restart control during play. Blur pauses; the only exit is dying, winning, or reloading the page (progress from the unfinished run is lost) |
| Tab hidden or ad playing | Pause (see 5.4); the music stops; never resumes by itself; needs a deliberate press |
| Ad fails to load | `beforeNextRun` catches the error and returns false; the new run starts at once |
| Storage blocked or save corrupt | Blocked: memory only. A corrupt or missing `progress` falls back to `emptyProgress()`; a save missing keys is filled in by `normalise` (`src/meta.ts`) |
| Resize or rotate | `layout()` re-places the HUD; portrait on touch blocks play and shows a rotate notice |
| Double tap or key mash | Cards ignore input in the first 0.25 s; end screen buttons in the first 0.7 s; the pause resume ignores the first 0.3 s. Mashing keys while playing just moves the player |
| Soft-lock possible? | No found one. With all upgrades maxed, levels pass through without cards (`step()`). A hidden risk: the run can be unwinnable if the player is boxed in, but enemy contact only costs HP, so the run still ends |

### 6.3 Success measures

These are proposed pass lines from the Stage 3 table in [game-quality-framework.md](../game-quality-framework.md), not results.

| Measure | Pass line | How measured |
|---|---|---|
| Started without help | 4 of 5 testers | Cold playtest; needs `?playtest=1`, which is not wired into this game |
| Second run | 3 of 5 testers play 2 or more runs | Same |
| Median session | 8 min or more | `sessionMs` in the playtest log |
| First fun moment | Under 10 s from first input to first kill | Needs measuring; not wired |
| Learned the rule | Tester can say "I only shoot when I stand still" after run 1 | Ask after the first run |
| Bot balance (existing) | Stander median under 35 s, runner under 25% wins, kiter 15% to 85% wins | `src/sim/arena.test.ts` (12 seeds, passing as of the last run per the status log; not re-run for this doc) |

### 6.4 Status, risks and open questions

| Risk or question | Test that would answer it |
|---|---|
| Nova (works while moving) plus speed may let a player win without standing, which removes the hook | Bots that pick nova and speed first and never stop, 100 seeds; expect they lose |
| No cap on enemies alive: spawns reach one per 0.22 s with doubles after 60 s and HP x3 at 120 s, so the screen can fill if the player cannot kill fast enough; the frame cost is not measured | Count `enemies.length` over bot runs at 120 s; low-end phone frame time with a full screen |
| The first pick needs about 5 gems (4.5 XP at level 1), but gems only pull from 70 px, so a new player who stands still may meet no upgrade at all in the first 25 s (stander bot median 25 s in the old log) | Cold playtest; time to first level-up |
| Dragging when a level-up appears: the stick anchor is cleared, so the thumb must lift and press again | Phone test |
| Kiter bot numbers (median 83 s, about 2 of 12 wins) predate the boss and the level-up fix | Re-run and record the bot report |
| No reduced-motion option while the screen shakes and flashes red on each hit | Add the setting; check the display tests |
| `?playtest=1` is not wired in `src/main.ts` | Add `attachPlaytest`; run `e2e/playtest.spec.ts` |
| Real-phone feel of the floating stick and thumb room, and thumb covering the player disc | Hand test on a phone, landscape |
| Boss HP 25 and speed 32 are bot-tuned guesses (status log) | Cold playtest, watch for a boss that is ignored or too easy |
| Sound and music never heard | Listen on a phone speaker and headphones |
| Does "Hold Still" collide with an existing itch title | Search itch.io before upload |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook sentence is verb-led and names the twist: drag to dodge, stop to shoot |
| 0.2 | 1 | Landscape, touch plus keyboard and run length are stated; device mix and real session length are "not known yet" |
| 0.3 | 1 | Names Vampire Survivors, Brotato and Archero but from memory, no hook check exists |
| 1.1 | 2 | The loop table has five steps with timings, constants and feedback for each |
| 1.2 | 1 | Names the bot assertions and the playtest that would settle it, but no evidence that it is fun |
| 1.3 | 1 | Choices and the kiter strategy are stated, but alternative builds (nova first) are untested |
| 1.4 | 2 | The feel table gives step, speeds, delays, shake values; hit-stop and buffering stated as absent |
| 1.5 | 1 | Ramp table is exact, but there is no curve test and no enemy cap |
| 2.1 | 1 | Shop total 945 coins is exact, but minute 5 and 15 depend on kills per run, not known yet |
| 2.2 | 1 | Replay drivers listed; first-session length and hours to finish are not known yet |
| 2.3 | 2 | The reward table gives trigger and interval for six rewards, with formulas |
| 2.4 | 2 | No ads on itch, `RunBreaks` rules stated with the numbers, no purchases |
| 3.1 | 1 | Teach steps are exact but load time and first reward seconds are not measured for this game |
| 3.2 | 2 | Both wireframes follow `layout()` coordinates and the priority list is given |
| 3.3 | 2 | The table lists real gaps (no reduced motion, no card keyboard, no colour check) and a fix line |
| 3.4 | 2 | Device table covers phone, desktop, tablet and iframe, with the real-phone test marked missing |
| 4.1 | 2 | The brief, colours and fonts are quoted from `src/theme.ts` and tied to the mechanic |
| 4.2 | 2 | Nine actions with visual and audio feedback, synthesised sources, "never listened" noted |
| 4.3 | 1 | Two moments named and the covers listed, but no clip or GIF exists and none was judged |
| 5.1 | 2 | Renderer, core parts, fixed step, seeded sim and why it matters are stated |
| 5.2 | 1 | Bundle is measured, but load, frame time and enemy count are not (stated honestly) |
| 5.3 | 2 | Table of in, cut and next with a reason on each line |
| 5.4 | 2 | Pause, ads, save keys, blocked storage and age rating all answered; rating unset is stated |
| 6.1 | 2 | The glossary defines the terms and units; a banned-word scan is clean |
| 6.2 | 2 | Eight situations with real behaviour, including what is not covered |
| 6.3 | 1 | Pass lines come from the framework and the bot tests, but nothing can be measured yet because `?playtest=1` is missing |
| 6.4 | 2 | As-built status and date given, eleven risks, each with a test |

**Total:** 43 of 54 (80%). **Result:** pass. **Gaps to close:** 0.2, 0.3 (hook check and audience evidence); 1.2, 1.3 (nova-first bot test, cold playtest); 1.5 (curve test and enemy cap); 2.1, 2.2 (bot that buys the whole shop); 3.1 and 5.2 (run the display perf script for this game, measure frame time with a full screen); 4.3 (record the boss clip); 6.3 (wire `attachPlaytest`). Game changes: add a reduced-motion setting, card selection by keyboard, a manual pause button, an enemy cap, and the playtest hook.
