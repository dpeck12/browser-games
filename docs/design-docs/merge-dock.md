# Merge Dock design doc

- **Folder:** `games/merge-dock` (in-game name Merge Dock, game id `merge-dock`)
- **Doc type:** as-built (written from the code on 2026-11-27)
- **Last checked against the code:** 2026-12-01, commit c301266 (re-synced for #308; the body was first written from e9c712f on 2026-11-27 and has been updated since for the 27 to 30 Nov changes)
- **Owner:** Dan Peck
- **Related:** status log [docs/games/merge-dock.md](../games/merge-dock.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it. No real player has played this game yet, so every "sensible player" or "careless player" below is a bot, not a person. Merge Dock is the game picked for goal G3 in [NORTH-STAR.md](../NORTH-STAR.md).

## 0. Concept

- **Hook (one sentence, verb-led):** Drag matching crates together to merge them up a tier and onto the ship waiting at the dock before its tide runs out, without letting the dock fill.
- **Audience and session:** Casual merge and puzzle players on phone or desktop. Landscape by default (`orientation: "landscape"`, GamePix build `"any"`, `src/main.ts`), letterboxed to 1280 by 720 (no `fit: "expand"`); the itch build defaults to `auto` and gives upright phones a portrait stage (3.5, #294). Played in a portal iframe (Playgama is the current portal, see NORTH-STAR) or on itch.io. Status log numbers for a sensible bot are 30 s to 2.5 min a day over 10 days (24 Nov, before tea and fog were added); what a person's session lasts is not known yet (pass line: median 8 minutes or more, measured as in 6.3). Playgama's own yardstick is 9:00 average play time per play. The test is a cold playtest with `?playtest=1` (itch and local builds) and the first 100 Playgama plays.
- **Nearest live games and the difference:** From [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) (search snippets only): Merge Haven (merge to complete orders, stars unlock renovation), Piece of Cake: Merge and Bake (match items for customer orders) and Candy Merge. The hook check's verdict is "thin difference": orders alone are not a hook. What is Merge Dock's own is the tide: a ship sails when its timer ends and a full dock loses the day, plus Rush and a daily harbour. Its hook task: pitch and thumbnail around the tide and the ship sailing away, not "merge crates".

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Read the sign | Looks at the berthed ship's order sign (for example 2 fish barrels, 1 cold crate) and the tide bar under it. | Sign with pips that tick off as crates arrive; tide bar that shrinks and turns a warning colour below 30%. Horn when a ship berths. | A day-1 tide is 22 s, later days 30 to 38 s | None |
| 2. Merge | Drags a crate onto an identical crate: they become one crate a tier up (fish, barrel, cold crate, pallet, container). | Slide, pop and bounce, "Pop!" or "Nice!" text, pop sound pitched up by tier. | A new crate arrives every 1.7 to 2.2 s, so a merge is needed about that often | Progress toward the order |
| 3. Deliver | Drags a crate the ship asked for onto the ship zone. | Crate flies to the ship, thunk, pip ticks. | One drag | Coins: 1 per tier-1 unit (a tier t crate is 2 to the power t minus 1 units) |
| 4. Sail | Fills the last line of the order. | Big tick, happy jingle, next ship berths after 2.5 s. | 2.5 s gap (`shipGap`) | Tide bonus: 1 coin per whole second left |
| 5. Day end | Last ship sails full (win) or a loss triggers. | Panel with coins; on a win a "Double today's coins" offer first, then Next day. | A day is 5 to 8 ships | Coins, best, next day unlocks |

Source: `src/sim/dock.ts` (`TUNING`), `src/days.ts`, `src/render.ts`. Crates arrive at a random empty usable slot; if none is empty the day is lost at once.

### 1.2 Why one loop is fun on its own

Merging to a deadline is a loop without any meta: the sign says what is wanted, the player builds it, and the ship leaves happy. No coins, upgrades or modes are needed for it to make sense, and day 1 has none of them in play (upgrades are off at the start, `NO_UPGRADES`). The only evidence is from bots: a sensible bot (1.0 s and 1.4 s per drag) wins all ten days with tide to spare and careless and never-merge bots lose all ten (`src/days.test.ts`), which shows the days are winnable and not trivial for a random player. Whether a person finds it fun is not known yet; a 2-minute self-play of days 1 to 3 and 5 cold playtests would settle it.

### 1.3 Choices and risk versus reward

- **What to build first.** Orders list several lines (up to 3 from day 6) and a crate can only go to a ship that asks for it. The player decides which tier to build toward and when to merge spare pairs.
- **Space versus speed.** The dock has 10 usable slots at the start (two corners blocked) and arrivals do not wait. Merging early frees slots; merging a pair that a ship needs later costs nothing but the crate is gone from the lower tier, and nothing can be split or discarded.
- **Tea versus fish** (days 6 to 10): two cargo lines that merge only with their own kind, so two chains must be built at once.
- **Fog** (days 7, 9, 10): a new crate is hidden and unusable for 2 s (2.5 s on day 10); the player cannot plan around it.
- **Best strategy.** Deliver anything wanted at once, build toward the biggest crate the ship still wants, and merge spare low-tier pairs when the dock is crowded; this is exactly the bot's `sensiblePolicy` (`src/sim/bots.ts`), and it clears every day. It is not the only route: a player can build toward the next ship early while a ship is berthed. On normal days the sensible bot never fills more than 4 slots (status log), so the dock-full threat is mostly nominal for competent play; pressure comes from the tide. Rush (below) exists to add pressure.
- **Rush and Daily.** Rush replays a cleared day with a shorter tide (x0.55 to x0.72) and faster crates (x0.45 to x0.62) for double coins. The daily harbour is one set of orders per date at 1.5 times coins.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Dock | 4 columns by 3 rows of 150 px slots, 14 px gap, at x 548, y 168; base dock blocks slots 3 and 0 (hatched, padlock) | `src/sim/dock.ts` (`TUNING`), `src/render.ts` |
| Ship zone (drop target) | x 30, y 150, 470 by 520 px | `src/render.ts` (`SHIP_ZONE`) |
| Sim step | 1/60 s via `FixedStep`; drops are applied between frames before the steps | `src/play.ts`, `src/sim/dock.ts` |
| First ship | berths at 1.5 s; 2.5 s between ships | `TUNING.firstShipDelay`, `shipGap` |
| Tide | 22 s on day 1, 30 to 38 s later; +10% per Slower-tide level | `src/days.ts`, `TUNING.tidePerLevel` |
| Crate arrival | every 1.7 to 2.2 s by day; tier 2 chance 0 to 25% (+5% per Lucky level) | `src/days.ts` |
| Drag | press on any occupied slot to pick up; release on a slot or the ship zone; a rejected drop snaps back | `src/play.ts` (`handleDrag`) |
| Legal drops | same code onto same code (merge); empty usable slot (move); a crate on the order onto the ship (deliver); a fogged crate does nothing | `src/sim/dock.ts` |
| Crane (upgrade) | merges the lowest spare pair every 16, 11 or 7 s; never delivers | `TUNING.craneInterval` |
| Input to response | A drop is applied in the frame it happens, before the steps; replay at 60, 144, 240 Hz with 40% jitter loses nothing and coins differ by at most 1 (under 1%) | `src/rate-audit.test.ts`, [performance.md](../performance.md) |
| Hit-stop, shake, coyote time | none | not applicable |
| Real device input latency | not measured | not known yet |

### 1.5 Challenge and variety

| Day | Name | Ships | Tide (s) | Crate gap (s) | Order units | New idea |
|---|---|---|---|---|---|---|
| 1 | First light | 6 | 22 | 2.1 | 2 to 4 | Fixed first order: one fish barrel |
| 2 | Calm water | 8 | 30 | 2.2 | 3 to 5 | tier 3 orders |
| 3 | Gull hour | 8 | 32 | 2.1 | 4 to 7 | |
| 4 | Busy quay | 6 | 32 | 2.0 | 5 to 8 | |
| 5 | Cold store | 6 | 34 | 1.95 | 6 to 10 | tier 4 orders |
| 6 | Spring tide | 7 | 34 | 1.9 | 7 to 11 | Tea Wharf, tea cargo (25%), 3 lines |
| 7 | Fog bank | 7 | 34 | 1.85 | 8 to 12 | Fog 2 s |
| 8 | Market day | 7 | 38 | 1.8 | 9 to 13 | More tea (30%) |
| 9 | Big haul | 7 | 36 | 1.75 | 10 to 15 | tier 5 orders, fog |
| 10 | Storm warning | 8 | 36 | 1.7 | 11 to 16 | Tea 35%, fog 2.5 s |

Source: `src/days.ts`. Days 1 to 3 were lengthened on 28 Nov 2026 (#260: 5, 6, 6 ships became 6, 8, 8) because Playgama measured a 1:44 average play against a 9:00 target and a play is about one day. More ships do not change pressure (it is per ship), so the curve tests are untouched; a sensible bot at 1.0 s per drag now takes 32 s, 59 s and 81 s for days 1 to 3 (was 28, 44, 63) and still reaches 9:00 after 7 chained days. Day 1 stays under 150 s for a 3 s-per-move player (`src/rate-audit.test.ts`), day 2 pays a 1.1 coin multiplier so it keeps paying at least as many coins a minute as day 1 (`src/economy.test.ts`). Pressure (units a ship asks for per second of tide) climbs from 0.136 on day 1 to 0.375 on day 10, never falls more than 5% and never grows more than 35% day to day (`src/curve.test.ts`, [difficulty-curves-2026-11-26.md](../difficulty-curves-2026-11-26.md)). Tightest margins for a 1.4 s bot are day 6 (6 s of tide left on the worst ship) and day 10 (7 s) (status log). What stops one strategy working forever: new cargo and fog change what is optimal, and Rush shortens the tide; see 6.4 for the gaps.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Day 1 with a ghost-hand merge demo, then a delivery demo; Play, Daily and Upgrades buttons | nothing |
| Minute 5 | Not known yet. Days open one at a time (clearing day N opens N+1). Upgrades: the cheapest costs 80 and a sensible bot earns 134 coins on day 1 (6 ships since #260), so one purchase is likely after day 1. #259: the day 1 win screen then offers "Buy Slower tide  80" in place of the Upgrades button, one tap and no ad, so day 2 feels different and the shop is found; once bought the button becomes Upgrades (`firstBuyOffer` in `src/upgrades.ts`, tested in `src/upgrades.test.ts`). It shows only after a cleared campaign day while the player owns no upgrade and can pay for it; the base dock stays winnable without it. | a day clear; coins |
| Minute 15 | Not known yet. Tea Wharf (day 6) and Rush (after a day is cleared) and the daily harbour if the player has played. | day clears |

Everything unlocks by clearing the previous day; there is no star gate. The title screen lets the player step back to any cleared day with the arrow buttons.

### 2.2 Playtime and replay

- Content: 10 days, 4 upgrades (10 levels, 3,740 coins in all), Rush on every cleared day, a daily harbour.
- First-session length, days per session, hours to finish: not known yet. A sensible bot earns about 2,030 coins a playthrough, so a full upgrade set is about 1.8 playthroughs (status log, 24 to 26 Nov bot figures).
- Replay drivers: coins for upgrades, Rush (own best coins), daily harbour with a streak, replaying a day for a better coin total, and the harbour shift (below).
- **Harbour shift (#262, 28 Nov 2026).** A fourth way to play, for a player who wants to keep going: one endless run on the same dock. Ships keep calling in turn, each a little bigger and more hurried than the last (ship 1 is about day 2's feel: tide 30 s, orders of 3 to 5 units of tier 3 at most; by ship 80 the tide is 20 s and orders 10 to 15 units, tier 4), with no end except losing. A shift ends exactly as a day is lost: the dock is full when a crate arrives, or a ship sails unfilled; unlike a lost day, the coins it earned are banked. The result is ships filled, kept as a best-shift record on the device. Why: a sensible bot needs seven campaign days chained (about 9:00) to match Playgama's 9:00 average play-time target, while a first-time player quits after one or two (`src/session-length.test.ts`). Rules: fish only (no tea or fog in v1); the day rules, upgrades and crate arrivals are unchanged; the title screen offers a "Harbour shift" button ("Shift · best N" once played) from day 3 on (`progress.unlocked >= 2`), beside Rush, and the end screen offers Another shift or Back to title; it starts like Daily and Rush (same ad break, one tap to start); coins pay 3x per delivery, tuned so a sensible bot earns about 235 coins a minute, the rate of day 1 and under day 10's 302, so it neither out-farms the campaign nor pays nothing (`src/shift.test.ts`). Measured with bots (seeds 1 to 3, `SHIFT_REPORT=1 npx vitest run games/merge-dock/src/shift.test.ts`): a sensible bot at 0.8 to 1.4 s per drag clears 61 to 73 ships in 14 to 19 minutes; careless dies within 2 ships, a no-merge player at 0. No real player has played it yet.
- Coins are not capped and a cleared day can be replayed for coins every time, so upgrades can be bought by repeating an easy day (6.4).

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Pop, bounce, text | Every merge | Roughly every crate arrival, 1.7 to 2.2 s |
| Coins and thunk | Each delivery | Several per ship |
| Ship sails with a tick and jingle | An order filled | Every 20 to 38 s (one ship per tide) |
| Day clear with coins and "best yet" | Last ship sails | Every 30 s to 2.5 min per the status log |
| Upgrade bought | Balance reaches a price | The end-of-day bar shows progress to the cheapest upgrade; a "NEW" badge appears when one is affordable |
| Streak bonus | First daily clear of a date | 20 coins per streak day, up to 7 days (140) |

### 2.4 Monetisation

No purchases. Ads: `playBreak` on Play and Daily (GameDistribution's pre-roll only); a midgame `commercialBreak` only after a win, never in the same break as a tapped rewarded button (`shouldShowMidgame` in `src/ad-flow.ts`, unit-tested), and only when `RunBreaks` allows it: never before the first day ends, every second day end, at least 90 s apart (27 Nov 2026, #187; `ad-flow.test.ts`): after "Next day" the next day loads and the ad runs as part of that transition, never on a loss. Rewarded: "Double today's coins", offered at most once per session, only when the day paid coins and not on a player's first-ever cleared day, so a new player goes straight from day 1 to Next day (`shouldOfferReward`, #261, 28 Nov 2026; the offer then comes on a later win, and a skipped first clear does not use it up), shown alone with a "No thanks" button; it is optional, and on itch.io (`portal.hasAds` false) it is free. A failed or cancelled rewarded ad goes straight to Next day; ad errors are caught. Upgrades are paid in coins only and are tuned so the base dock still wins every day, so nothing favours a paying or ad-watching player, though a doubled-coin offer gets upgrades sooner. Resuming from pause shows no ad.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2.7 s on the throttled profile (4x CPU, 4 Mbit/s, 70 ms; `docs/display-test-perf.md`, 2026-11-25). That run predates the recorded audio added on 27 Nov, which loads in the background (`void audio.loadSample`) and does not delay the first frame; whether it delays first sound is not known yet. Play is disabled ("Loading…") until the portal SDK is ready, and Play with no pre-roll starts day 1 at once.
- First reward: day 1 starts with two fish crates in the middle slots and a fixed first order of one fish barrel, berthing at 1.5 s. The shortest path is one drag (merge, pop sound at once) and one more drag (deliver, ship sails happy). Seconds not measured with a person.
- What teaches the game: a ghost hand drags one crate onto its twin and a hint line says "Drag a crate onto a matching one to merge it"; after the first merge a second ghost hand drags a wanted crate onto the ship and the hint reads "Drag cargo a ship wants onto the ship to fill its order". Both can be skipped and are remembered (`first-merge`, `first-delivery`). New ideas get a one-off 8 s tip on their first day (tea, fog, Rush, daily). No wall of text.

### 3.2 Screens and hierarchy

Screens: title with day picker, Rush, Daily and Upgrades buttons (first launch, #263, 28 Nov 2026: Playgama showed 99 launches and 30 plays, so a player with no day played or cleared sees one card, a two-line how-to and a single big Play, and any tap on the card starts day 1; the other buttons and the day picker appear after the first play; index.html paints a Merge Dock loading line at once, removed when the title is up); "Tap to start" gate (only after an ad); play; paused; day-end (win with a "Next: day N of 10, the day name (new: ...)" line from `src/next-day.ts` so the player sees what is coming (#258, 28 Nov 2026), the rewarded offer, then Next day; or loss with Try again); upgrade shop. Positions are design px on the 1280 by 720 stage (`src/play.ts`, `src/render.ts`).

```
Play screen
+------------------------------------------------------------------------------+
| Day 3/10 · Gull hour (36)  (sun)  [Skip]  14 coins (36) [mute 88]  [pause 88] |
| Ship 2 of 6 (40)     (coins = this day's earnings, right-aligned at x 1062)    |
|                      +--------------+      +-----+-----+-----+-----+         |
|   ~ water ~          |  order sign  |      |blkd | [1] |     | blkd|         |
|                      | 2x barrel    |      +-----+-----+-----+-----+         |
|    ship zone         | 1x fish      |      |     | [2] | [1] |     |  dock  |
|   (30,150)           +--------------+      +-----+-----+-----+-----+  4 x 3   |
|    470 x 520          tide bar =====       |     |     | [2] |     |  slots   |
|        __/\__                              +-----+-----+-----+-----+  150 px  |
|       |ship   |                            (548,168) to (1190,646)            |
|                                                                               |
|          Drag a crate onto a matching one to merge it   (hint line, y 676)    |
+------------------------------------------------------------------------------+
```

```
Day-end screen, win, after the rewarded offer (#238: the panel sits on the right, x 440 to 1260, so the ship stays visible on the left under a 0.4 dimmer)
+----------------------+-------------------------------------------------------+
|                      |              DAY CLEAR!   (88 px)                      |
|   ship, sign and     |   Gull hour: all 6 ships sailed full.                  |
|   sea still show     |   +42 coins · best yet                                 |
|   (x 75 to 455)      |   Next: day 4 of 10, ... (new: ...)                    |
|                      |   Next upgrade: Slower tide   42 / 80 coins (goal bar) |
|                      |            [   Next day   ]   400 wide, y 524          |
|                      |            [ Upgrades  NEW ]  400 wide, y 628          |
+----------------------+-------------------------------------------------------+
On a win with nothing bought and 80 coins in hand, the lower button reads "Buy Slower tide  80" (one tap, then it becomes Upgrades).
First on a win (once per session): [ Double today's coins ] and [ No thanks ], both 460 wide, same y as the pair above.
Loss: title "Dock full" or "Missed the tide", ships filled N of M, [ Try again ] and [ Upgrades ], both 400 wide.
Both buttons of a pair share one width (400 comes from `endLayout` in `@bg/core`), and the stack ends 32 px (`SPACE.l`) above the panel's bottom edge. On itch the pair moves to the left of the panel and the Rate and More games links stack on its right.
On a win the ship has already sailed, so the left shows empty sea; on a loss the ship is still in the water.
```

What the player must read, in priority order:

1. The ship's order sign and its tide bar (pips tick off; the bar turns a warning colour below 30%).
2. Free dock slots and the crates in them (tier shown by shape, size and pips).
3. The hint line while it is showing.
4. Coins and the day name, top left and top right.

Skip (day 1 only) is deliberately last: it is a small soft pill (112 by 56 drawn, 55% opacity, text 31) inside its full 88 px tap target (`quietSkip` in `packages/core/src/teach.ts`), so it no longer outshines the sign. The orange disc that used to sit behind Skip in every play frame was the harbour's sun, drawn at (820, 52) inside the HUD band; it now sets on the horizon at (430, 128) between the header and Skip (`drawBackground` in `src/render.ts`). Header text is 36 units (day) and 40 (ship), coins 36, and the count pips on the order sign have radius 15 (30 across), all above the 31-unit rule; at 852 by 393 the header is about 19 and 21 px on screen.

Minimum sizes: caption 31 design px, buttons 88 px (`theme.ts`); the upgrade shop's description lines use `theme.scale.caption` (31 px, `src/play.ts` `desc` text, checked in the code on 1 Dec 2026), so there is no text exception. The layout check in `docs/display-test-findings.md` (2026-11-26) reports tap size, safe area, text size and off-screen as ok on the title and first gameplay screen only.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Crates differ by shape and size per tier (open crate with fish, barrel with hoops, snowflake crate, pallet of boxes, container with ridges) and carry tier pips along the bottom; tea crates carry a leaf, so cargo line and tier read without colour (`drawCrate` in `src/render.ts`). Order signs use pips. | The tide bar's warning state is a colour change (its length also shrinks). No simulator check. |
| Text size | Canvas text 31 design px or more everywhere, including the shop descriptions. | No text-scale setting. |
| Controls | Drag with mouse or touch, or tap to select then tap a target (a press moving 24 px or less is a tap): another crate merges, an empty slot moves, the ship delivers. Keyboard: arrows move a cursor, Enter or Space picks up and puts down, D delivers; P pauses (Esc too, except the Playgama build where Esc is blocked); M mutes. Added 1 Dec 2026 (#308), unit and e2e tested, not yet tried on a real phone. | No remapping. Day 1 hint still says "Drag". |
| Audio cues | Merge, deliver, horn, sail and loss each have a visual twin (pop text, crate flight, sign, tick or cross). Mute button and M key; portal mute respected. | No captions. |
| Motion | Pops, bounces and fog drift only; no shake. With `prefers-reduced-motion` on (`src/motion.ts`) there are no pops, drops, particles, flyers, bobbing, fog drift or pulses. Below 30% tide the bar also gets diagonal stripes and a warning triangle, not only red (#308). | Visuals not yet checked on screen. The tide bar is the only timer. |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Touch phone or tablet | Drag crates, tap buttons (88 px) | Landscape by default: upright shows the rotate notice and pauses the day. GamePix build allows any orientation (the stage is still the landscape layout). Safe area handled by `Game`. The itch build alone defaults to `auto` (#294): upright phones get the portrait layout with no rotate notice, landscape and desktop get the landscape stage, and it follows rotation. Every portal bundle (CrazyGames, GameDistribution, GameMonetize, GamePix, Playgama, Y8) keeps the landscape layout (see 3.5). |
| Mouse | Same as touch | Letterboxed 16:9 stage, not expanded. |
| Keyboard | Arrows move a cursor, Enter or Space picks up and puts down, D delivers, Enter starts and continues from title and day end; P (and Esc, except Playgama) pause, M mute, Esc leaves the shop | No remapping. |
| Portal iframe sizes | CrazyGames 800x450, 907x510, 1280x720, 1920x1080 in `e2e/iframe.spec.ts` | At 800x450 the stage scale is about 0.575, so a 150 px slot is about 86 px on screen; not otherwise checked beyond the first gameplay screen. |

### 3.5 Portrait layout (itch default since #294; prototype elsewhere, #286, #290)

Why: the goal is a phone app, and phone players mostly hold the device upright with one hand. Portrait is a second stage of the same game, chosen once at page load by `src/layout.ts` (`?layout=portrait` only for now); the rules, economy and sim are untouched. Landscape values are unchanged.

- **Stage:** 720 wide and 1280 to 1680 tall (landscape 1280 by 720); the rotate notice is off. The height follows the screen: a phone taller than 9:16 gets a taller stage up to 9:21 (1680) instead of bars (412x915 gives 1599, 360x800 gives 1600); a wider-than-9:16 window (tablet, desktop) stays 1280 and letterboxes; a screen taller than 9:21 still gets bars. `portraitHeight` in `src/layout.ts`.
- **Top, y 0 to 620:** header (day and ship on the left, coins on the second line, Mute and Pause at the right), then the harbour: the ship at x 350 with its order sign and tide bar, the sun at x 480. The whole sea (x 20 to 700, y 130 to 620) is the delivery drop zone.
- **Bottom, y 620 to 1280:** the dock planks. The 4 by 3 dock is the same 150 px slots with a 14 px gap, origin (39, 690), and the crate chute bar sits above it at y 650. The play hint is at y 1220. A drag from the dock to the ship is about 500 px, which is the longest drag in the game; the thumb reaches it without moving the hand.
- **Overlays:** the title card is the bottom 608 px (x 20 to 700, y 648 to 1256) so the harbour and demo ship stay in view; the day-end panel is x 20 to 700, y 400 to 1256 with the result text wrapped to 620 px; Itch's Rate and More games links sit in a row under the goal bar instead of a column; the pause menu and shop are re-stacked (shop rows are one column with the Buy button under each description). The demo's Skip pill sits in the free sea at the right (x 560, y 135).
- **Checks:** `e2e/merge-dock-portrait.spec.ts` (portrait phone: no rotate screen, every title text on screen, day 1 merge and delivery with real drags); unit tests and `e2e/merge-dock-delivery.spec.ts` for landscape. Checked by screenshot at 390 by 844 on 29 and 30 Nov 2026 (title, play, pause, shop, day clear, dock full, and Itch's links row in a `build:itch` build); the bot cleared day 1 in portrait with real drags; no real phone and no player has used it.
- **Tall phones (#290):** extra height `extra = H - 1280` goes to the sky and sea above the ship. Header, sun and Skip stay at the top. The dock, chute bar, hint, title card and day-end panel move down with the bottom edge. The ship, its sign and the drop zone (a fixed 490 high) move down by the same `extra`, so the dock-to-ship drag stays about 471 units at every height, within one-handed reach (#292, docs/merge-dock-portrait-reach.md); a top-anchored ship made it 858 at 1680. The sea waves add rows with the height. The zone is outlined while a deliverable crate is dragged (as before).
- **Layout is live (#290):** `src/layout.ts` is a pure function of the screen shape (`computeLayout`, `resolveLayout`; the current layout is the shared object `L`). `Game` has an opt-in `designFor(w, h)` option (core, other games unchanged) that Merge Dock uses to set the stage size before every fit, and `PlayScene.resize()` lays everything out again when the shape changes. Options: `?layout=landscape|portrait|auto` in the URL (auto is portrait when the screen is taller than wide and follows rotation and resizes); `VITE_MERGE_DOCK_LAYOUT` (landscape, portrait or auto) is what a build does with no URL option. **Unset means landscape**, with the rotate screen. Since #294 only `.env.itch` sets it (`VITE_MERGE_DOCK_LAYOUT=auto`, the first real portrait test, owner decision 30 Nov 2026); every portal bundle (CrazyGames, GameDistribution, GameMonetize, GamePix, Playgama, Y8) stays landscape. `src/layout-default.test.ts` proves only the itch env sets it, only to `auto`, and no build script does. itch has no Info form to declare an orientation, so `e2e-portal/declarations.json` has no itch entry for Merge Dock (the orientation check reports it as missing, not a mismatch). Flipping a portal is the owner's decision.
- **Rotation:** turning the phone mid-game keeps the day state (the sim only knows slot numbers), cancels a drag in progress (the crate stays in its slot) and pauses the day (the pause menu, laid out for the new stage). Title, day-end and shop screens are laid out again. Crates in flight, particles and popups are dropped.
- **Checks (#290):** `src/layout.test.ts` (pure geometry, landscape pinned to the shipped numbers, portrait at 1280 pinned to #286, anchors at 1280 to 1680), `src/layout-default.test.ts`, `e2e/merge-dock-layout-auto.spec.ts` (rotation switches layout and keeps crates, pauses and cancels a held drag; title relayout; forced options and the unset default; 393x932, 360x800 and 412x915 fill the canvas by numbers and by edge pixels, with a 300x900 negative control that shows bars).
- **Not done:** portal orientation settings (the portals still get landscape), new covers and screenshots, a real phone and real players (screenshots and Chromium only; no iOS Safari or real Android browser chrome), safe-area behaviour on a real notch, and the owner's decision to flip the default.

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (`scripts/design/briefs.mjs`): setting sea, mood cosy, mode light, energy medium, action hue shifted by -15.

Palette from `src/theme.ts`: background #c0eefa, surface #acdae6, text and ink #04191e, primary #a83634, accent #05635b, positive #03791f, danger #d33a3c. Fonts Barlow Semi Condensed (display) and Barlow. Shapes: radius 24, no outline. Two harbours: Fishers' Quay (days 1 to 5, sunny) and Tea Wharf (days 6 to 10, evening palette), with fish crates in warm tones and tea crates in green and purple.

How it serves the mechanic: the sunny, low-contrast water keeps the dock grid and the ship sign the only high-contrast shapes, so the two things to read are the two things that stand out; tier is carried by crate shape so a merged crate looks different from two crates; the cosy mood is deliberately set against the tide timer, which supplies the pressure.

Depth (27 Nov 2026, #234): the first visual critique ([visual-quality-rubric.md](../visual-quality-rubric.md), scored by the checking agent with no second critic) gave 6 of 12: hierarchy 2, depth 1, cohesion 2, thumbnail 1, because the harbour was flat bands and the title panel hid the ship. The harbour now has sky and sea gradients, a dock shadow with foam, a glowing sun, a shaded hull with a shadow on the water, a soft shadow under the order sign, bevelled slots and a highlight on each crate (`src/render.ts`, all drawn once or as plain shapes, so no extra per-frame cost). Order-sign and tier pips and the tide bar are larger for phones. An interim look at the play frames put depth at about 2, a total of about 7, below the pass line of 8. 28 Nov 2026 (#236 to #238): Skip is now a quiet pill and the sun no longer sits behind the HUD, so the order sign and ship lead the play screen; the header text and sign pips are larger; the day-end screen has equal-width buttons, clear bottom padding and a right-hand panel that leaves the ship visible. Re-scored the same day with `node scripts/design/critique-shots.mjs merge-dock` (after 29d14c8): **9 of 12, which passes the 8 line** (`--check` passes). Hierarchy 3 (was 2), depth 2 (was 1), cohesion 2, thumbnail 2 (was 1). Scored by the agent that made the changes, with no second critic, so treat it as optimistic; depth also moved on the earlier #234 work, not only on #236 to #238. Still open (from the critique): the tide, which is the hook, is only a small bar and is not visible on the title screen or thumbnail; the DOM footer takes about 20% of the thumbnail frame; depth now also has a sun reflection on the water and plank grain and knots (b97c9fd, drawn once in `drawBackground`), and on 29 Nov 2026 the crates were made to stand out from the planks (cargo colours lifted 25% toward the light colour, a pale lit pool and a wider, darker cast shadow under each crate, darker slot wells; `drawCrate` and `mkLook` in `src/render.ts`), after the depth re-score held depth at 2 because crates merged with the planks at 315 by 250. Re-scored on 29 Nov 2026 with critique-shots after 3b77512: **depth 3 (was 2), total 10 of 12** (hierarchy 3, depth 3, cohesion 2, thumbnail 2; `--check` passes). The evidence is play-thumb.png, where the lighter crates with outlines and cast shadows separate from the quiet planks at 315 by 250. It was scored by the agent that drew it, with no second critic, so the depth 3 is the most optimistic number and deserves a second look. The play hint is hidden on day-end screens (fixed); on a win the sailed ship leaves the left of the end screen empty.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Merge | Slide, pop and bounce, word ("Pop!", "Nice!", "Great!", "Huge!" by tier), particles | `pop.ogg` at 0.7, playback rate `2^(tier x 0.04 - 0.1)` |
| Move a crate | Slide | `move.ogg` at 0.5 |
| Deliver | Crate flies to the ship, pip ticks | `thunk.ogg` at 0.8 |
| Ship berths | Ship sails in | `horn.ogg` at 0.5 |
| Ship sails | Big tick (happy) or cross (missed) | `happy.ogg` at 0.7 or `sad.ogg` at 0.6 |
| Day ends | Panel | `day.ogg` at 0.7; `lost.ogg` at 0.8 on a loss |
| Music | none | `music.ogg` loop at 0.3, only while a day is being played |

Audio sources and licences (`public/CREDITS.md`): eight Kenney sound files (CC0) of 4 to 15 KB each, and one music loop, "Interior Birdecorator Explore" by Abstraction (CC0), 1,129,907 bytes, normalised to -23 LUFS; effects peak-normalised to -3 dBFS. No sound is synthesised in code, because Playgama rejects code-synthesised sound and procedural music (rules 3.3.1, 3.3.2). A file that fails to load is silent. The CREDITS note says nobody listened to the files: selection was by names, durations and analysis only. By-ear check: not known yet. Silent on purpose: menus (music stops outside play, with a 1 s fade).

### 4.3 Shareable moments

- A big merge chain: a pallet or container "Huge!" pop.
- A ship sailing off with the big tick and the tide bar nearly empty.
- A Rush clear with the dock crowded.
- Covers: `release/itch-covers/merge-dock-cover-630x500.png` exists and so does a GIF cover set; what they show was not reviewed for this doc. The hook check says the cover should lead with the tide and the departing ship; not verified. The 150 px thumbnail test would settle it.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

PixiJS drawing, no physics engine. The sim (`src/sim/dock.ts`) is pure and deterministic: a seeded `Rng` per day (`daySeed`), fixed 1/60 s steps through `FixedStep`, and player drops applied between steps. Determinism is the whole tuning method: bots replay a day exactly, the daily harbour is validated by playing each candidate date with the sensible bot before it is kept, and every day has a fixed seed so a replay is identical. Because input lands on a frame, replays are not bit-identical across refresh rates, but results agree (5.2). Core parts used: `Game`, `Scene`, `FixedStep`, `Rng`, `GameAudio` (samples and loops), `MuteButton`, `TeachOverlay`, `EndPanel`, themed buttons and panels; `@bg/portal` for ads and saves.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | 2.7 s throttled (4x CPU, 4 Mbit/s, 70 ms), 2026-11-25, before the recorded audio | `node e2e/perf-report.mjs`, [display-test-perf.md](../display-test-perf.md) |
| Frame rate | 60 fps | Idle title: median 16.7 ms, p95 33.4 ms. During play: not measured | same |
| Bundle size | 918 KB gzip | Measured 27 Nov 2026 with `scripts/bundle-size.mjs`: **342 KB gzip at start-up** on all four portal builds (itch, crazygames, gamepix, playgama): JS 237 KB, fonts 35 KB, sound cues about 60 KB. The 1.1 MB music file (`public/music/music.ogg`, OGG does not compress) was 1,443 KB in total when fetched at start; it now loads when the first day starts and the script lists it as deferred, not counted. Slow-4G estimate 2.05 s, arithmetic only. The music file itself is still 1.1 MB: no audio encoder is installed to re-encode it, and a smaller loop needs listening for a seam | `node scripts/bundle-size.mjs --games merge-dock` |
| Frame-rate independence | same results at 60, 144, 240 Hz | All ten days won with the same ships delivered; coins differ by at most 1 | `src/rate-audit.test.ts` |
| Worst-case entities | 12 slots, 8 ships a day, particles | not profiled | not known yet |
| Memory | no target set | not measured; the music file is decoded in memory | not known yet |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Fixed 4 by 3 dock, 5-tier fish line, ships with tide, 10 days, saves | In | the core |
| Tea cargo, fog, two harbours | In | variety (issue #46) |
| Upgrades: bigger dock, slower tide, lucky crates, crane | In | coin sink (issue #45) |
| Rush and daily harbour with streak | In | pressure and return driver (issue #48) |
| Harbour shift (endless run, best-shift record) | In (28 Nov, #262) | long sessions for Playgama's 9:00 target; v1 is fish only |
| Tea and fog inside the shift, shift leaderboard, shift share card | Next (proposed) | variety later; not in v1 |
| Recorded CC0 sound and music only | In (27 Nov) | Playgama rules 3.3.1 and 3.3.2 |
| Free-form dock, more cargo lines, relaxed no-tide mode, hold-the-ship reward | Cut | not built; hold-the-ship was replaced by "double the coins" |
| Check the bundle against the budget with the music file | Next | likely over 918 KB |
| Cold playtests of days 1 to 6 (G1, G3) | Next | no player evidence yet |
| Crate discard (overboard) | In, flag OFF (1 Dec) | built and bot-tested, no balance gain, waits for #239 (#308); overflow queue and farming cap still proposed |
| Keyboard play, tap-to-select, reduced motion, non-colour tide cue | In (1 Dec) | accessibility gaps in 3.3 (#308); phone check still to do |
| 31 px shop text | In (27 Nov) | `theme.scale.caption` in `src/play.ts` |

Proposed items are not yet on the project board.

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Hidden tab and upright touch device pause a day; P (Esc too, except Playgama), the button pause. An ad sets `game.paused` and mutes audio; a "Tap to start" gate follows an ad. |
| Ad calls | `playBreak` on Play and Daily, `commercialBreak` after a win through `RunBreaks` (not after a loss or a rewarded tap; not after the first day; every second day end, 90 s apart), `rewardedBreak` for "Double today's coins", `gameplayStart` when a day starts or resumes, `gameplayStop` on day end and pause. |
| Saved data (keys, contents) | `progress-v1`: `unlocked`, `coins`, `spent`, `bestRush`, `rushOn`, `dailyDone` (newest 30 dates), `dailyStreak`, `dailyLast`, `upgrades` (levels, clamped on load), `bestCoins`, `plays`, `losses` by reason; plus demo flags `taught:first-merge` and `taught:first-delivery`. Uses the portal save module when there is one. |
| Storage blocked | `SafeStorage` keeps memory only; progress is lost on reload; no warning. |
| Age rating | Not known yet; no form filled in this doc's scope. No violence or text input; no personal data collected. |

## 6. Document quality

### 6.1 Glossary and exact names

- **Day:** one harbour session of 5 to 8 ships; ten in the campaign. **Ship:** one order at a time, berthed from the day's order list. **Order:** lines of crate count by tier and cargo line.
- **Tier:** crate level 1 to 5 (fish, barrel, cold crate, pallet, container); a tier t crate is 2 to the power t minus 1 units. **Cargo line:** fish or tea; they never merge or deliver across lines. **Crate code:** tier, plus 10 for tea.
- **Tide:** seconds a ship waits; **tide bonus:** 1 coin per whole second left. **Dock-full:** a crate arrives with no empty usable slot, the day is lost. **Ship-missed:** the tide ran out.
- **Rush:** a cleared day replayed with shorter tide and faster crates for 2 times coins. **Daily harbour:** one day per local date at 1.5 times coins. **Balance:** coins earned minus coins spent.
- **Sensible bot:** the `sensiblePolicy` player with a fixed seconds-per-drag. **Design px:** units of the 1280 by 720 stage.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Panel "Dock full" or "Missed the tide" with ships filled N of M, Try again and Upgrades. Losses are counted per day and reason on the device. No coins are banked from a lost day. |
| Restart mid-run | No restart button during a day; pause shows only "Tap to resume". A lost day offers Try again. |
| Tab hidden or ad playing | Hidden: the day pauses and resumes with a fresh fixed-step accumulator; audio silenced. Ad: the sim is frozen by `game.paused`. |
| Ad fails to load | Rewarded failure or cancel: straight to Next day; midgame failure is caught and the next day loads. Neither blocks play. |
| Storage blocked or save corrupt | Blocked: memory only. Corrupt: an invalid or wrong-type top-level save gives a fresh one; `upgrades` are clamped per field. Other nested maps (`bestCoins`, `plays`, `losses`, `dailyDone`) are only defaulted when missing and are not type-checked field by field. |
| Resize or rotate | Stage letterboxes; upright touch pauses with a notice. |
| Double tap or key mash | A press on pause or mute is not also a drag. Day-end buttons set mode "busy" so a second tap is ignored. A drop on an illegal target snaps back. A crate under fog cannot be picked up usefully: merge, move and deliver are refused. |
| Soft-lock possible? | No hard lock. A day always ends: by a win, a missed tide or a full dock. A player can ruin a day by merging crates past what the order needs (merges cannot be undone and nothing can be discarded), but arrivals continue and the tide ends the day. Orders are checked in tests to fit the tide at the arrival rate. |
| Shift edge | A shift has no end except losing; the best-shift record updates when a shift ends with more ships filled than before. Pause and Home work as on any day; leaving a shift via Home loses it, with no record update. The 400 generated orders are never exhausted in play (a sensible bot ends near 70). Upgrades apply as on days. |
| Daily or Rush edge | Rush needs the base day cleared once; after a win in Rush or daily the game returns to the title. Daily replays on the same date pay coins but no streak bonus. The date is the device clock. |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Start playing without help | 4 of 5 cold testers | `?playtest=1` log on an itch or local build |
| Second day or retry | 3 of 5 | same |
| Median total session | 8 minutes or more | same |
| Input to first merge | under 10 s | same |
| Playgama 30-day yardstick (NORTH-STAR) | 100 qualifying plays, 9:00 average play time, 0.30 ad shows per play | Playgama dashboard |
| First-minute reach (G3) | 60% or more of cold testers (3 of 5) clear day 1 in their first session; at least 4 of 5 reach their first merge within 60 s | `?playtest=1` log plus the tester sheet in `docs/merge-dock-playtest.md` (#239). Baseline: none yet, so the first round of 5 sets it |
| Real drag speed | median under 2 s per drag on day 1 (bots were tuned at 1.4 s) | drags that merge or deliver in the first 30 s of day 1 and day 3, per `docs/merge-dock-playtest.md`; 2 to 3 s or over triggers the retune table there |
| Soft frustration | at most 1 missed drag (snap-back) or dock-full per ship on day 1 and 2 | missed drags counted by the observer on the same sheet |
| Day loss rate by reason | no day lost by most testers | saved `losses` per day and the playtest log |
| First-session length and minute 15 | median 8 minutes or more; at least 2 of 5 still playing at minute 15 | same log; settles the "not known yet" cells in 0, 2.1 and 2.2 |
| In-play frame time and memory | p95 frame time under 20 ms and heap growth under 20 MB over a 15 minute soak on the throttled profile | `e2e/soak.spec.ts` and `e2e/perf.spec.ts`; on a real phone by hand (#276 asks for the automated version) |

Pre-release human QA pass (not covered by any bot or test; do it before each upload, tick it in the versions log):

- [ ] Listen to every `.ogg` cue and the music loop: seam, ducking under cues, no clipping, mute works (the audio is only checked by file metadata and LUFS today).
- [ ] Play day 1 to day 3 at 800x450 (CrazyGames iframe) and in portrait at 360x800, 393x932 and 412x915 (itch `auto` build): no clipped text, every button reachable with a thumb.
- [ ] View `release/itch-covers/merge-dock-cover-630x500.png` at 150 px and at 50 px: the title reads at both, and the ship and tide read at 150 px.
- [ ] One real phone (Android and, if available, iOS Safari): notch and browser-chrome safe areas, drag feel, rotation mid-day.

### 6.4 Status, risks and open questions

This is an as-built doc, first written on 2026-11-27 from commit e9c712f and re-checked against the code on 2026-12-01 at commit c301266 (#308). Figures that changed after the first write are marked with their date.

| Risk or question | Test that would answer it |
|---|---|
| Coin farming: every win on a cleared day banks coins again with no cap, so upgrades can be bought by repeating day 1 | Fixed 27 Nov 2026: each day now has a `coinMult` so coins per minute rise from day 1 (232) to day 10 (303); levels 2 and 3 of every upgrade cost double (all upgrades 6940 coins, 63 plays of day 1 or about two playthroughs). `src/economy.test.ts` guards the order. Rush and the daily multiply the day multiplier |
| No discard and no split: unwanted high crates clog the dock and can only be delivered to a later ship; dock-full is instant | Measured 27 Nov 2026 (`src/dock-full.test.ts`, 8 seeds a day): a bot that over-merges never fills the dock more than the sensible bot (max 8 of 10 slots); only never merging loses by dock-full. But speed decides: the sensible bot at 1.4 s per drag wins every day, at 2.5 s per drag it loses every day from day 3 (mostly dock-full), at 3.5 s per drag it loses day 1 too. Real drag speed is unknown, so days may be too hard for ordinary players: time real players' drags on day 1. **Overboard discard built 1 Dec 2026 (#308), flag `DISCARD.enabled` in `src/sim/dock.ts`, OFF:** one charge per day, plus one per full ship (cap 1), no coins, never takes a crate the ship wants. Bot test (10 days x 8 seeds): wins unchanged at every speed; at 2.5 s dock-full losses fell 48 to 40 but became missed-ship losses; always-discard bot earns 3.7 coins/s vs 4.65 (no farming). It does not fix slow players (tide vs drag speed), so it stays off until #239 data |
| The dock-full threat is nominal for sensible play (never above 4 slots on normal days); only Rush adds pressure | Compare Rush and normal days with real players |
| Bundle size: the start-up download is 342 KB gzip, under the 918 KB budget, because the 1.1 MB music file loads when the first day starts (it was 1443 KB gzip before 27 Nov 2026). 2.05 s on slow 4G is arithmetic, not a measured load | `npm run perf:bundle -- --fail`; re-run the load test |
| Recorded audio never heard by a person | Listen pass; LUFS check of a recorded session |
| Shift is untested by real players: ramp, pay and the day 3 unlock are bot-tuned only; it may be too long, too hard or ignored | Playgama play time and the share of plays that start a shift; cold playtest |
| Day 6 may be too sudden a jump (second cargo line plus 3 order lines) | Playtest loss rate on days 5, 6 and 7 |
| Hook is thin: orders are common; the tide must carry the pitch and cover | 150 px thumbnail test (done 27 Nov 2026 on `release/itch-covers/merge-dock-cover-630x500.png`): at 150 px the title and the two-small-fish-make-a-big-fish idea read clearly, at 50 px only the title does. It shows no ship and no tide, so it sells a generic merge game (#133 wants the tide and the ship led with); first 100 Playgama plays |
| No keyboard or tap-to-select play, no reduced motion, tide warning leans on colour | Shop text is already 31 px (27 Nov 2026, `theme.scale.caption`). Built 1 Dec 2026 (#308): tap-to-select, keyboard play, `prefers-reduced-motion` and a striped, triangle tide cue; `src/selection.test.ts` and `e2e/merge-dock-tap-keys.spec.ts` pass. Still to check: portrait and a real phone, the reduced-motion and tide-cue visuals on screen, and the day 1 hint wording |
| Portrait is a prototype: drags are long (about 500 px dock to ship), the dock-to-ship thumb reach is untested, and the layout is fixed at load | Phone playtest in portrait against landscape: first-goal reach, first-session length, drag errors (#286, G3) |
| The daily harbour and streak use the device clock | Accept, or move to a server date later |
| Fog is time-based, so it cannot be skilled around; two chains plus fog may be fiddly | Playtest days 7, 9, 10 |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | Hook is verb-led and names the twist (merge crates onto a ship before the tide runs out). |
| 0.2 | 1 | Device mix, venue and Playgama yardstick given; real session length is "not known yet". |
| 0.3 | 2 | Three named competitors, the hook check's "thin difference" verdict and what is Merge Dock's own. |
| 1.1 | 2 | Five-step table with 1.5 s first ship, 2.5 s gap, 22 to 38 s tides, 1.7 to 2.2 s arrivals. |
| 1.2 | 1 | Argues the loop stands alone; evidence is bot-only and says so. |
| 1.3 | 2 | Choices, trade-offs, the sensible-bot best strategy and why it is not the only route. |
| 1.4 | 2 | Constants table with files, legal drops, rate audit; device latency marked not measured. |
| 1.5 | 2 | Ten-day table plus pressure curve test and tightest margins. |
| 2.1 | 1 | Minute 1 concrete; minutes 5 and 15 "not known yet". |
| 2.2 | 1 | Content size and bot earnings; no real-player figures and a farming gap. |
| 2.3 | 2 | Reward table with triggers and intervals, streak numbers, short versus long term. |
| 2.4 | 2 | Exact ad rules and tests, optional rewarded offer once per session, itch behaviour. |
| 3.1 | 1 | Load 2.7 s measured but stale; first-merge time not measured with a person. |
| 3.2 | 2 | Two wireframes with coordinates, priority list, sizes; shop text is 31 px like the rest (code-checked 1 Dec). |
| 3.3 | 2 | Table with tier shapes, pips and leaf done, and no keyboard play or reduced motion. |
| 3.4 | 2 | Device table with letterbox, keys, Playgama Esc rule and 800x450 scale. |
| 4.1 | 2 | Brief, hex palette, fonts, shapes, two harbours and how they serve the mechanic. |
| 4.2 | 2 | Per-action table with sample, gain and rate, sources, LUFS and peak levels, and the unheard-mix caveat. |
| 4.3 | 1 | Moments named; thumbnail test done on 27 Nov (reads at 150 px, shows no ship or tide); cover still to redo. |
| 5.1 | 2 | No physics, seeded sim, fixed step, and why determinism drives the tuning. |
| 5.2 | 1 | Bundle now measured (342 KB gzip at start-up, music deferred); load time and frame rate are stale or idle-only, and in-play frame time and memory are missing. |
| 5.3 | 2 | In, cut and next with reasons; proposals flagged. |
| 5.4 | 2 | Pause, ad calls, save keys, blocked storage and age rating stated. |
| 6.1 | 2 | Glossary defines day, tier, line, tide, rush, balance and the bot. |
| 6.2 | 2 | Nine situations with real behaviour, including the over-merge case. |
| 6.3 | 1 | Explicit pass lines for G3, drag speed, frustration, session length and frame time, a test plan (#239) and a human QA checklist; still no data and no baseline, so it stays 1. |
| 6.4 | 2 | As-built status and ten risks each with a test. |

**Total:** 46 of 54 (85%). **Result:** pass. **Gaps to close:** Doc: 0.2, 1.2, 2.1, 2.2, 3.1, 4.3, 5.2, 6.3 need real players (drag speed first: `docs/merge-dock-playtest.md`, #239), a re-run of the load check and a cover that leads with the ship and tide. Game: done on 27 Nov: bundle (342 KB at start-up), coin farming (later days pay more per minute), ad cadence, 31 px shop text. Still open: retune the days if real players drag slower than 1.4 s, a way to discard crates, keyboard and tap-to-select play, reduced motion (#308). Parked design ideas (softer early tide, consolation coins, staggered day 6, interactive fog, new cover, keep-sailing prompt, harbour mini-goals) are in `docs/ideas.md` until the #239 drag-speed data is in.
