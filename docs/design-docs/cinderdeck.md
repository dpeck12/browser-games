# Cinderdeck design doc

> **ARCHIVED 3 Dec 2026 (Dan: played it, did not like it, parked), code in retired/cinderdeck**

- **Folder:** `retired/cinderdeck` (was `games/cinderdeck`)
- **Doc type:** as-built (written as intent on 2026-11-28, updated from the code on 2026-11-29 when the first build was made)
- **Last checked against the code:** 2026-11-29, the commit that adds `games/cinderdeck` (parent be73061; the shared meta system from #249 is committed in 87900ca) Rechecked 2026-11-29: #249 is committed (87900ca) and `meta.ts` is unchanged, so section 2 stands. Rechecked 2026-11-30 after the fight-screen rework (#304): sections 1.1, 3.1, 3.2 and 6.4 and the scorecard reasons for 3.1 and 3.2 changed; nothing else did.
- **Owner:** Dan Peck
- **Related:** ticket #242 (parent #240). Replaces Sprout Empire; retiring it is #246 and waits for a playable Cinderdeck build. Status log [docs/games/cinderdeck.md](../games/cinderdeck.md). Sister doc: [hearthwick.md](hearthwick.md) (#241), which this doc keeps apart on feel.

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Cinderdeck" is a working title and has not been checked on itch.io search. No real person has played this game. Every balance number below was set by the bots in `src/sim/balance.test.ts` until the pass lines in 6.3 were met (the starting values from the intent doc moved: the changes are listed in 6.4), and every number that names a source file was read from it on 2026-11-29.

Three inputs are not final, and this doc says where each is assumed:

1. **Shared meta system (#249).** Done: the game calls `daily`, `submitDaily`, `claimReward`, `unlock`, `bump`, `setMax`, `share`, `streak` and `recordResult` from `packages/core/src/meta.ts` (committed in 87900ca), in `src/meta.ts`.
2. **`docs/portfolio-matrix.md`** did not exist when this doc was written; it does now (#255) and lists this game as the card roguelite slot.
3. **Feel profile, shell variants and art direction (#248, #252, #253).** The game uses the classic shell with the shared Pixi scene (no DOM or text shell) and a theme generated from its brief; the art direction in `packages/core/src/art-directions.ts` (poster) has not been applied to the drawing.

## 0. Concept

- **Hook (one sentence, verb-led):** Spend 3 energy a turn on a 10-card deck to beat enemies whose next move is always shown above their heads, then pick one new card after every fight to build your deck through a 12-fight climb of the Ashen Tower.
- **Audience and session:** Players of deckbuilders and roguelites who want a run that fits a break, on phone or desktop, in a portal iframe or on itch.io. Landscape, 1280 x 720 design size ([design-system.md](../design-system.md) section 3c). One fight is 45 to 75 s; a full 12-fight run is about 15 minutes; an average run ends at fight 7 to 8 (about 9 minutes). A session is 1 to 3 runs (10 to 30 minutes). One-thumb: every action is a tap on a card, then a tap on a target.
- **Nearest live games and the difference:** From general knowledge, not from a portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set).
  - *Slay the Spire* (and its mobile port): the reference for this genre; map branching, relics, 3 acts, 50 to 60 minute runs, paid. Cinderdeck is a short, free, browser-sized cut: a straight 12-fight path, no relics at launch, 15-minute runs.
  - *Free browser deckbuilders on itch.io and CrazyGames*: mostly desktop, mouse-first, small card text. Cinderdeck is built for two taps on a phone, with card text on the board at 31 design units or more.
  - *Our own Sprout Empire* (idle farm, being replaced): no shared verb. The replacement is a different genre, not a reskin.
  - What this does differently: runs short enough for one portal session, a daily seed run that every player gets the same, and fixed enemy patterns that can be learned by tapping an enemy. Whether that is enough in a crowded genre: no evidence yet. The hook check of 2026-11-29 ([research/hook-check-cinderdeck-2026-11-29.md](../research/hook-check-cinderdeck-2026-11-29.md), search summaries only, not play-tested) found the itch.io deckbuilder tags active with many HTML5 entries (Slay the Web, Cyber Horde, Guild Of Zany, Loop Deck, Demon Bluff and others) and found no CrazyGames deckbuilder in those searches. Test still open: ten minutes in Slay the Web and Demon Bluff, and one more search on crazygames.com and poki.com, before more than the first 4 fights are built.

## 1. Core loop and mechanics

### 1.1 The 30-second loop

One player turn is the loop.

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Read | Looks at the 5 cards drawn and each enemy's intent (an icon and words: Attack 7, Block 5, Attack 3x2, Stronger +2) | Hand fans in over 0.4 s; intents sit above the enemies | 3 to 8 s | None |
| 2. Raise | Taps a card | Card lifts and grows to 1.6x showing its full text; valid targets glow | 0.12 s | None |
| 3. Play | Taps the glowing enemy (or taps the raised card again if it has no target) | Card flies to the target in 0.25 s, hit flash, a damage or block number rises for 0.6 s; heavy low thump or metal clink | 0.25 s per card | Damage, block, or a status |
| 4. Repeat | Plays more cards while energy lasts (3 per turn, cards cost 0 to 3) | Energy pips go out as they are spent | 5 to 15 s | Kills pay out at once (enemy falls, Ash text) |
| 5. End turn | Taps End Turn | Unplayed cards slide to the discard; each enemy acts in turn, 0.5 s each; your block absorbs first, then HP | 1 to 2 s | Staying alive |

A turn is 10 to 25 s; a fight is 3 to 5 turns. At the end of a fight the first reward appears within 1 s.

### 1.2 Why one loop is fun on its own

Intent: with the enemy's attack visible, each turn is a small puzzle of 5 cards and 3 energy ("kill it before it hits, or block it, or take it and kill sooner"). The loop needs no unlocks: the 10-card starter deck must make a fight with real choices (at least 2 distinct playable lines in a typical hand). The fight is pure logic in `src/sim/battle.ts` (no Pixi), settled with bots before any art was made. Results, 500 seeded runs at Heat 0 (`src/sim/balance.test.ts`, run 2026-11-29):

- The random-legal-card bot wins 0% and reaches fight 5 in the median run (pass lines: at most 3%, fight 3 or later).
- The greedy bot (plays the card with the best score per energy: kills first, then block when the shown attack would hurt, then damage and burn) wins 24% on Cinder, 28% on Ward and 29% on Spark (pass line: 20 to 40%).
- The greedy bot reaches 9.7 to 10.6 fights on average against 5.3 for the random bot, a gap of 4.3 or more fights (pass line: 1.5).

Bots cannot say whether it feels good. That is settled by 2 minutes of self-play by the owner, then 5 cold playtests (6.3); neither has happened yet.

### 1.3 Choices and risk versus reward

- **Which cards to play, and in what order.** Energy is 3, so a 5-card hand rarely plays all of it. Playing Kindle (applies Burn) first makes later hits worth more; playing Guard first wastes it on a turn where the enemy is not attacking.
- **Block now or damage now.** Block is lost at the start of your next turn (it does not carry over), so blocking an enemy that is not attacking is wasted. Killing an enemy first removes its attack entirely, so the trade is: spend energy on damage to cut incoming damage, or on block to keep HP.
- **Which card to take after a fight.** Three random cards from the owned pool are offered, with Skip (heal 6 HP instead). A bigger deck draws the good cards less often, so skipping is a real option. This is the roguelite choice: cards that make a short-term fight easier against cards that make the whole run work.
- **Rest or upgrade.** At the 2 rest points the player heals 30% of max HP, or upgrades one card (damage, block, burn, thorns and heal +30%, rounded up; draw and energy are not changed, so those cards cannot be upgraded, `upgraded` in `src/sim/cards.ts`).
- **Best known strategy (a prediction, untested):** keep the deck near 12 to 14 cards, take cards that add damage and a source of block together, skip cards that do neither, and heal at the second rest. It is not the only strategy because Burn and thorn builds trade slower kills for less damage taken, and a 0-cost draw deck wins by playing more cards per turn. Test: compare the greedy bot on the three starter decks over 500 seeds each; if one deck's win rate is more than 15 points above the others, rebalance its cards. Result: 24%, 28% and 29%, a spread of 5 points. The first build had Cinder at 1% and Ward at 75%; Cinder's starter deck and burn numbers were changed until the three met (see 6.4).

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Hand, energy, deck | Draw 5 per turn, 3 energy, hand cap 8 (extra draws are discarded), reshuffle the discard when the draw pile is empty | `src/sim/battle.ts` (to be written) |
| Select and play | Tap a card to raise it (it grows to 1.3x and shows its rules text); tap an enemy to play it there, or tap the raised card again (it plays on the only enemy, or has no target). With several enemies a card that needs a target waits for the tap on one. Tapping elsewhere lowers it. Dragging a card is cut | `src/play.ts` |
| Hit areas | Card hit box 6 units larger than the card on each side; enemy hit box 220 x 300 units (`enemyRect`) | `src/play.ts` |
| Input to response | Raise starts on the same frame as the tap | to be measured with the `?playtest=1` frame log (not wired into this game yet) |
| Animation times | Card ease about 14 per second (`CardView.step`), card fly 0.25 s, number rise 0.6 s, enemy action 0.5 s, enemy lunge 0.3 s, boss banner 1.6 s | `src/play.ts`, `src/card-view.ts` |
| Fast-forward | Tapping during the enemy turn runs it at 3x. A "Fast" toggle on the title makes the enemy turn 2x | `src/play.ts` |
| Undo | None for a played card; lowering a raised card is free | design choice |
| Shake | `Shake(10, 0, 2.5)` from `packages/core/src/juice.ts`; trauma added: damage taken 0.5, kill 0.4, block break 0.3, a hit on an enemy 0.1. Hit-stop is cut (the game is turn-based) | `src/play.ts` |
| Keyboard | 1 to 8 raise a card, Left and Right cycle targets, Enter plays, E ends the turn, Escape lowers or pauses, P pauses, M mutes | `src/play.ts` |
| Turn logic | Turn-based: the sim advances by actions, not by time. Animation speed never changes an outcome | `src/sim/battle.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Fights 1 to 3 (Cellar) | 1 to 2 enemies of 14 to 26 HP, intents of 4 to 9 damage; fight 1 is scripted (a fixed opening hand of the Strikes and Guards in the deck, one Cellar Rat of 14 HP that attacks for 5) | `src/sim/enemies.ts` |
| Fight 4 | First elite, the Slag Brute: 46 HP with a 3-step pattern (attack 10, gain 2 strength and 8 block, attack 13) | `src/sim/enemies.ts` |
| Rest after fight 4 | Heal 30% or upgrade a card | `REST_AFTER` in `src/sim/enemies.ts` |
| Fights 5 to 7 (Foundry) | Groups of 2 to 3; first multi-hit and strength enemies | `src/sim/enemies.ts` |
| Fight 8 | Second elite, the Clockwork Knight: 56 HP, shields all enemies, with one Foundry enemy beside it | `src/sim/enemies.ts` |
| Rest after fight 8 | As above | `REST_AFTER` in `src/sim/enemies.ts` |
| Fights 9 to 11 (Belfry) | Groups of 2 to 3; enemies that add junk cards (Ash, cost 1, does nothing, exhausts when played) to your discard | `src/sim/enemies.ts` |
| Fight 12 | The Ashen Warden: 90 HP, two phases (a 3-step pattern, then at 45 HP a faster 2-step pattern) | `src/sim/enemies.ts` |
| Heat 1 to 5 (Heat 1 opens with the first win, each higher one with a win at the highest open Heat) | One modifier per level, stacking: +10% enemy HP; elites take one more action; start HP 54; no heal on Skip; boss gains a third phase at 18 HP | `heatRules` in `src/sim/enemies.ts` |

Every enemy has a fixed pattern (a cycle of 2 or 3 intents), so tapping an enemy shows its whole pattern and it can be learned. What stops one strategy always working: the three zones add multi-hit enemies (which beat pure block), junk-adding enemies (a dead Ash card is a bigger share of a thin deck, so they hurt small decks more and stop "skip every reward" winning), and Heat changes the numbers. Each zone is checked by the sim: the greedy bot's clear rate over the fights of the zone must fall inside a band set per zone (6.3, `src/sim/balance.test.ts`).

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Fight 1, scripted: the Cinder starter deck, 3 energy, one enemy with a visible intent, a teach hand showing the two taps | The first tap on Play |
| Minute 5 | Fights 2 to 4: the first card reward (3 cards or Skip), the first elite, the first rest | Winning fight 1; the run continues without menus |
| Minute 15 | The end of the first run (a loss around fight 7 to 8, or a win): Ash earned, the first vault unlock, the Ward deck, and today's daily run (open from the first minute) | Ash from the run (2.4); finishing any run unlocks Ward |

The Spark deck unlocks on reaching zone 3 (fight 9). Heat 1 unlocks on the first win.

### 2.2 Playtime and replay

- **First session:** 1 to 2 runs, 10 to 25 minutes. An estimate, not measured.
- **Time to see everything:** 23 locked cards cost 765 Ash in total (2.4, `vaultTotal` in `src/sim/cards.ts`) at about 25 to 35 Ash per run (the greedy bot earns 24 to 33), so about 25 runs, or about 4 hours, plus 5 Heat levels at one win each, plus 3 decks. Estimate; the test is the `?playtest=1` log and the 30-day sim in 6.4.
- **Replay drivers:** the daily seed run (the same fights, rewards and draws for everyone that day), 3 starter decks with different play (burn, block and thorns, cheap draw), 24 locked cards, Heat 1 to 5, and achievements.
- **What changes between runs:** the enemy order within a zone, the reward cards offered, and the draw order are all drawn from a run seed. A normal run has a random seed. The daily uses `dailySeed("cinderdeck", day)` from `meta.daily().seed` and the Cinder deck, so scores compare.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Hit flash, number, sound | Every card played | Every 2 to 5 s |
| Enemy falls, Ash text | A kill | Every 30 to 60 s |
| Card pick (3 cards or Skip) | Winning a fight | Every 45 to 75 s |
| Rest (heal or upgrade) | After fights 4 and 8 | About every 5 minutes |
| Ash (3 per fight won, 6 per elite, 15 for the boss, +20 for a win) | End of a run, shown as a count-up | Every run, 9 to 15 minutes |
| Vault unlock (a new card in the owned pool) | Ash total reaches the next cost | About every 1 to 3 runs early, 2 to 4 runs later |
| Daily reward (Meta defaults: 10 + 2 per streak day, cap 50, paid out as Ash) | `claimReward()` the first time the game opens each local day; shown as a line on the title | Daily |
| Streak, with a grace day every 7 streak days (max 2 held) | `recordPlay()` on a new local day | Daily |
| Achievement | A counter reaches its target | See 2.4 |
| First win, Heat 1 | Beating the Warden | Once, at about 15 minutes of play on a good run |

Short hits (cards, kills) are balanced by a run-length goal (the Warden) and a long goal (the vault and Heat 5).

### 2.4 Monetisation

- **No purchases.** No shop, no real-money currency, and nothing about a card can be bought.
- **Ash** is the only currency. It comes from runs and from the daily reward. It unlocks cards in a **fixed order** shown in the vault with a progress bar, so there is no random unlock to chase: the next card costs 20 for each of the first 6, 30 for the next 8 and 45 for the last 9 (23 cards, total 765, `vaultCost` in `src/sim/cards.ts`). The Ash balance is tracked by the game as a stat (`ashEarned`), and each unlock calls `meta.unlock(cardId)` when the balance passes the next cost; the stat `ashSpent` records what unlocks cost, because `Meta` has no spend method (the same gap as in [hearthwick.md](hearthwick.md) 6.4).
- **Ads, if the portal runs them:** through `RunBreaks`, never by a direct portal call. None before the first run ends, and none in the first 5 minutes. After that, one break on the end-of-run screen at most once per 2 runs. One optional rewarded ad on the "You fell" screen (shown before the run is recorded) revives the player once per run at 20% of max HP, and is free on builds with no ads. Never during a fight. If an ad fails to load, the screen says "No ad available" and the player can end the run.
- **Dark patterns avoided:** no timers, no energy, no fake scarcity, no expiry on Ash or unlocked cards, no loss for missing a day beyond the streak (the shared meta rule), and a grace day covers one missed day when held.
- **Achievements (12, `src/meta.ts`):** `runs` 1, 10 and 25; `wins` 1 and 5; `fights` 50 and 200; `dailies` 7; `bossKills` 3; `cardsOneTurn` 8 (set with `setMax`); `elites` 10; `noDamageFights` 5.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 3 s or less on a mid phone (5 s budget). First card played: 10 s or less after load. First reward (the first enemy takes damage): 12 s or less. The game starts in fight 1 with no menu.
- **What teaches the game (no wall of text):** fight 1 is the tutorial and has a fixed opening hand of the Strikes and Guards in the deck (Cinder has 2 Strikes and 3 Guards in 10 cards, Ward and Spark 3 and 3) against one enemy that attacks for 5. On a new save a **coach line** (`coach()` in `src/play.ts`, a pill at the top of the fight screen, one sentence at 34 design units) names the one next action and a ghost hand points at it, following the state of the fight: "Tap a red attack card to pick it up.", then "Now tap the enemy to play it.", then (after the first hit, with the rat about to hit for 5) "It hits for 5. Block it with a Guard.", then "Out of energy. Tap End Turn." if nothing is playable; End Turn also pulses when nothing is playable, in every fight. The coach is not a fixed script, so it still makes sense if the player acts in another order. It ends, and is remembered in the save (`taught:first-fight`), when fight 1 ends or the player taps Skip. The enemy intent says what it does in words ("Attack 5") and cards say "Damage" or "Block", not "dmg". The first reward screen says "Tap a card to add it to your deck" and its Skip button says what Skip does ("Skip (heal 6)"). `e2e/cinderdeck-first-fight.spec.ts` checks the coach text at each step.

### 3.2 Screens and hierarchy

Screen list: title (Play or Continue, Daily, Deck, Heat, Vault, Fast, Calm, streak line, mute), fight, card reward, rest, upgrade picker, "You fell" (revive or end the run), pause (Resume and Home; Home abandons the run and keeps the Ash for the fights won), end of run (win and loss), vault (cards and Ash progress) with a second page for the 12 achievements. Settings are the Fast and Calm toggles on the title and the mute button. The game uses the shared Pixi scene (the DOM and text shell from #252 is not used).

```
Fight screen (1280 x 720), after the 30 Nov rework
+--------------------------------------------------------------+
| Fight 5 / 12 Foundry   [ coach: Tap a red attack card ]  [II][m]|
| Ash 12                     (first fight only)            [Skip]|
|                                                              |
| HP 41/60              [Attack 7]  [Attack 3x2]               |
| ======== (bar)           enemies, up to 3 (235 apart)        |
| Block 5  Thorns 2     Cinder Rat   Slag Imp                   |
| Energy 3/3            HP 18/22     HP 16/16        [End Turn] |
| (o)(o)(o)                                          Draw 7 Disc 3|
|                    (clear band, about 70 units)              |
|  ___   ___   ___   ___   ___                                 |
| |Str| |Grd| |Str| |Kin| |Grd|   hand: 230 x 265, bottom 704  |
| | 6 | | 5 | | 6 | | 5 | | 5 |                                 |
| |Damage Block ...                                            |
+--------------------------------------------------------------+
```

```
End-of-run screen (loss)
+--------------------------------------------------------------+
|   Run over. The tower wins. Fight 8 of 12                    |
|   Ash earned: 8 fights x 3 = 24   (+0 win bonus)             |
|   Vault: next card at 20 / 20  -> UNLOCKED: Cinder Wave      |
|   Streak 3 days   Daily: not played                          |
|                                                              |
|   [New run] (primary)   [Daily]   [Revive: watch an ad]      |
+--------------------------------------------------------------+
```

What the player must read, in priority order: (1) enemy intents, (2) the hand and each card's cost and number, (3) energy, (4) own HP and block, (5) enemy HP, (6) draw and discard counts, (7) Ash and fight number. Card text on the board is limited to the number and a keyword icon (for example "6" with a sword, "5" with a shield, "Burn 3"), kept at 31 design units or more; the full text appears at 1.6x when the card is raised. The player's HP, Block and Energy sit in a column at the left (x 28, y 140 to 340) and End Turn, the piles and Skip in a column at the right, so the band between the enemies and the hand (y 400 to 440) stays clear and a raised card (which grows to 1.3x and reaches y 353) does not cover them. Tap targets: cards 230 x 265, End Turn 240 x 88, enemies 220 x 300.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Card types differ by frame shape and icon (attack: notched frame and sword; skill: round-cornered frame and shield; power: star frame). Enemy intents are icons with numbers, never colour alone. Player energy and HP are numbers | Not yet checked with a simulator. Test: render each palette through deuteranopia and protanopia filters |
| Text size | Nothing the player must read below 31 design units; full card text at 1.6x on raise | No user text scale |
| Controls | Tap, drag and keyboard all work; no timed input, no hold, no precision drag | No remapping |
| Audio cues | Every sound has a visual twin (hits flash, block is a shield number, a kill is a number). Fully playable muted | No captions needed (no speech) |
| Motion | The "Calm" toggle on the title turns shake, the red flash, particles and the enemy lunge off and makes card flight instant (`settings.calm` in `src/play.ts`) | Calm is not read from the system reduced-motion setting at launch |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Touch: tap-tap or drag | Landscape only; a portrait phone shows the rotate notice as other games do. Uses `safe-area.ts`. At 852 x 393 the scale is about 0.47: a card is 108 x 141 px, the 31-unit text is 14 px |
| Desktop | Mouse (same as touch) and keyboard (1.4) | Canvas letterboxed to 16:9 |
| Portal iframe | As desktop | Sizes to test: 960 x 540, 800 x 450, 640 x 360. At 640 x 360 a card is 102 x 135 px and the 31-unit text is 15 px; five cards need an overlap of 12% (checked by layout test) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief ([design-system.md](../design-system.md) five choices, proposed, confirmed by #253): **setting** the Ashen Tower, a burnt-out clockwork tower lit by embers; **mood** tense (mood-assigned display font Barlow Condensed); **mode** dark; **energy** medium to high; **shape language** angular cut-metal cards with hard corners and a sharp outline. The tie between look and mechanic: the room's light is the player's remaining HP, so the background warms and brightens near full HP and goes dim and cold at low HP, which carries the risk without a number.

Palette, generated from the brief (`fire`, `tense`, `dark`, `medium`, `actionShift: 120` in `scripts/design/briefs.mjs`; without the shift Cinderdeck's primary matched Pebble Colony's): ash background `#1e0401`, text `#fceeeb`, primary `#e196f3`, danger red `#ff645f`, accent `#c3e151`, in `src/theme.ts`. It passes `scripts/design/check-portfolio.mjs`, including "no two of the games look alike" against the existing dark games and Hearthwick.

Feel profile (for #248): tense, untimed (turn-based, pressure from telegraphed attacks), session-based (a run), dark; music about 90 bpm, low strings and a muted drum; sound character metal, wood and flame. Pairs with Hearthwick (calm, light) so the two new games sit at opposite ends.

**Art direction: Poster (#271, 29 Nov 2026; supersedes the Barlow Condensed font above).** Brief gains `art: "poster"`: Oswald 700 (upper case), shapes radius 4, panel 6, outline 4, hard shadow 8. The room is a flat ember-sun disc with a halftone rim and a halftone floor; the soft glow ellipses are gone, and the inner disc brightens with the player's HP (the light-follows-HP idea, now in flat shapes). Enemies and every card carry a hard offset shadow (8 units); card frames keep their silhouette cue (notched, round, slab). Buttons use the poster surface. Layout, tap targets, text sizes and sim unchanged. Critique 8 of 12 (`test-results/critique/cinderdeck/critique.md`, scored by the drawing agent).

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Raise a card | Lifts and grows 1.6x, targets glow | Paper slide |
| Play an attack | Card flies 0.25 s, hit flash, white number, 40 ms hit-stop | Metal strike; pitch up a step per attack played this turn (cap 5) |
| Play block | Shield flash on the player, blue number | Clink |
| Burn applied | Small flames on the enemy | Soft whoosh |
| Take damage | Red vignette 0.25 s, shake 5 units, HP number | Low thump |
| Block broken | Shield shatter, shake 3 units | Glass crack |
| Kill | Enemy collapses to embers 0.3 s, shake 4 units | Low chime |
| Card reward chosen | The card drops into the deck pile | Soft thud |
| Win the run | The row of twelve tower windows at the top fills one per fight won, so all twelve are lit at the end (no separate 2 s sequence) | Rising chord |
| Loss | Room dims 30%, no shake | One low note |

Audio sources and licences: effects are generated in code through `packages/core/src/audio.ts` (`SoundSpec` in `src/sfx.ts`), so there is no sample licence to track. Music uses the shared music system (`MusicPlayer`) with a tense config in `src/music.ts` (D phrygian, 90 bpm, volume 0.17); energy rises as HP falls. Any recorded track picked by ear needs a line in the asset licence manifest and a person chooses it, so it goes on the board as `needs-human`. Nobody has listened to the music or the sounds yet. Silent on purpose: the card reward screen has no music sting, so the choice is not rushed.

### 4.3 Shareable moments

- A one-turn kill chain: 4 or more cards played in a turn, ending in a kill (about 3 s).
- The Warden falling with all twelve tower windows lit (about 4 s), the trailer ending.
- The end-of-run summary card, with the final deck as a strip of cards.
- The daily result text from `meta.share({ title: "Cinderdeck Daily", score, extra: ["Fights 9 of 12", "Deck: 13 cards"] })`: plain text, no tracking link.
- Cover and preview video go in `release/itch-covers/` and `release/itch-gif-covers/` per the project notes.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

- **Renderer:** Pixi through `packages/core` (`game.ts`, `scene.ts`, `loop.ts`, `hud.ts`, `theme.ts`), because the shared overlays (`teach.ts`, `end-panel.ts`, `mute-button.ts`) draw in Pixi. No physics. Movement is tweened (`juice.ts` `Tween`, `ease`). Cards are vector shapes drawn with Pixi `Graphics` and text (`CardView` in `src/card-view.ts`), redrawn only when the card changes, so there are no image assets to load. If #252's DOM or text shell lands first and suits cards, the render layer is swapped without touching `src/sim/`.
- **Core parts used:** `Rng` and `hashSeed` (`rng.ts`), `SafeStorage` (`storage.ts`), `Meta` (`meta.ts`, #249), `TeachOverlay` (`teach.ts`), `EndPanel` (`end-panel.ts`), `Analytics` (`analytics.ts`), `simulate` (`sim-harness.ts`), audio and music modules, `Shake` and `HitStop` (`juice.ts`).
- **Separation:** `src/sim/battle.ts` is pure logic with no Pixi and no DOM. It takes a run state and an action (play card, end turn, pick reward) and returns events (draw, play, damage, block, status, kill, intent). `src/play.ts` plays the events as animation. A run state is plain data, so it can be saved and replayed.
- **Determinism:** one `Rng` per fight, seeded from the run seed and the fight number; draws, shuffles and reward offers use it in a fixed order. The daily seeds from `meta.daily().seed`. Same seed and same actions give the same run, which lets bots compare decks and strategies and makes the daily fair.
- **Sim adapter:** `SimAdapter<S>` from `sim-harness.ts` with `tick` as one bot action (play a card or end the turn); `progress` is fights won, so a stuck bot is caught as a stall.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | Not built yet | The display test and a throttled-network run |
| Frame rate | 60 fps on a mid phone | Not built yet | `rateAudit` in `sim-harness.ts` (the sim result must be the same at 60, 144 and 240 Hz); the soak spec (Test T8) for frame-time drift |
| Bundle size | 1.5 MB total, no image assets (an assumption; portal limits are checked in `docs/portal-status.md` before upload) | 914 KB of JavaScript (259 KB gzip) plus 2 fonts, 2026-11-29 | The build output of `vite build` |
| Memory | Heap within 10% after a 10-minute soak of repeated runs | Not built yet | Soak spec (Test T8) |
| Entities | At most 8 cards in hand, 3 enemies, 20 live damage numbers and 100 particles | Not built yet | Count in the soak spec |

The other "Measured" cells are empty: the first build exists but nobody has timed it on a phone. The sim result is the same at 60, 144 and 240 Hz (`rateAudit` in `src/sim/balance.test.ts`).

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Fight engine, 12-fight path, 3 zones, 2 elites, boss | In | The core of the ticket's "full runs" done condition |
| 40 cards (2 basic, 14 shared, 8 per deck) plus the Ash junk card, 17 owned at the start, 23 in the vault; 15 enemy types | In | Enough for 3 distinct decks; data, not code. Cut from 48 cards and 18 enemies to meet the balance lines with one person's testing time |
| 3 starter decks (Cinder, Ward, Spark) | In | The ticket asks for starter decks between runs |
| Card reward, rest and upgrade | In | The roguelite part |
| Vault (Ash, fixed unlock order), achievements, Heat 1 to 5 | In | Shared meta; Heat is a data table |
| Daily seed run, streak, daily reward as Ash | In | Shared meta |
| Bot tests (greedy, random, deck balance, fight acceptance) | In | The ticket's done condition |
| Mid-fight save and resume | In, light | Saves at each fight start and each reward or rest (6.2, `src/run-save.ts`) |
| Dragging a card onto a target, hit-stop | Cut | Tap and keyboard cover play; the game is turn-based |
| Relics and a branching map | Next | Largest design and balance cost; only after real players finish a run |
| More zones and enemies | Next | After launch data |
| Portrait layout | Next | #252 says to test orientation per game; one at launch |
| Card collection screen with art | Cut | The vault list is enough |
| Paid or random unlocks | Cut, never | Not the design |
| Online leaderboards | Cut | Plain text share only |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | Animation and music freeze, input is ignored. The sim has no timers, so nothing in the outcome depends on how long the tab was hidden. Resumes on focus or when the ad ends |
| Ad calls | Only through `RunBreaks` (2.4); none before the first run ends |
| Saved data (keys, contents) | `SafeStorage` namespace `cinderdeck`. Key `meta` (written by `Meta`, versioned `v: 1`). Key `run` (versioned: the current run's seed, fight number, HP, deck, Heat, a reload count; written at the start of each fight and on each reward). Key `settings` (Fast, Calm, the chosen deck and Heat), key `dailyLive` (the score a daily run had reached, so a reload cannot reroll it), key `taught:first-fight` (written by `TeachOverlay`). Ash, owned cards, decks and Heat reached live in the `meta` record. No personal data |
| Storage blocked | Play continues and nothing is saved; the title shows "Progress can't be saved in this browser". Save robustness is covered by Test T3 |
| Age rating | All ages: stylised cartoon combat with no blood, no chat, no user content, no purchases, no external links except the itch links in `EndPanel` |

## 6. Document quality

### 6.1 Glossary and exact names

- **Run:** one climb, up to 12 fights. **Fight:** one battle. **Turn:** the player's phase then the enemies' phase. **Zone:** Cellar (fights 1 to 4), Foundry (5 to 8), Belfry (9 to 12).
- **Energy:** 3 per turn; a card costs 0 to 3. **Block:** absorbs damage this turn and is lost at the start of the player's next turn. **Burn N:** at the end of each turn the target takes N damage and N falls by 1. **Thorns N:** an attacker takes N damage per hit. **Exhaust:** a card removed for the rest of the fight. **Junk card:** an Ash card (cost 1, does nothing) added to the discard.
- **Intent:** the action an enemy shows it will take next. **Pattern:** an enemy's fixed cycle of 2 or 3 intents.
- **Deck, draw pile, discard pile, hand:** 10 starter cards; draw 5 a turn; hand cap 8. **Pool:** the cards a player owns, the source of rewards. **Starter deck:** Cinder, Ward or Spark.
- **Ash:** the currency, gained per fight and per run. **Vault:** the fixed unlock list. **Heat:** a difficulty level, 0 to 5. **Daily:** the seeded run of the local day. **Day:** a local calendar day as `YYYY-MM-DD` (the `Meta` rule). **Streak and grace day:** as defined in `packages/core/src/meta.ts`.
- Units: design units on a 1280 x 720 canvas; times in seconds.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses (HP reaches 0) | The fight stops and a "You fell" screen offers one revive (by ad where the portal has ads) at 20% HP, once per run; nothing is recorded yet. "End run" records the run and shows the end-of-run screen with fights reached, Ash earned and any unlock. New run needs no wait |
| Restart mid-run | Pause then Home abandons the run: Ash for the fights won is kept, the run is not resumable. Nothing else is lost |
| Tab hidden or ad playing | Animation and music pause; the fight resumes on return. No timer exists to expire |
| Ad fails to load | The end-of-run screen shows without a break; a revive ad that fails shows "No ad available" and the run ends normally |
| Storage blocked or save corrupt | `SafeStorage` and `sanitise` in `meta.ts` fall back to fresh; the game starts as a new player with the starter deck. A `run` record that fails its shape check is dropped, not repaired |
| Page closed or reloaded mid-fight | The run resumes at the start of that fight with HP as it was then; the draw order is reseeded from the run seed and a reload count so a reload cannot replay a known hand. A daily run cannot resume: a reload ends it with the score so far, which is submitted, so a daily cannot be rerolled |
| Resize or rotate | Canvas rescales and keeps the aspect ratio; rotate to portrait shows the rotate notice and pauses |
| Double tap or key mash | A second tap on a raised card plays it once. Taps during an enemy turn are ignored (a tap fast-forwards it). A card cannot be played twice from one tap; the sim rejects an action on a card not in hand |
| Soft-lock possible? | No: a turn ends only when the player taps End Turn, and End Turn is always available. A hand of only unplayable cards (too expensive) ends the turn at once. An empty draw pile and an empty discard leaves a smaller hand, never a stall. The sim's stall detector (no progress for 400 actions) fails the test if a loop exists |
| Clock moved back | The meta rule: the streak does not change and no second reward is paid. The daily keeps its seed for the day it was set |
| Daily played twice | The second attempt can raise the daily best but gives no second streak day or reward (`submitDaily` returns `first: false`) |
| Unlock with a full pool | The vault shows "Vault complete"; further Ash is counted and has no use at launch (stated on the vault screen) |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Random bot wins (Cinder, Heat 0) | 3% or less of 500 seeded runs (measured: 0%) | `simulate` in `packages/core/src/sim-harness.ts`, in `src/sim/balance.test.ts` |
| Random bot median fight reached | Fight 3 or later | Same |
| Greedy bot wins (Cinder, Heat 0) | 20 to 40% of 500 runs (measured: 24%) | Same |
| Greedy minus random | At least 1.5 fights further per run (measured: 4.3 or more on every deck) | Same |
| Deck balance | The three starter decks' greedy win rates within 15 points of each other (measured: 24%, 28%, 29%) | Same, 500 runs per deck |
| Every zone accepted | Greedy clear rate over the zone's fights inside its band (Cellar 90 to 100%, Foundry 80 to 95%, Belfry 70 to 90%; the intent bands were lowered because their product capped the win rate at about 25%, below the 20 to 40% line) | `src/sim/balance.test.ts` |
| Time to first card played | 10 s or less after load | `?playtest=1` log, 5 cold players |
| First fight won by cold players | 4 of 5 | Same |
| Run length | A typical run 8 to 15 minutes; 3 of 5 players start a second run | Same; then the portal dashboard |
| First win | 1 of 5 cold players wins their first run (higher means too easy) | Same |
| Rule understood | 4 of 5 can say what an intent icon means without being told | Ask after the session |
| Desk score on [game-quality-framework.md](../game-quality-framework.md) | 28 of 40 or more (the ticket's line) | Scored before submission |
| Frame rate | 60 fps; the same sim result at 60, 144 and 240 Hz | `rateAudit` |

### 6.4 Status, risks and open questions

Status: first build, 2026-11-29; fight screen and first-fight coach reworked 2026-11-30 (#304) after the owner played it and found the UI squashed and unclear (the old screen put HP, Block and Energy in one row that touched the top of the hand, with the Skip button, the intent and the teach caption crowded together). The rework is checked by screenshots at 852 x 393 and 1280 x 720 and by `e2e/cinderdeck-first-fight.spec.ts`; whether a cold player now plays a card unaided is not known until the cold playtest. The sim, all screens, the meta layer, saves, audio, the teach demo and the test hook exist; 83 tests pass. Not done: a playtest by real people, music chosen by ear, a hook check, the colour-blind check, covers and a preview video, portal checklists. Changes from the intent doc, all made to meet the 6.3 lines: 40 cards instead of 48 and 15 enemy types instead of 18; the Cinder starter deck is 2 Strikes, 2 Guards, 2 Cinder Skin, 2 Kindle and 2 Flare (Kindle burn 5, Flare 5 and burn 3, Cinder Skin block 8 and burn 3); Cellar enemies were made 20 to 30% stronger and Foundry and Belfry 7 to 16%; the zone bands were lowered (6.3); the raised card grows to 1.3x, not 1.6x, and carries its text.

| Risk or question | Test that would answer it |
|---|---|
| A cold player may still not understand the fight screen (the owner found the first version squashed and unclear; the rework is untested on anyone else) | Cold playtest with `?playtest=1`: does the player play a card within 10 s with no help, and which of intent, energy and block do they ask about. If the first card takes over 15 s for 2 of 5 players, the coach needs rework |
| Deckbuilders are a crowded genre on itch.io, and the reference game is well known (hook check, 29 Nov) | Play Slay the Web and Demon Bluff for ten minutes each (run length, phone readability, thumb play, daily mode); one more portal search for CrazyGames and Poki |
| Card text at 31 design units may not fit useful rules on a card | Layout test at 852 x 393 with the 12 longest card texts; if any need more than 3 lines of 14 characters, the card is simplified |
| Balance of 40 cards, 15 enemies and 3 decks is the largest balance job in the portfolio, and the numbers were tuned against one greedy bot | Cold playtests with the win rate logged against the bot's for fights 1 to 6; the pass lines in `src/sim/balance.test.ts` fail if a card or enemy number change breaks them |
| Bots may not play like humans, so greedy win rates could mislead | 5 cold playtests, with the win rate logged against the bot's for fights 1 to 6 |
| Fixed unlock order may feel flat compared with random card drops | Playtest question: did unlocking the next card feel like progress; if not, add a choice of 2 cards at each unlock |
| Reload-based protection against rerolls may frustrate a player who closes the tab by accident | Playtest log of reloads; if over 10% of runs include one, save mid-fight state in full instead |
| `Meta` has no spend method, so Ash uses `ashSpent` as a stat (`ashBalance` in `src/meta.ts`) | Switch if a spend method is added to `Meta` |
| A tense dark game may not sit apart enough from existing dark games | `scripts/design/check-portfolio.mjs` and the 315 x 250 thumbnail test |
| #252 (shell) and #253 (art) are not built, so the render layer may change | Keep `src/sim/` free of Pixi so the render layer can be swapped |
| Whether Sprout Empire players are the same audience (decides how to retire it, #246) | Portal stats at retirement; not a design question |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`. Self-scored by the writing agent before any review; a reviewer re-scores five lines.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook names the verb (spend 3 energy on a deck) and the twist (every enemy's next move is shown) |
| 0.2 | 2 | Audience, phone and desktop, landscape, 45 to 75 s fights, 15 minute runs, 10 to 30 minute sessions, iframe and itch |
| 0.3 | 2 | Competitors named with links from the 29 Nov hook check, the difference stated, the verdict (crowded on itch, CrazyGames unchecked); portfolio fit is in `docs/portfolio-matrix.md` |
| 1.1 | 2 | The five-step turn table with times from 0.12 s to 15 s and the reward for each step |
| 1.2 | 2 | The reason, and three bot checks with measured results (random 0% wins, greedy 24 to 29%, gap of 4.3 fights) in `src/sim/balance.test.ts` |
| 1.3 | 2 | Five named choices, a predicted best strategy, why it is not the only one, and the test that checks it |
| 1.4 | 2 | Hand, energy, hit areas, animation times, fast-forward, shake and hit-stop are numbers with files |
| 1.5 | 2 | Table of 9 stages with what changes, fixed enemy patterns, and the fight acceptance band |
| 2.1 | 2 | Minutes 1, 5 and 15 each name what is available and what unlocked it |
| 2.2 | 1 | First session, total time and replay drivers are quantified, but all are estimates with no data |
| 2.3 | 2 | 10 rewards with trigger and interval, short hits balanced against a run goal and the vault |
| 2.4 | 2 | No purchases, Ash source and costs, ad rules and the dark patterns avoided are all stated |
| 3.1 | 2 | 3 s load, 10 s to first card, fight 1 as the tutorial with a fixed hand and a coach line that names one next action and follows the fight state; checked by an e2e spec, not yet by a person |
| 3.2 | 2 | Screen list, two ASCII wireframes (the fight one redrawn after the rework), reading priority, the left and right column layout, card text limit and tap target sizes |
| 3.3 | 1 | Shapes, icons and visual twins are done; reduced motion is not fully designed and colour-blind is not tested |
| 3.4 | 2 | Three device rows with orientation, safe area, and card pixel sizes at three iframe sizes |
| 4.1 | 2 | Five brief choices, the light-follows-HP idea, a palette proposal and a feel profile |
| 4.2 | 1 | Ten actions with visual and audio feedback, but loudness values are starting values and the music is not chosen |
| 4.3 | 2 | Four 3 to 4 second moments, the share text call and where the covers live |
| 5.1 | 2 | Pixi through core and why, named core parts, the pure sim split, seeded determinism and why it matters |
| 5.2 | 1 | Targets are given and the bundle size is measured (914 KB), but load time, frame rate and memory are not measured |
| 5.3 | 2 | 13 items in, cut or next, each with a reason, all buildable by one person |
| 5.4 | 2 | Pause, ads, save keys and contents, storage blocked and age rating each have a stated behaviour |
| 6.1 | 2 | Glossary with units; numbers throughout; the banned words are absent from the prose |
| 6.2 | 2 | 12 failure situations with the intended behaviour, including reload mid-fight, soft-lock and clock back |
| 6.3 | 2 | 13 pass lines with how each is measured |
| 6.4 | 2 | Status and date, 10 risks, each with the test that answers it |

**Total:** 50 of 54 (93%). **Result:** pass. **Gaps to close:** 2.2 (cold-playtest timings), 3.3 (colour-blind filter test; Calm is not read from the system setting), 4.2 (music and sounds chosen by ear), 5.2 (time load, frame rate and memory on a phone).
