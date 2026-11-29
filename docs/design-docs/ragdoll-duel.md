# Floppy Knights design doc

- **Folder:** `games/ragdoll-duel` (in-game title and game id are Floppy Knights / `floppy-knights`)
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/ragdoll-duel.md](../games/ragdoll-duel.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it. No real player has played this game yet, so nothing below is playtest evidence.

## 0. Concept

- **Hook (one sentence, verb-led):** Tap to swing a pillow and hold to brace, and knock a floppy physics knight off balance, over, or off the platform before it does the same to you.
- **Audience and session:** Phone (landscape only) and desktop players who want a short, silly one-button duel. The code forces landscape: a touch device held upright shows a "turn your device" notice and pauses play (`new Game({ orientation: "landscape" })` in `src/main.ts`). One round lasts at most 30 s (`MATCH.roundTimeS`, `src/sim/match.ts`), so a best-of-three is at most about 98 s (3 x (1.1 s banner + 30 s + 1.6 s fall)); the code does not state a target session length, so the real session length is not known yet. Played in a portal iframe or on itch. `docs/ROADMAP.md` records no portal listing for this game yet (the distribution push is Merge Dock only).
- **Nearest live games and the difference:** No hook check exists for this game ([research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers the five second-set games only). From general knowledge, not looked up in this session: browser ragdoll duel games such as Drunken Duel, and stick-figure fighters. The claimed difference is one button (tap or hold), pillows with no blood, and a visible balance bar that hits drain. Whether that difference shows on a 150 px thumbnail is not known yet; the test is a hook check (one search per competitor, then 10 minutes of play each) plus the thumbnail test in [game-quality-framework.md](../game-quality-framework.md).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

A round has no movement input: both knights hop towards each other by themselves, so the player's whole input is "swing now" or "brace".

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Close in | Nothing. Knights hop every 0.62 s until their torsos are 1.25 m apart | Two wobbling knights on a wooden platform; "Round N" then "Fight!" banner | 1.1 s banner (`BANNER_S`, `src/play.ts`); hop-in is within 5 s (asserted by the "stand on their own and hop into range" test, `src/sim/match.test.ts`) | None yet |
| 2. Swing | Tap or Space | Windup, strike, recover poses; whoosh (`SFX.swing`, sawtooth 420 to 140 Hz, 0.14 s, rival's swing at 0.6 volume) | 0.16 s windup + 0.20 s strike + 0.24 s recover = 0.6 s per swing (`TUNING`, `src/sim/fighter.ts`) | None until it lands |
| 3. Hit lands | Nothing (hit is detected when the pillow overlaps the rival at 2.5 m/s or faster, `MATCH.minHitSpeed`) | Feathers (14 body, 22 head, 6 blocked), word pop-up for 0.8 s ("THWAP!", "BONK!" or "BLOCK"), screen shake 9 / 14 / 4 units, thump sound (head hit higher and louder) | Instant | Rival loses balance: 0.42 body, 0.65 head (x0.35 if bracing) |
| 4. Wobble | Keep swinging, or hold to brace | Rival's bar drains and turns red under 0.3; rival tilts and staggers | Balance refills at 0.14 per second (x2.5 while bracing) | Rival nearer to falling |
| 5. Round ends | Nothing | Banner "Knockout!", "Ring out!" or "Time!" in accent (win) or danger (loss) colour; round pip fills; won / lost sound; the fall plays on | Knockdown = torso tilted past 1.05 rad (or head within 0.7 m of the floor) for 0.5 s; ring-out = torso 1.2 m below the platform top; timeout at 30 s; fall plays 1.6 s (`src/sim/match.ts`) | Round pip, banner, sound |

### 1.2 Why one loop is fun on its own

Intent: a swing is a 0.6 s commitment that leaves you open (you cannot swing or brace until it ends), so each tap is a small bet on timing, and the physics makes every hit look different. This is a design claim, not a result. The only evidence is from bots, not people: a knight that never fights back is knocked over in under 15 s, and bracing makes the same attacker take at least 1.5 times longer (both asserted in `src/sim/match.test.ts`). Whether a person finds a single round worth repeating with no ladder around it is not known yet. Test: 2 minutes of self-play per rival, then a cold playtest of 5 people logged with `?playtest=1` (not wired into this game yet, see 6.3), looking at how many start a second match.

### 1.3 Choices and risk versus reward

- **Swing now or wait.** A swing leaves you in recover for 0.24 s. The rival AI is written to punish that gap (`ruleBasedPolicy`, `src/sim/ai.ts`: "Opponent just swung and is recovering: the best moment to hit back").
- **Brace.** Costs the ability to attack. Gives balance loss x0.35, push impulse x0.4 and balance regeneration x2.5 (`absorbHit`, `applyHit`, `TUNING.braceRegenMultiplier`).
- **Position is not a choice.** Knights hop on their own; there is no move, jump or lean input.
- **Best known strategy:** time swings for when the rival is in recover or wobbling. The 24 Nov design lesson in the status log says an AI that blocks more is weaker because the aggressive knight wins, so aggression currently beats blocking for the AI; whether the same holds for a human is not known yet. A second viable strategy (swing once, then brace until time runs out, since a blocked hit still counts as a hit for the timeout tiebreak) is possible from the code but untested. Test: bot "swing then brace" against each rival over 30 rounds.
- **Code finding (as built):** a press always starts a swing (`tap` queues a swing in `src/play.ts`), and brace is only read after the swing has finished and the pointer is still down for 0.2 s or more (`BRACE_HOLD_S`). So the earliest a held press can brace is about 0.6 s after pressing, and the player cannot brace reactively. The rival AI braces instantly. The on-screen caption "Tap to swing, hold to brace" does not say a hold also swings first.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Physics step | Fixed 60 Hz, solver iterations 8 and 3, gravity 10 m/s2 | `FixedStep` default in `packages/core/src/loop.ts`; `src/sim/match.ts` |
| Input to response | Tap is queued per frame and consumed by one fixed step (at most 16.7 ms), then 0.16 s windup before the pillow moves fast. Measured end-to-end latency: not known yet | `queuedSwing`, `src/play.ts` |
| Input buffer and forgiveness | None. A tap during a swing is dropped; no coyote-style window | `Fighter.swing`, `src/sim/fighter.ts` |
| Brace hold threshold | 0.2 s, and only when no swing is in progress | `BRACE_HOLD_S`, `src/play.ts` |
| Swing phases | 0.16 / 0.20 / 0.24 s | `TUNING`, `src/sim/fighter.ts` |
| Hit impulse | 3.6 body, 4.6 head; x0.4 when blocked | `MATCH`, `src/sim/match.ts` |
| Balance loss per hit | 0.42 body, 0.65 head; x0.35 when bracing; regen 0.14 per s | `MATCH`, `TUNING` |
| Fall conditions | Tilt 1.05 rad for 0.5 s; or head within 0.7 m of floor; or torso 1.2 m below platform | `MATCH.tipAngle`, `MATCH.tipTimeS`, `checkRoundEnd` |
| Hop | Every 0.62 s, impulse 1.1 forward and 2.3 up (per unit mass), stop closing at 1.25 m | `TUNING.hopIntervalS`, `hopImpulse`, `engageDistance` |
| Body | 9 physics bodies and 8 joints per knight (the code comment says 10; the code makes 9) | `src/sim/fighter.ts` |
| Camera | Fixed; arena 1280 px = 25.6 m, zoom 1.3; no follow, no hit-stop | `ARENA_WIDTH`, `ARENA_ZOOM`, `src/render.ts` |
| Screen shake | 9 body, 14 head, 4 blocked; decays 30 units per second | `src/render.ts` |
| Hit-stop | None | not in code |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Rival 1, Sir Wobble ("Swings first, thinks never.") | Easy preset: temperature 1.5, reaction 12 steps (0.2 s), mistake rate 0.15; aggression 0.55, caution 0.15 | `RIVALS`, `src/sim/ai.ts`; `DIFFICULTY_PRESETS`, `packages/ai/src/opponent.ts` |
| Rival 2, Lady Flop ("Patient. Annoyingly patient.") | Medium: temperature 0.7, reaction 6 steps (0.1 s), mistakes 0.05; aggression 0.70, caution 0.55 | same |
| Rival 3, Baron Noodle ("Undefeated in the pillow arts.") | Hard: temperature 0.2, reaction 2 steps (0.03 s), mistakes 0; aggression 0.90, caution 0.75 | same |
| After rival 3 | "Champion!" then the same rival again; nothing new | `afterRound`, `src/play.ts` |

Difficulty is measured by bot-versus-bot win-rate floors over 16 rounds each: hard over easy at least 0.65, medium over easy at least 0.55, hard over medium at least 0.50 (`src/sim/match.test.ts`). The 24 Nov rates in the status log (94, 75, 56 percent) were not rerun. That is an ordering check, not a human difficulty curve; there is no curve test like [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md) for this game. Variety is thin: one arena, one weapon, three rivals. Nothing in the code stops a single strategy working forever.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Rival 1 only, one arena, one weapon (estimate from round length, not measured) | Default |
| Minute 5 | Rival 2 if match 1 was won (a clean 2-0 win is two rounds of at most 33 s each plus banners) | Beating the previous rival; saved as `rival` in `progress-v1` |
| Minute 15 | Rival 3 and "Champion" repeat matches | Beating rival 2 |
| After the first win, any day | A daily bout (a date-picked rival from the rivals reached; a win keeps the day done, a loss can be retried), a day streak with earned grace days, six achievements, and three extra tabard colours chosen from a button on the rival card | Winning a match once; counters and `Meta` (`src/meta.ts`, `packages/core/src/meta.ts`) |

Beating a rival moves the save to the next one; losing keeps the same rival with a rematch. There is no rival picker: a returning player resumes at the rival they reached.

### 2.2 Playtime and replay

- First session: not known yet (no player has played). Upper bound for one match is about 98 s.
- Runs per session: not known yet. Each match is one "run" for the ad counter.
- Time to see everything: three rivals means at least three won matches; with clean wins that is under 6 minutes of fighting. Estimate from the code, not measured.
- Replay drivers: rematch after a loss, defending the title after "Champion!". Since 29 Nov (#250, shared meta system) a player with a win also has a daily bout, a day streak, six achievements (5 and 20 wins, champion, 3 clean 2-0 wins, 3 title defences, 3 daily bouts) and tabard colours, each colour unlocked by one achievement (`src/meta.ts`). A save with no win sees none of it, so the first minute is still "tap to fight". The daily rival is `date seed % (rivals reached + 1)`, so it is always reachable, and a daily win does not move the ladder. The longer rival ladder in the ticket needs new rivals, balance runs and art, so it is not built; defending the title (an achievement) is the only reason to play after rival 3. Whether any of it brings players back is not known yet; test: cold playtest, count players who open a second day. There are still no extra weapons or arenas (the status log's "Planned, not built").

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Hit feedback (feathers, word, shake, thump) | Pillow lands | At most once per 0.6 s swing |
| Round pip, banner, round won sound | Round decided | At most every 30 s plus 1.6 s |
| "Victory!" or "Champion!" panel, next rival name | Match won | Every 2 to 3 rounds |
| Next rival | Match won | Per match; no long-term goal after rival 3 |
| Daily result and achievement lines on the result card (one under the text, one under the button) | A daily bout won; a counter reaching its target | At most a few per session |
| Streak line on the rival card | Matches on consecutive days | Once a day |

### 2.4 Monetisation

Ads only, no purchases and no rewarded ads. `RunBreaks` (`packages/portal/src/run-breaks.ts`) counts a match end (`runEnded()` in `afterRound`), and `beforeNextRun()` asks for a commercial break only when the match count is a multiple of 2 and 90 s have passed since the last break. So: never before the first match, never on resume from pause, never mid-round. The ad is shown on the result tap, before the next intro card. If the ad call throws, `beforeNextRun` returns false and play continues. On itch the driver has no ads at all (`packages/portal/src/itch.ts`).

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.2 s to the first drawn screen (display test, Chromium iPhone 15 landscape profile, CPU 4x slower, 4 Mbit/s, 70 ms latency, 25 Nov, before the 26 Nov sound and teach changes: `docs/display-test-perf.md`). The first tap on the intro card does nothing until the portal SDK is ready (`sdkReady` in `src/play.ts`; the button reads "Loading..." meanwhile; worst case is the 8 s SDK timeout, `INIT_TIMEOUT_MS` in `packages/portal/src/guarded.ts`). First swing is possible 1.1 s after that tap. First reward (first hit): not measured; the knights close within 5 s in a bot test, so about 1.1 s + up to 5 s is the expected upper range.
- What teaches the game: a ghost hand taps the middle of the arena (66% down) with the caption "Tap to swing, hold to brace" during the banner and fight only; a Skip button ends it; a first swing completes it; a save with a win never shows it (`src/teach-steps.ts`, `src/play.ts`). A text hint at 90% height says "Tap to swing · hold to brace" and fades over 6 s. The rival card ("Rival 1 of 3" and a motto) is the only other text.

### 3.2 Screens and hierarchy

Screens: intro card (rival name, motto, button), banner (Round N, Fight!), fight, round result banner, match result panel, pause panel. Overlay panels are 820 x 430 design px (`resize`, `src/play.ts`). Whole screen is the tap target; the button only shows what a tap does.

```
Play screen (1280 x 720 design px; wider phones add width at the sides)
+------------------------------------------------------------------------------------+
| (o) YOU              o o  |  o o              <> BARON NOODLE   [ mute ] [ pause ]  |
| [########-----------]    pips  pips          [-----------#######]   88x88   88x88   |
|  balance bar 360x20      2 per side           rival bar fills from the right        |
|                                                                                    |
|                      ROUND 2  /  FIGHT!   (88 px, 32% down)                        |
|                                                                                    |
|            (knight)  <---- 4.4 m at start ---->  (knight)                          |
|          ============= wooden platform, 16.4 m wide =============                   |
|                                                                                    |
|                 Tap to swing . hold to brace   (90% down, fades after 6 s)         |
+------------------------------------------------------------------------------------+
```

```
End-of-match screen (panel 820 x 430, whole screen is the tap target)
+------------------------------------------------------------------------------------+
|                          (arena dimmed to 75%)                          [mute]     |
|                  +------------------------------------------+                      |
|                  |              VICTORY!   (88 px)          |                      |
|                  |      You beat Sir Wobble 2-1   (32 px)   |                      |
|                  |        [ Tap to face Lady Flop ]  440 px |                      |
|                  +------------------------------------------+                      |
+------------------------------------------------------------------------------------+
Other titles: "Champion!" / "Tap to defend your title"; "Flattened!" / "Rival wins 2-0" / "Tap for a rematch".
```

What the player must read, in priority order:
1. Own balance bar and the rival's bar (drain when hit; red under 0.3).
2. The knights themselves (tabard colour plus emblem shape: circle for you, diamond for rivals).
3. Round pips and the round banner.
4. The control hint (fades) and the banner "Fight!".
5. Not shown anywhere on screen: the 30 s round timer and each side's hit count, even though a timeout is decided by hits (see 6.4).

Text sizes: banner 88, body 32, button 40; knight names are drawn at 30 (`displayStyle(theme, 30)`, `src/play.ts`), one point under the 31 design px minimum in [design-system.md](../design-system.md). Pause and mute are 88 x 88.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Knights differ by emblem shape (circle vs diamond) and plume shape (ball vs spike) as well as colour (`KnightLook`, `src/render.ts`); hit words say "BLOCK" or "BONK!" | The low-balance warning is a colour change (bar goes red under 0.3); the bar also gets shorter, but there is no icon or text |
| Text size | Scale 88 / 52 / 40 / 32 / 31 from the theme | Names are 30 px; no player text-size setting |
| Controls | One input (tap, click or Space) works on touch, mouse and keyboard | No remapping; brace needs a hold, with no toggle alternative |
| Audio cues | Every sound has a visual twin (word pop-up, feathers, banner) | No captions for the swing sound; sounds are synthesised, loudness not measured |
| Motion | Shake and feathers are the only fast motion | No reduced-motion switch: `src/render.ts` does not read `prefers-reduced-motion` (Scrapyard Climb and Isle Rivals do). Mute exists (button 88 px and the M key) |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Tap = swing, hold over 0.2 s = brace | Landscape only; upright shows a rotate notice and pauses a fight; the canvas sits inside the safe-area insets (`packages/core/src/safe-area.ts`); "expand" fit shows more arena sideways up to 21:9 |
| Desktop | Click or Space = swing, hold = brace; Esc or P pause; M mute | Letterboxed to 16:9 at 1280 x 720 design size |
| Portal iframe | Same as desktop | The harness `e2e/iframe.spec.ts` embeds games at 800x450, 907x510, 1280x720 and 1920x1080; results for this game were not rerun for this doc |

Pause button 88 x 88 at the top right; mute 88 x 88 to its left (12 px gap). A press on either never swings.

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting ruins, mood playful, mode dark, energy medium, action hue shift 90. Result in `src/theme.ts`: dusk purple background (`#291e45`), teal player colour (`#0fd3c3`), pink accent (`#feb8df`), rounded Fredoka headings and Nunito body text, 5 px ink outlines. The scene is a dusk sky with castle silhouettes and a wooden platform (`src/render.ts`). Pillows and feathers keep the fight family-friendly (status log: "no blood" on purpose). The wobble in the physics is the joke and the mechanic at once: balance is what drains and what decides who falls.

**Identity among the three physics games (#247, written 28 Nov 2026).** Floppy Knights is the comedy fighter. Stays a duel between two bodies: its content grows with rivals, arenas and weapons (6.4), never with a driving or a puzzle mode, and it keeps the shortest round of the three (30 s). It must not borrow Scrapyard Climb's follow camera or Topple Crew's stars; its look is the dark, playful one and the tempo is the fastest of the three. The table is the same in the other two docs ([ragdoll-duel.md](ragdoll-duel.md), [stunt-builder.md](stunt-builder.md), [demolition.md](demolition.md)); each row is read from the code or the doc of that game.

| | Floppy Knights | Scrapyard Climb | Topple Crew |
|---|---|---|---|
| Role | Comedy fighter | Upgrade driver | Calm puzzle |
| Input | Tap to swing, hold to brace (two states) | Hold right half for gas, left half for brake | Place 2 or 3 charges, then one tap to blow |
| Camera | Fixed arena, zoom 1.3 | Follows the car, 58 px per metre | Fixed, the level fits the screen |
| Tempo and pressure | 30 s rounds, best of three, timed | One long drive per course, soft pressure from fuel and terrain | Untimed planning, then about 3 s of spectacle |
| Scoring | Rounds won | Scrap per metre, spent on parts | 1 to 3 stars from the share of blocks on the pad and a spared cottage |
| Music (`music-presets.ts`) | 118 bpm, mixolydian | 108 bpm, minor pentatonic | 80 bpm, major (was 100 on 28 Nov 2026, changed under #247 so the calm game is the slowest) |

What is **not** done: the portfolio check in [feel-profiles.md](../feel-profiles.md) found the three share the "playful" mood (Fredoka) and that Topple Crew and Scrapyard Climb sit at tempos within 12 bpm of four other games. Moving Topple Crew to the calm mood and Scrapyard Climb to the mechanical mood is proposed in the comment on #253 and is not applied, because it restyles live games. Nobody has played the three side by side; the test is a 10-minute session on each and the question "which one was it?" asked of 5 people with the title hidden.

**Art direction: Pixel (#269, restyled 29 Nov 2026, [art-directions.md](../art-directions.md)).** The brief gains `art: "pixel"`: `src/theme.ts` now uses Press Start 2P (display) and Nunito 600 (body), 28 KB (the Fredoka files were removed), radius 0, outline 4, lip 4, hard shadow 4 and a 4-unit grid; colours are unchanged (dusk purple `#291e45`, teal `#0fd3c3`, pink `#feb8df`). `src/render.ts` rasterises the physics bodies on the grid: the arena is drawn at zoom 1.3, so its pixel grid is 4 / 1.3 arena units and one pixel is exactly 4 design units on screen. Torso, limbs, pillow and plume are filled polygon rows with a one-pixel outline, heads and plumes are stepped discs, the sky is hard bands, the sun a stepped disc, the hills columns, the castles blocks with stepped spires, and the bridge and feathers are on the grid. In `src/play.ts` the balance bars and the round pips are square and snapped, the names are 31 (they were 30) and long overlay titles step down to fit the card. The wobble stays the joke: the hard grid makes the soft physics read funnier. The sim, input, 88-unit buttons and first-minute flow are untouched. Critique 29 Nov (self-scored): hierarchy 2, depth 2, cohesion 3, thumbnail 2, total 9 of 12. This also settles one of the "what is not done" lines above for this game: it no longer shares Fredoka with Scrapyard Climb and Topple Crew.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Swing (either knight) | Windup and strike poses | Whoosh, pitch varied 8%; rival's at 0.6 volume |
| Body hit | 14 feathers, "THWAP!" / "FWUMP!" / "WHAP!", shake 9 | Triangle thump 220 to 70 Hz, pitch varied 6% |
| Head hit | 22 feathers, "BONK!" / "CLONK!" / "DONG!" at 46 px, shake 14 | Higher, louder thump (300 to 80 Hz) |
| Blocked hit | 6 feathers, "BLOCK" in water blue, shake 4 | Dull pat (sine 160 to 100 Hz) |
| Brace raised (yours only) | Brace pose | Short square blip |
| Round won or lost | Banner in accent or danger colour | Rising sweep (won) or falling saw (lost) |
| Tap on result panel | Next intro card | Square blip (`SFX.advance`) |

Audio sources and licences: all sound is synthesised in the browser from `src/sfx.ts` (nothing to license). Music is the procedural `floppyKnights` preset (118 bpm, volume 0.19, `packages/core/src/music-presets.ts`), on only while a round is in the "fighting" mode and silent in banner, pause, results and ads (`music.update`). Not checked: how this sits with the recorded-audio-only rule applied to Merge Dock for Playgama (commit 1370503 subject, "recorded CC0 sound and music only, no synthesised audio (Playgama 3.3.1, 3.3.2)"). If this game goes to Playgama, that rule needs checking. Loudness has not been measured.

### 4.3 Shareable moments

Built for it: none specifically. Natural candidates are a head hit that sends a knight flying with feathers, and a ring-out fall; there is no replay, slow motion or screenshot button. Store assets: `games/ragdoll-duel/store/thumbnail-1080.png` and three screenshots; `release/itch-covers/ragdoll-duel-cover-*.png` in four sizes exist. No GIF cover exists for this game (`release/itch-gif-covers/` holds five other games). Whether the covers read at 150 px is not known yet (thumbnail test, 5 people).

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS draws the scene with plain shapes (`src/render.ts`); planck (Box2D) runs the physics, imported directly with `toPixels` from `@bg/physics`. Why physics: balance, wobble and falling over are the whole game. Core parts used: `Game`, `FixedStep`, `Rng`, `GameAudio`, `MuteButton`, `MusicBed`, `TeachOverlay`, themed `Button`, `drawPanel`; `@bg/ai` `Opponent`; `@bg/portal` `RunBreaks`. The sim (`src/sim/`) has no rendering, runs at a fixed 60 Hz, and `Match` is deterministic for the same actions (tested). In the live game the rival's random stream is seeded from `Date.now()`, so live matches differ. Determinism matters here for the bot tests, not for the player; no replay feature uses it. AI observations are a fixed 6-number vector (`observe`, `src/sim/ai.ts`).

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.2 s to first drawn screen, 271 KB transferred (25 Nov, before the 26 Nov changes; throttled Chromium, not a real phone) | `node e2e/perf-report.mjs`, results in `docs/display-test-perf.md` |
| Frame rate | 60 fps | Frame median 16.7 ms, p95 16.8 ms on the idle first screen (not during a fight) | same |
| Bundle size | 918 KB gzip per build | Bundle for this game not listed separately; all 90 portal builds are within budget, largest 311 KB gzip (`docs/performance.md`) | `npm run perf:bundle` |
| Memory | Not set | Not known yet | Test: Chrome heap snapshot after 10 matches |
| Worst-case entities | Not set | 19 physics bodies and 16 joints (2 x 9 bodies, 2 x 8 joints, platform); up to 22 feathers per head hit, each living 0.8 to 1.5 s | Counted from `src/sim/fighter.ts`, `src/render.ts` |

Frame time during a fight on a real low-end phone is not known yet. Test: `npm run test:display:perf` extended to start a fight, then a phone check.

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 3 rivals, 1 pillow, 1 arena, best of three | In | Built |
| Sound cues, music, mute, ghost-hand teach, RunBreaks | In (26 Nov) | Listed in status log |
| Phone check of the Poki-ready pass | Next | Thumbnail and screenshots exist, the phone check does not |
| Round timer and hit count on the HUD | Not planned yet | Found in this doc: the timeout rule depends on both and neither is shown |
| Daily bout, day streak, achievements, tabard colours (#250) | In (29 Nov) | Return loop on the shared `Meta`; tests in `src/meta.test.ts`, display test `e2e/return-loop.spec.ts` |
| 6 to 8 weapons, hazard arenas, 8 to 10 rival ladder with unlocks | Planned | Status log: content is thin (score line 8). The ladder was part of #250 and stays here: it needs rivals, balance runs and art |
| A/D lean, swipe-up jump, local 2-player | Planned | Not built |
| Rewarded ads (retry a lost fight), trained AI | Planned | Hand-written rivals ship first; train only if playtests call the AI dull |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Tab hidden pauses in banner or fighting (`onVisibility`); upright phone (`game.blocked`) pauses; `onAdStart` sets `game.paused` and mutes; resume waits for a tap and runs no ad. `gameplayStart` is called on the intro tap and resume, `gameplayStop` on pause and match end |
| Ad calls | `portal.commercialBreak()` via `RunBreaks` only; `rewardedBreak` unused |
| Saved data (keys, contents) | Namespace `floppy-knights`: `progress-v1` = `{ rival, wins }`, written when a match is won; the teach flag (`first-swing`); `meta` (shared `Meta` record: streak, daily, achievements, collected colours) and `tabard` (chosen colour); mute setting (shared `GameAudio`) |
| Storage blocked | `SafeStorage` keeps values in memory for the session, so progress is lost on reload; the game still runs |
| Age rating | No rating declaration recorded for this game. Content is cartoon pillow knock-outs with no blood. CrazyGames checklist asks for PEGI-12 (`docs/crazygames-checklist.md`) |

## 6. Document quality

### 6.1 Glossary and exact names

- **Match:** best of three rounds (`roundsToWin: 2`). **Round:** ends on knockdown, ring-out or 30 s.
- **Balance:** 0 to 1 per knight; drained by hits, refilled over time; scales joint strength (0.35 + 0.65 x balance) and upright torque.
- **Swing phases:** windup 0.16 s, strike 0.20 s, recover 0.24 s. **Brace:** guard pose, only when no swing is in progress.
- **Knockdown / ring-out / timeout:** see 1.1 step 5. **Timeout winner:** more hits landed; on a tie, higher balance (the player wins an exact tie).
- **Rival:** one of Sir Wobble, Lady Flop, Baron Noodle (`RIVALS`). **Pillow:** a sensor shape on the forearm; hits are detected by overlap during a strike.
- Units: metres (y down) in the sim, 50 px per metre before the 1.3 zoom; design stage 1280 x 720 px.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Round: banner "Knockout!", "Ring out!" or "Time!" in the danger colour, the fall plays 1.6 s, next round starts. Match: "Flattened!" panel, tap = rematch against the same rival; progress is unchanged |
| Restart mid-run | No restart control. Pause then resume only; leaving the page loses the match (progress is written only on a match win) |
| Tab hidden or ad playing | Hidden tab pauses in banner or fighting, not during the 1.6 s fall, intro or result panel. Ad: game paused and muted, mode "busy" until it ends, then the next intro card waits for a tap |
| Ad fails to load | `RunBreaks.beforeNextRun` swallows the error and returns false; the next match starts normally |
| Storage blocked or save corrupt | Blocked: in-memory fallback. Wrong basic type (for example a number): defaults. Not handled, from reading `SafeStorage` and `clampRival`: a stored object that lacks `rival` gives a NaN index and `RIVALS[NaN]` is undefined, which would throw at start (not run) |
| Resize or rotate | Layout recomputed from `viewWidth`; physics unaffected; upright touch device shows the rotate notice and pauses a fight |
| Double tap or key mash | A tap during a swing is dropped (no buffer), so spamming gives at most one swing per 0.6 s. On result panels the first tap moves the mode to "busy" and later taps are ignored |
| Soft-lock possible? | Not found: each round has a winner by 30 s (timeout picks by hits, then balance), so a match ends in at most 3 rounds. The intro card ignores taps until the SDK is ready (up to 8 s) |

### 6.3 Success measures

All are proposed targets (not yet measured). The Stage 3 lines are from [game-quality-framework.md](../game-quality-framework.md).

| Measure | Pass line | How measured |
|---|---|---|
| Start unaided | 4 of 5 cold testers swing within 30 s of load without help | Silent recording; or `?playtest=1` once wired in (`packages/core/src/playtest.ts`; only five other games call `attachPlaytest` today) |
| Second match | 3 of 5 testers start a second match | Same |
| Median session | 8 minutes or more | Same; portal dashboard after launch |
| Time to first hit | Under 10 s from the intro tap | Stopwatch in the cold playtest |
| Rival understanding | 4 of 5 can say how a round ends after one match | Post-play question |
| Bot ordering still holds after any tuning | Win-rate floors in `match.test.ts` pass | `npm test` from PowerShell |

### 6.4 Status, risks and open questions

Doc type: as-built, 2026-11-27, commit e9c712f. The status log says "about 10 bodies" and "Body count not recounted"; the code has 9.

| Risk or question | Test that would answer it |
|---|---|
| Hold-to-brace always swings first and cannot be reactive; the rival braces instantly | Self-play with a stopwatch; a bot that presses only on rival windup and compares block rate |
| Possible dominant strategy: swing once, then brace until 30 s runs out (blocked hits still count for the timeout) | Bot "swing then brace" against each rival over 30 rounds |
| The 30 s timer and hit counts are hidden, yet decide a timeout | Cold playtest question "why did you lose that round?" |
| No reduced-motion setting; shake up to 14 units | Add `prefers-reduced-motion` handling as in `games/stunt-builder/src/play.ts` |
| Thin content: 1 arena, 1 weapon, 3 rivals; after rival 3 nothing changes | Cold playtest: do testers start a match after "Champion!"? |
| Corrupt save with a missing `rival` field would crash at start | Unit test that loads `{}` and `{"wins":1}` |
| Synthesised audio may fail a recorded-audio rule on some portals | Read each target portal's audio rule before submission |
| Real low-end phone frame time during a fight is unknown | Phone test, portrait and landscape, with the fight running |
| Whether a person finds the loop fun with no meta | Cold playtest, 5 people, `?playtest=1` |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook sentence is verb-led, names the twist (tap swing, hold brace, topple a floppy knight) and is repeatable in one breath |
| 0.2 | 1 | Landscape-only and a 98 s match upper bound are stated, but the target session length and phone versus desktop mix are not known yet |
| 0.3 | 1 | Names Drunken Duel from general knowledge and states no hook check exists; no verified competitor comparison |
| 1.1 | 2 | Table in 1.1 gives timings, sounds, feather counts and rewards for each step |
| 1.2 | 1 | Gives the intent and two bot assertions, but "fun alone" is untested with people (test named) |
| 1.3 | 2 | Lists swing, wait and brace trade-offs with numbers, the best known strategy, and records the swing-before-brace finding |
| 1.4 | 2 | 1.4 table gives frame step, phases, impulses, thresholds, shake and states that there is no hit-stop or buffer |
| 1.5 | 1 | Rival table is complete but there is no curve test and the doc admits nothing stops one strategy |
| 2.1 | 1 | Table filled, but times are estimates and the unlock arc is only three rivals |
| 2.2 | 1 | Gives an upper bound and replay drivers; first session and runs per session are not known yet |
| 2.3 | 2 | 2.3 table has trigger and interval for each reward |
| 2.4 | 2 | Gives who triggers ads, the cadence (every second match, 90 s gap), failure behaviour and the itch no-ad driver |
| 3.1 | 1 | Gives 2.2 s load, the dead-tap-until-SDK case (8 s worst case), 1.1 s to first swing and the teaching demo, but time to first reward is only an estimate |
| 3.2 | 2 | Two wireframes from the UI code, sizes, priority list and the admitted 30 px names |
| 3.3 | 2 | 3.3 table states what is done and what is not, including the missing reduced-motion option |
| 3.4 | 1 | Device table is complete, but iframe results for this game were not rerun |
| 4.1 | 2 | Brief values, palette hex values and how balance links to look and mechanic |
| 4.2 | 2 | Per-action feedback table with sounds and counts; audio sources and the Playgama caveat stated; loudness unmeasured is admitted |
| 4.3 | 1 | Admits no built-in shareable moments; candidates and covers listed but untested |
| 5.1 | 2 | Says why physics, which core parts, what is deterministic and why it matters here |
| 5.2 | 1 | Load and frame figures cited, but taken before the 26 Nov changes, idle screen only, no memory figure, bundle size not per game |
| 5.3 | 1 | Table orders in, next and planned items and adds the missing HUD timer, but several reasons are only "not built" and nothing is ranked by effort |
| 5.4 | 2 | 5.4 table covers pause, ad calls, save keys, storage blocked and rating gap |
| 6.1 | 2 | Glossary defines match, round, balance, phases and units; no banned words in prose |
| 6.2 | 2 | 6.2 lists all eight situations with real behaviour including an unhandled corrupt-save case |
| 6.3 | 1 | Pass lines given but they are proposed, and `?playtest=1` is not wired into this game |
| 6.4 | 2 | States as-built, date, ranked risks, each open question paired with a test |

**Total:** 42 of 54 (78%). **Result:** pass. **Gaps to close:** Doc: 0.2, 0.3, 1.2, 1.5, 2.1, 2.2, 3.1, 3.4, 4.3, 5.2, 5.3, 6.3 are 1 because no player or hook check exists and some measurements are old (run the cold playtest, hook check, iframe test and a fight-time frame measurement, then update). Game: (1) show the round timer and hit counts, and let a held press brace without swinging first; (2) add `prefers-reduced-motion` and fix the 30 px names; (3) validate the save per field and add content or a picker so a returning player has something after "Champion!".
