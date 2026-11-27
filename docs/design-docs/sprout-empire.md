# Sprout Empire design doc

- **Folder:** `games/sprout-empire`
- **Doc type:** as-built (written from the code on 2026-11-27; the game was built first)
- **Last checked against the code:** 2026-11-27, commit e9c712f
- **Owner:** Dan Peck
- **Related:** status log [docs/games/sprout-empire.md](../games/sprout-empire.md) (and the shared [third-set-games.md](../games/third-set-games.md), whose Sprout Empire row is from 25 Nov)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

No real player has played this game. Every balance statement comes from `TUNING` in `src/sim/farm.ts`, the pacing bot in `src/sim/player.ts` (run by `src/sim/farm.test.ts`, 18 tests passing on 2026-11-27) or from an ad-hoc script run on 2026-11-27 that is not in the repo (called "the season script" below: the same bot with a fixed tap rate, run for 8 simulated hours, recording the time of each festival). Where this doc and the status log disagree, the code was trusted; see 6.4.

## 0. Concept

- **Hook (one sentence, verb-led):** Tap ripe plots to harvest, spend the coins on plots, barns, sprinklers and markets, then hold a festival that resets the farm for a permanent bonus.
- **Audience and session:** Not known yet who this is for. Built for a landscape phone or desktop (`orientation: "landscape"`, `src/main.ts`). A first festival takes about 17 minutes for the pacing bot (1020 s at 3 taps per second, `farm.test.ts` report), so a first session is meant to be 15 to 30 minutes (test band). The farm saves and earns offline for up to 8 hours. Played in an itch.io iframe: only `build:itch` and `.env.itch` exist. Test that would settle audience and session length: a cold playtest of 5 players (6.3).
- **Nearest live games and the difference:** No hook check has been done for this game ([research/hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers the second set only), so nothing below was verified on a portal. (1) Our own Pebble Colony (`games/idle-colony`): same economy shape, whose hook check already found "no real difference in the pitch" against Asteroid Tycoon; Sprout Empire reuses its pacing tests and save format ([plan-itch-third-set.md](../plan-itch-third-set.md)). (2) The general cosy farm-clicker genre on CrazyGames and itch.io: not looked up. What this does differently: only the theme (a farm) and the season festival that resets everything for a flat +25% bonus. That is not a strong hook; the plan names it ("the idle genre is crowded"). Test: the 10-minute competitor play from the hook-check "next step", for three farm idlers.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| Wait | Looks at the plots; a plot grows from empty to ready | Each plot has a bar that fills and a green circle that grows (radius 10 to 34 px) | 8 s per plot with no sprinklers (`growSeconds`), 5.7 s with 5 sprinklers | None |
| Harvest | Taps a ready plot (a gold bar and a large orange circle) | Plot pulses (+14% scale for 0.28 s), 10 gold particles (fewer when several plots pay in one frame, never under 2), a "+2" coin pop-up (0.9 s, shows one decimal when the value is fractional), `harvest.ogg` at volume 0.5 | One tap | 2 coins (x market and season multipliers) |
| Spend | Taps a shop button when the coin count reaches its cost | Burst of 14 particles (22 for barn and market), small shake, `buy.ogg`; an unaffordable tap plays `nobuy.ogg` only | Bot: 48 purchases in the first hour, so one about every 75 s on average (arithmetic); longest wait 207 s | A plot, barn, sprinkler or market |
| Goal | Watches "Season 1 · 840 / 2400 earned" and the bar | Progress bar turns green when the goal is met and a Festival button appears | About 17 minutes for the first season (bot) | Festival |

### 1.2 Why one loop is fun on its own

Whether tapping a plot is satisfying by itself is not known yet. What the numbers say is that tapping stops mattering early: the pacing bot at 0.5 taps per second reaches its first festival at 1065 s and at 3 taps per second at 1020 s, a 4% difference (`farm.test.ts` report and the season script). A single barn (100 coins) harvests 0.7 plots per second, more than a person can tap with 5 or fewer plots (5 plots yield 0.625 ready plots per second at most). After the first few minutes the game is waiting and buying, not tapping. The test that would settle it: a cold playtest where players say whether they kept tapping after the first barn, with taps per minute logged through `?playtest=1`.

### 1.3 Choices and risk versus reward

The choices are what to buy next from four items (plot, barn, sprinkler, market) and when to press Festival. There is no risk: nothing can be lost, spending never hurts and the festival is always a gain. The best strategy found by the bot is fixed: plots first up to `4 + 2 x barns`, then barns, then sprinklers (up to one per plot), then markets (`nextPurchase` in `src/sim/player.ts`). It is not the only one but no test checks any other order, so whether a different order is faster is not known yet. Every purchase is permanently good, so the only decision is order, and order differences are small. A real trade-off is missing; see 6.4.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Harvest | Tap a plot; only a ready plot pays. A tap on an unready plot does nothing visible or audible | `tap()` in `src/sim/farm.ts`, `onTap` in `src/play.ts` |
| Plot size and grid | 150 px squares, 22 px gap, 4 columns, start at (70, 170) design px | `src/play.ts` |
| Shop buttons | 320 x 88 px at x 880 to 1200, y centres 196, 300, 404, 508; Festival at 612 | `src/play.ts`, `src/theme.ts` (`buttonHeight` 88) |
| Growth | 8 s per plot; each sprinkler adds 10% of base speed | `TUNING.growSeconds`, `sprinklerBoost` |
| Harvest value | 2 x (1 + 0.2 x markets) x (1 + 0.25 x season) | `harvestValue()` |
| Barn | Each barn auto-harvests 0.7 ready plots per second, longest-waiting plot first | `TUNING.barnRate`, `advance()` |
| Costs | Plot 10 x 1.6 per extra plot; sprinkler 60 x 1.5; barn 100 x 1.5; market 500 x 1.7 (per owned) | `TUNING` |
| Plot cap | 12 plots (3 rows of 4) | `TUNING.maxPlots` |
| Frame step | Variable step, `dt` clamped to 0.1 s by `Game` | `packages/core/src/game.ts` |
| Input to response | Taps act on the frame they are read (`input.pressed`); not measured on a device | `src/play.ts` |
| Forgiveness | A plot stays ready until harvested (it never spoils); a coin tick cannot be missed | `advance()` clamps progress at 1 |
| Shake | Purchases 0.12 to 0.25 trauma, festival 0.7; zero when `prefers-reduced-motion` is set | `src/play.ts` (`Shake(12, 0, 2.5, ...)`) |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Season goal | 2400 coins earned in season 1, times 2.2 each season: 2400, 5280, 11616, 25555, 56221, 123687 | `seasonGoal()` in `src/sim/farm.ts` |
| Season bonus | Everything sells for +25% per completed season (1.25x in season 2, 1.5x in season 3, and so on) | `seasonMultiplier()` |
| Season length (season script, 0.5 taps/s) | 1063, 1305, 1670, 2228, 3167, 4781 s (17.7, 21.8, 27.8, 37.1, 52.8, 79.7 minutes); each season about 1.2 to 1.5x longer than the last | ad-hoc season script, not in the repo |
| Same at 3 taps/s | 1017, 1267, 1640, 2201, 3143, 4759 s | same script |
| Content | 4 purchase types, no events, no new crops, no levels | `src/sim/farm.ts` |

Nothing stops one strategy working forever, and nothing needs to: the game has one strategy. Season length grows faster than the bonus, so the game slows until a person stops. No difficulty-curve test for this game exists in [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md); the nearest evidence is the pacing tests in `farm.test.ts`: first buy under 30 s (bot: 17.2 s), first festival between 15 and 30 minutes (bot: 17.0 minutes), light tapper's longest wait under 240 s (bot: 207 s).

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | 3 plots, the four shop buttons (plot at 10 coins is the only affordable one for a while); first harvest 8 s after Play, first buy at about 17 s (bot at 3 taps per second) | Nothing to unlock |
| Minute 5 | More plots and the first barns, bot-driven (the bot makes 48 purchases in an hour); not measured at exactly minute 5 | Coins |
| Minute 15 | The goal bar is close to full; first Festival at about 17 minutes (bot) | Earning 2400 coins in the season |

Nothing is locked: every shop item is on screen from the first second. The only unlock is the next season (a higher goal and a 1.25x multiplier). Minute 5 and minute 15 contents are from the bot, not a person.

### 2.2 Playtime and replay

Expected first session, runs per session and hours to see everything: not known yet. From the bot: first festival at 17 minutes; the first six festivals take about 3.7 hours at 0.5 taps per second (sum of the season script's durations: 1063 + 1305 + 1670 + 2228 + 3167 + 4781 s). There is no end, so "everything" has no hour count; the content (four buildings) is seen in the first 20 minutes. Replay drivers: the next season's goal, offline earnings for up to 8 hours (`offlineCapSeconds`) that make a return worthwhile, and the saved farm. There is no daily reward, no events and no second mode. Test: day-2 return rate across 5 players (6.3).

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| +2 coins, pop-up, burst, sound | Harvesting a ready plot (by tap or by barn) | Up to 0.375 per second for 3 plots; a barn adds 0.7 per second |
| New plot, barn, sprinkler or market | Spending coins | Bot: 48 purchases in the first hour; longest gap 207 s |
| "Season N!" burst, big shake, `festival.ogg`, +25% multiplier | Pressing Festival at the goal | First at about 17 minutes, then every 21 to 80 minutes (season script) |
| "Welcome back: +N coins" line on the title | Returning after 60 s or more with barns | Per return; zero for a farm with no barns |

Short-term hits (a tap every few seconds) are balanced against a 17 to 80 minute goal. The gaps are large; the longest bot wait without a purchase is 207 s.

### 2.4 Monetisation

Where ads sit: `portal.commercialBreak()` is called once each time Festival is pressed (`doFestival` in `src/play.ts`), with no `RunBreaks` limit and no minimum gap. The player triggers it, at a natural pause, after the burst has played. The first one cannot happen before about 17 minutes (bot), so none in the first minute. A failed ad cannot block play (`.catch(() => undefined)`). There are no rewarded ads and no purchases. On the itch build the driver has no ads (`packages/portal/src/itch.ts`). The festival reset is the only break point and the design does not favour paying. Not decided: whether later seasons (21 to 80 minutes apart) should skip the break. Pressing Festival twice cannot show two ads, because the second call fails the goal check and returns.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.8 s to the first drawn screen in the 25 Nov display test (Chromium, CPU slowed 4x, 4 Mbit/s, 70 ms latency; [display-test-perf.md](../display-test-perf.md)). First input is a tap on Play. First reward: at least 8 s after Play (a new farm starts with all plots at 0 and each needs 8 s to grow), then the first harvest tap pays 2 coins.
- What teaches the game (no wall of text): the title card has four short lines; a ghost hand taps the first ready plot with the label "Tap a ready plot to harvest" (`TeachOverlay` id `first-harvest`, `src/teach-plan.ts`, `src/play.ts`). The hand only appears once a plot is ready, so for the first 8 s the player sees three empty plots filling with no prompt. It has a Skip button at design (900, 20) and never shows on a save that already has play time. The shop and festival are not taught: costs are on the buttons and the Festival button appears by itself at the goal.

### 3.2 Screens and hierarchy

Screen list: title (Play, plus a "Welcome back" line after an away return), farm (play), pause (small card, tap to resume). There is no end-of-run screen because the game has no run end: the equivalent moment is the festival, shown below.

```
Farm screen (1280 x 720 design px)
+--------------------------------------------------------------------------------+
|  +-----------------------------------------------------------+   [Skip]  [MUTE] |
|  | 1234 coins                (44 px)                           |  first    88x88 |
|  | Season 1  ·  840 / 2400 earned                  (31 px)     |  run only       |
|  | 2.4 per harvest · 6 plots · 1 barns             (31 px)     |                 |
|  | [=================--------------------------]  goal bar      |                 |
|  +-----------------------------------------------------------+                  |
|   +------+ +------+ +------+ +------+                     +------------------+ |
|   | (o)  | |  o   | |      | |      |                     | Plot   41        | |
|   |ready | | grow | |  .   | |      |                     +------------------+ |
|   |====  | |==--  | |-     | |      |                     | Barn   150       | |
|   +------+ +------+ +------+ +------+                     +------------------+ |
|   +------+ +------+                                        | Sprinkler  60    | |
|   | ...  | | ...  |   (up to 12 plots, 3 rows of 4;          +------------------+ |
|   +------+ +------+    rows end at y = 664)                 | Market  500      | |
|                                                             +------------------+ |
|                                                             | Festival · seas 2| |
|                                                             +------------------+ |
+--------------------------------------------------------------------------------+
Plots 150 px, gap 22 px, grid at (70,170). Shop 320 x 88 px buttons at x 880 to 1200, 104 px apart. Festival (y 612) shows only when the goal is met.
```

```
Festival moment (no end-of-run screen exists; this is the nearest equivalent)
+--------------------------------------------------------------------------------+
| Season 2 · 0 / 5280 earned          0 coins (farm already reset)       [MUTE]  |
|                                                                                |
|        *  *    +  *      "Season 2!"  (34 px pop-up at (640,330))   *  +       |
|     *   gold, orange, white, green and blue particles burst from the            |
|         Festival button (70) and the screen centre (60); screen shakes 0.7      |
|                                                                                |
|    [3 empty plots, no buildings]            [shop prices back to starting      |
|                                              prices, e.g. Plot 10, Barn 100]   |
+--------------------------------------------------------------------------------+
Then portal.commercialBreak() runs (no-op on itch). There is no summary card, no confirmation and no stats screen.
```

What the player must read, in priority order: (1) which plots are ready (orange circle, gold bar, lighter soil); (2) the coin count (44 px); (3) shop costs on the buttons; (4) season progress text and bar (31 px); (5) per-harvest value and building counts (31 px). Sizes are at or above the 31 px floor in [design-system.md](../design-system.md); buttons are 88 px tall (`buttonHeight`). The shop buttons look the same whether or not the player can afford them (see 3.3).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Ready is told by colour (soil lighter, circle orange `#fe745b`, bar gold) and also by size (ready circle radius 34, growing circle up to 34 only at the very end). The goal bar is green when met and a text Festival button appears | A growing plot at 95% and a ready plot are close in size; the difference is mostly colour and the full bar. Not tested with a simulator |
| Text size | Coins 44, season and rate text 31, title 88, body 32 design px | No text-scale setting |
| Controls | Tap, mouse; Esc or P pauses; M mutes | No keyboard harvest or buy. Space is the shared action key, so it acts as a click at the last pointer position (can harvest or buy whatever is under it), which is accidental rather than designed |
| Audio cues | Harvest, buy, refused buy and festival each have a sound | The refused buy has no visual (the button does not grey out or flash), so a muted player gets no feedback; M and the 88 px button mute |
| Motion | Shake and particles; shake is zero when the system asks for reduced motion (`prefers-reduced-motion`) | Particles and pop-ups are not turned off by that setting. No in-game setting |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone, landscape | Tap | Portrait on touch shows the rotate notice and pauses (`game.blocked`). Layout passed on 800x450, iPad landscape, iPhone 15 and iPhone SE landscape ([display-test-findings.md](../display-test-findings.md)). Real phone tap feel not known yet |
| Desktop | Mouse click | Esc or P pauses, M mutes |
| Iframe | Same canvas; world widens up to 21:9 (`fit: "expand"`) | The HUD and shop sit at fixed design coordinates (x 880 to 1200), so on a wide screen the right edge of the screen is empty; the Skip and mute buttons anchor differently (mute at 1176, fixed). Not checked at a specific portal iframe size |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy): setting `forest`, mood `cosy`, mode `light`, energy `low`, `actionShift` 30 (`scripts/design/briefs.mjs`). Palette from `src/theme.ts`: pale green background `#d4edce`, dark ink text `#0f190c`, gold primary `#7d5e07`, blue accent `#03598f`. Fonts Baloo 2 (display) and Nunito (body). Soil is the wood material, ready crops are the fire material (orange), growing crops are the grass entity (green). The mechanic is "wait, then harvest", so the soft light palette keeps the screen calm and makes the orange ready circle the one loud thing: it tells the player where to tap. The art is flat rounded squares and circles, no sprites; the plan's "plant" step does not exist.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Harvest by tap | Pulse on the plot, 10 gold particles (2 to 10 when several pay at once), "+N" pop-up | `harvest.ogg`, volume 0.5 |
| Harvest by barn | Same effects with smaller bursts, no shake | None (no sound per barn harvest) |
| Buy | 14 particles (22 for barn or market) at the button, pulse on a new plot, shake 0.12 (0.25 for barn or market) | `buy.ogg`, volume 0.6 |
| Cannot afford | Nothing | `nobuy.ogg`, volume 0.5 |
| Festival | 70 particles from the button and 60 from the centre, "Season N!" pop-up, shake 0.7 | `festival.ogg`, volume 0.7 |
| Mute | Button shows state; M works on every screen | Silences samples and music |

Audio sources and licences: four samples in `public/sfx/` that the code comments call Kenney Interface Sounds (CC0); no licence file ships with them ([third-set-games.md](../games/third-set-games.md) item S3-29, unconfirmed). Synth fallbacks if a file fails. Music is generated in code (`sproutEmpire` preset, major, 80 bpm, energy 0.3, volume 0.16; `packages/core/src/music-presets.ts`), on only in farm mode while not paused. Silent on purpose: title, pause. Nobody has listened to the music or the mix; loudness is not measured. Popups, particles and pulses are capped (12, 240 and one per plot).

### 4.3 Shareable moments

The festival burst (70 plus 60 particles, "Season N!", shake) is the only built moment. A full 12-plot farm of orange circles is a plausible screenshot but unconfirmed. No capture feature. Four static covers exist in `release/itch-covers/` (`sprout-empire-cover-*.png`); whether a preview video exists for this game was not checked. Not known yet whether any frame is worth sharing. Test: ask 5 playtesters which moment they would send to a friend.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS 2D through `Game` from `@bg/core`; the farm is drawn with one `Graphics` cleared and redrawn every frame (`draw()` in `src/play.ts`). No physics. The sim is `src/sim/farm.ts`, pure TypeScript with no randomness at all, so identical inputs always give an identical farm. Shared core used: `Game`, `GameAudio`, `MuteButton`, `MusicBed`, `TeachOverlay`, `Particles`, `Shake`, `Button`, `drawPanel`. The step is variable (`advance(farm, dt)` with `dt` up to 0.1 s); production is linear in elapsed time, so frame rate does not change totals except for float rounding (tested for the sibling game, [performance.md](../performance.md); not for this one). Offline time reuses the live code in 0.25 s steps (`advanceBy`), and a test checks live and offline totals match within 6 decimal places for a 2-barn farm (`farm.test.ts`). Why it matters: a deterministic economy lets bots test pacing without a person.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.8 s to first drawn screen (254 KB transferred), simulated low-end phone | `node e2e/perf-report.mjs`, 2026-11-25 ([display-test-perf.md](../display-test-perf.md)) |
| Frame rate | 60 fps (16.7 ms) | Median 16.7 ms, p95 16.7 ms on the idle first screen only; not measured with 12 plots and particles | same report |
| Bundle size | 918 KB gzip per build | Per-game figure not recorded; largest of 90 portal builds 311 KB, most 280 to 300 KB | `npm run perf:bundle`, 2026-11-25 ([performance.md](../performance.md)) |
| Worst-case entities | 12 plots, 240 particles, 12 pop-ups | Caps in `src/fx.ts` and `TUNING.maxPlots` | code |
| Offline catch-up cost | 8 h in 0.25 s steps = 115,200 steps on load | Not timed; test: time `advanceBy(farm, 28800)` on a throttled CPU | none |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 12 plots, 4 purchases, season goals, festival, offline earnings, saves | In | The whole game |
| Mute, music, juice, ghost-hand demo | In | Added 26 Nov (status log) |
| Plant step (tap to plant and harvest) | Cut | Plots regrow by themselves (`src/sim/farm.ts` design note); simpler, but one less decision |
| Run-end break through `RunBreaks` | Not built | `commercialBreak` is called directly at each festival |
| Affordability feedback on shop buttons | Next | Gap in 3.3 |
| A real trade-off or choice (crop types, one-time upgrades) | Next | Gap in 1.3 |
| Confirmation or summary on Festival | Next | Gap in 3.2 |
| Plot cap economy retune | Next | Third-set doc: it would restore the 180 s longest-wait band |

All of it is small enough for one person.

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | A hidden tab pauses farm mode, saves, and on return credits the time away with the same code as offline play (up to 8 h). Window blur alone does not pause. An ad sets `game.paused`. The rotate notice pauses the run. Time in the manual pause card is not credited, but time with the tab hidden is, even from the pause or title screen |
| Ad calls | `commercialBreak()` once per festival, no cap; `gameplayStart`/`gameplayStop` around farm mode |
| Saved data (keys, contents) | `farm` (the whole farm plus `lastSeen` in ms) written every 5 s, on pause, on each purchase, on festival, on tab hide and on page hide; `taught:first-harvest` (boolean). Through `game.storage` and the portal save backend |
| Storage blocked | `SafeStorage` falls back to memory; `save()` is in try/catch. The farm plays for the visit and is lost on close; offline earnings will not exist |
| Age rating | Not set or checked. No violence, no chat, no personal data; the footer says "saves your farm in this browser. No personal information is collected." |

## 6. Document quality

### 6.1 Glossary and exact names

- **Plot:** one growing square; progress 0 (empty) to 1 (ready) in `Farm.plots[]`.
- **Harvest:** a ready plot sold for coins (by tap or barn); resets that plot to 0.
- **Barn, sprinkler, market:** counts in `Farm`. Barn: automatic harvest. Sprinkler: faster growth. Market: higher sale price.
- **Season:** number starting at 0 (shown to the player as Season 1). **Season goal:** coins earned this season (`seasonEarned`), not coins held.
- **Festival:** the reset: coins, plots, buildings and `seasonEarned` go back to the start, `season` goes up by 1 (`festival()` in `src/sim/farm.ts`).
- **Offline earnings:** `advanceBy(farm, seconds)`, capped at 8 hours.
- **Casual and light player:** the pacing bot tapping at 3 and 0.5 taps per second.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | There is no losing. The worst outcome is stalling when nothing is affordable |
| Restart mid-run | No restart or reset button. Esc or P pauses (no Menu, no restart); a farm can only be reset by the festival or by clearing browser data |
| Tab hidden or ad playing | Hidden: pause card, save, and the time away is credited on return. Ad: scene frozen, audio muted, no credit for ad time |
| Ad fails to load | `commercialBreak()` rejection is swallowed; play continues at once |
| Storage blocked or save corrupt | Blocked: memory only. Corrupt: `SafeStorage.get` returns the fallback if the JSON is invalid or the basic type differs. A farm object with the right type but bad fields passes: `load()` checks only that `plots` is a non-empty array and truncates it to 12; a string in `coins` would not be caught. Not tested |
| Resize or rotate | Canvas refits. Portrait on touch pauses and shows the rotate notice |
| Double tap or key mash | A harvest needs a ready plot, so a double tap pays once. Festival twice pays once (goal check fails the second time, no second ad). Shop mashing buys one item per tap and plays `nobuy.ogg` when out of coins |
| Soft-lock possible? | One case: a brand-new farm that is never tapped earns nothing (no barns, so nothing harvests; confirmed by the season script: no festival in 8 hours at 0 taps). It is recoverable with one tap. With barns, progress never stops. A system clock moved forward credits up to 8 h of barn earnings (not guarded) |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| First harvest | At least 4 of 5 new players tap a ready plot within 20 s of Play | `?playtest=1` in a cold playtest ([game-quality-framework.md](../game-quality-framework.md) Stage 3); not run yet |
| First purchase | Under 30 s for a casual player | `farm.test.ts` (bot passes at 17.2 s); players not measured |
| First festival | 15 to 30 minutes | `farm.test.ts` (bot passes at 17.0 minutes); players not measured |
| Longest wait | Under 240 s for a light tapper | `farm.test.ts` (bot passes at 207 s) |
| Return | At least 2 of 5 players return on day 2 | Not measured; needs a returning cohort |
| Tapping matters | Light and casual bots differ by more than 10% to first festival | Season script shows 4%: fails; a design target, not a test |
| Load | Under 5 s | Display test, 2.8 s |

### 6.4 Status, risks and open questions

Doc type: as-built, 2026-11-27. Differences from the status log, trusted from the code: (a) Space is not ignored; it counts as a click at the last pointer position. (b) The status log says the first festival comes at 15 to 30 minutes with "the dev bot"; the bot report gives 1020 s (17.0 minutes) casual and 1065 s light. (c) "Offline earnings" also run on the tab-hidden path, including from the title and pause screens.

| Risk or question | Test that would answer it |
|---|---|
| Tapping is irrelevant after the first barns (4% difference to first festival between 0.5 and 3 taps per second) and a barn out-harvests 5 plots of tapping | Playtest: do players keep tapping after the first barn? Design fix: make taps matter (a combo or golden crop) |
| Seasons get longer, 17.7 to 79.7 minutes by season 6, and the reset removes everything, so late seasons repeat early ones more slowly | Playtest: where do players stop? Re-run the season script after any economy change |
| The first 8 s have nothing to tap and no prompt (the ghost hand waits for a ready plot) | Playtest: how many new players tap an empty plot or leave in the first 15 s? Fix: start the first plot at 1 |
| Shop buttons do not show affordability, and the refused buy has no visual | Playtest or screenshot check; fix: grey out |
| No choice or trade-off between purchases (all good, only order differs) | Try an alternate bot order and compare the first festival time |
| Same shape as Pebble Colony and the genre; thin hook | Hook check against 3 live farm idlers |
| Festival ad break on every festival with no `RunBreaks` cap | Decide cap per portal when a portal build exists |
| Corrupt farm fields (right type, bad values) are not validated | Write a save with `coins` as a string and reload |
| A moved system clock credits up to 8 h | Accept for a single-player game or cap by session |
| Sound licence unconfirmed | Add the Kenney licence file (S3-29) |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | One verb-led sentence names the loop and the festival reset twist |
| 0.2 | 1 | Device, orientation, session band and iframe given, but audience is "not known yet" |
| 0.3 | 1 | Names Pebble Colony and the genre, cites the sibling hook check, but no hook check for this game and no live game verified |
| 1.1 | 2 | Loop table with timings, particle counts, sounds and coin values per step |
| 1.2 | 1 | Gives the 4% bot finding and names the test, but the fun itself is unmeasured |
| 1.3 | 2 | States the bot's fixed best order, that nothing is risky, and that the trade-off is missing |
| 1.4 | 2 | Table with sizes, costs, growth, barn rate, shake and the absence of forgiveness windows; input latency marked unmeasured |
| 1.5 | 2 | Goal table, season lengths from a script and pacing test links; the missing curve test is named |
| 2.1 | 1 | Table is filled from the bot; minute 5 is not measured |
| 2.2 | 1 | Gives hours by arithmetic but the first session and runs are "not known yet" |
| 2.3 | 2 | Reward table with intervals and the long-term balance stated |
| 2.4 | 2 | Festival break placement, trigger, failure handling and the open cap question |
| 3.1 | 2 | Load 2.8 s, first reward at 8 s, ghost hand and its gap in the first 8 s described |
| 3.2 | 2 | Two ASCII wireframes with coordinates (festival stands in for the missing end screen, which is stated), priority list |
| 3.3 | 2 | Table states what is done and not, including the missing affordability feedback and Space behaviour |
| 3.4 | 1 | Devices and the fixed-coordinate HUD note given, but real-phone feel and iframe sizes unknown |
| 4.1 | 1 | Brief and palette tied to the mechanic, but the art is plain shapes |
| 4.2 | 2 | Per-action table with counts and volumes, sources, licence gap and silence |
| 4.3 | 1 | One built moment, no verified share value, cover and video status unchecked |
| 5.1 | 2 | Renderer, sim purity, no randomness, step type and offline-versus-live test |
| 5.2 | 1 | Load and idle frame measured; bundle for this game, in-play frame time and offline catch-up cost are not |
| 5.3 | 2 | In, cut and next with reasons |
| 5.4 | 2 | Pause, ad, save keys, blocked storage and age rating with actual behaviour, including the hidden-tab credit |
| 6.1 | 2 | Glossary of names and units, banned-word scan clean |
| 6.2 | 2 | Full edge-case table with the real soft-lock and the unvalidated-field case |
| 6.3 | 1 | Pass lines given, many unmeasured with real players |
| 6.4 | 2 | Doc type, date, three differences from the log, ten risks each with a test |

**Total:** 44 of 54 (81%). **Result:** pass. **Gaps to close:** 0.2, 0.3, 1.2, 2.1, 2.2, 3.4, 4.1, 4.3, 5.2 and 6.3 are 1s because no real player, hook check or in-play measurement exists: run the 5-player cold playtest with `?playtest=1`, a 3-game hook check and a bundle and in-play frame measure. The game itself should change: (1) make tapping matter after the first barns and add a real choice between purchases; (2) show affordability on the shop buttons and give the first 8 s a ready plot (or a prompt); (3) cap or space the festival ad break, add a festival summary, and validate each saved farm field.
