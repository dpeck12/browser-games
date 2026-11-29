# Cinderdeck design doc

- **Folder:** `games/cinderdeck` (does not exist yet; no game code is written until #249 is Done and this doc passes the checker)
- **Doc type:** intent (written before building, 2026-11-28)
- **Last checked against the code:** not applicable yet (no code). Repo state when written: commit 18d3829, with the shared meta system (#249) in the working tree and not yet committed. Rechecked 2026-11-29: #249 is committed (87900ca) and `meta.ts` is unchanged, so section 2 stands.
- **Owner:** Dan Peck
- **Related:** ticket #242 (parent #240). Replaces Sprout Empire; retiring it is #246 and waits for a playable Cinderdeck build. Status log `docs/games/cinderdeck.md` will be created with the first code commit. Sister doc: [hearthwick.md](hearthwick.md) (#241), which this doc keeps apart on feel.

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Cinderdeck" is a working title and has not been checked on itch.io search. No real player has played this game and no code exists. Every number below is a **starting value** set before building, to be tuned by the sim until the pass lines in 6.3 are met, unless it names a source file.

Three inputs are not final, and this doc says where each is assumed:

1. **Shared meta system (#249).** Method names (`recordPlay`, `daily`, `submitDaily`, `claimReward`, `unlock`, `bump`, `setMax`, `share`, `streak`) are read from `packages/core/src/meta.ts` as it stands uncommitted on 2026-11-28. If #249 renames anything, section 2 is updated before code starts.
2. **`docs/portfolio-matrix.md`** did not exist when this doc was written; it does now (#255) and lists this game as the card roguelite slot.
3. **Feel profile, shell variants and art direction (#248, #252, #253) are queued.** 3.2 and 4.1 state what this game wants; each is confirmed or changed when its ticket lands.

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
| 1. Read | Looks at the 5 cards drawn and each enemy's intent (an icon and a number: attack 7, block 5, attack 3 x 2, buff) | Hand fans in over 0.4 s; intents sit above the enemies | 3 to 8 s | None |
| 2. Raise | Taps a card | Card lifts and grows to 1.6x showing its full text; valid targets glow | 0.12 s | None |
| 3. Play | Taps the glowing enemy (or taps the raised card again if it has no target) | Card flies to the target in 0.25 s, hit flash, a damage or block number rises for 0.6 s; heavy low thump or metal clink | 0.25 s per card | Damage, block, or a status |
| 4. Repeat | Plays more cards while energy lasts (3 per turn, cards cost 0 to 3) | Energy pips go out as they are spent | 5 to 15 s | Kills pay out at once (enemy falls, Ash text) |
| 5. End turn | Taps End Turn | Unplayed cards slide to the discard; each enemy acts in turn, 0.5 s each; your block absorbs first, then HP | 1 to 2 s | Staying alive |

A turn is 10 to 25 s; a fight is 3 to 5 turns. At the end of a fight the first reward appears within 1 s.

### 1.2 Why one loop is fun on its own

Intent: with the enemy's attack visible, each turn is a small puzzle of 5 cards and 3 energy ("kill it before it hits, or block it, or take it and kill sooner"). The loop needs no unlocks: the 10-card starter deck must make a fight with real choices (at least 2 distinct playable lines in a typical hand). Evidence so far: none, since no code exists. Plan: write `src/sim/battle.ts` as pure logic (no Pixi) and settle it with bots before any art is made (pass lines in 6.3):

- A random-legal-card bot should reach fight 3 or later in the median run and win at most 3% of 500 seeded runs. If it wins more, the game has no skill.
- A greedy bot (plays the highest damage when it can kill, otherwise the highest block when the shown attack would hurt) should win 20 to 40% of 500 seeded runs on the starter deck at Heat 0.
- The greedy bot should beat the random bot by at least 15 fights reached per 10 runs. If not, the choices do not matter and the card numbers change.

Bots cannot say whether it feels good. That is settled by 2 minutes of self-play by the owner, then 5 cold playtests (6.3).

### 1.3 Choices and risk versus reward

- **Which cards to play, and in what order.** Energy is 3, so a 5-card hand rarely plays all of it. Playing Kindle (applies Burn) first makes later hits worth more; playing Guard first wastes it on a turn where the enemy is not attacking.
- **Block now or damage now.** Block is lost at the start of your next turn (it does not carry over), so blocking an enemy that is not attacking is wasted. Killing an enemy first removes its attack entirely, so the trade is: spend energy on damage to cut incoming damage, or on block to keep HP.
- **Which card to take after a fight.** Three random cards from the owned pool are offered, with Skip (heal 6 HP instead). A bigger deck draws the good cards less often, so skipping is a real option. This is the roguelite choice: cards that make a short-term fight easier against cards that make the whole run work.
- **Rest or upgrade.** At the 2 rest points the player heals 30% of max HP, or upgrades one card (numbers +30%, rounded up).
- **Best known strategy (a prediction, untested):** keep the deck near 12 to 14 cards, take cards that add damage and a source of block together, skip cards that do neither, and heal at the second rest. It is not the only strategy because Burn and thorn builds trade slower kills for less damage taken, and a 0-cost draw deck wins by playing more cards per turn. Test: compare the greedy bot on the three starter decks over 500 seeds each; if one deck's win rate is more than 15 points above the others, rebalance its cards.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Hand, energy, deck | Draw 5 per turn, 3 energy, hand cap 8 (extra draws are discarded), reshuffle the discard when the draw pile is empty | `src/sim/battle.ts` (to be written) |
| Select and play | Tap a card to raise it; tap a target to play, or tap the raised card again if it has none. Tapping elsewhere lowers it. A card can also be dragged up onto a target | `src/play.ts` (to be written) |
| Hit areas | Card hit box 12 units larger than the art on each side; enemy hit box 88 units or more | `src/layout.ts` |
| Input to response | Raise starts on the same frame as the tap | to be measured with the `?playtest=1` frame log |
| Animation times | Raise 0.12 s, card fly 0.25 s, number rise 0.6 s, enemy action 0.5 s, turn banner 0.4 s | `src/play.ts` |
| Fast-forward | Tapping during the enemy turn runs it at 3x. A "fast" toggle in settings makes all animations 2x | `src/play.ts` |
| Undo | None for a played card; lowering a raised card is free | design choice |
| Hit-stop and shake | Hit: 40 ms hit-stop. Damage taken: `Shake` 0.25 s at 5 units. Block break: 0.15 s at 3 units. Kill: 0.2 s at 4 units | `packages/core/src/juice.ts` |
| Keyboard | 1 to 5 raise a card, Left and Right cycle targets, Enter plays, E ends the turn, Escape lowers or pauses | `src/play.ts` |
| Turn logic | Turn-based: the sim advances by actions, not by time. Animation speed never changes an outcome | `src/sim/battle.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Fights 1 to 3 (Cellar) | 1 to 2 enemies of 14 to 24 HP, intents of 5 to 8 damage; fight 1 is scripted (fixed hand, one enemy of 14 HP) | `src/data/enemies.ts` (to be written) |
| Fight 4 | First elite: 40 HP with a 3-step pattern (attack 8, block 8 and gain strength, attack 12) | `src/data/enemies.ts` |
| Rest after fight 4 | Heal 30% or upgrade a card | `src/data/zones.ts` |
| Fights 5 to 7 (Foundry) | Groups of 2 to 3; first Burn and multi-hit enemies | `src/data/enemies.ts` |
| Fight 8 | Second elite: 55 HP, shields its allies | `src/data/enemies.ts` |
| Rest after fight 8 | As above | `src/data/zones.ts` |
| Fights 9 to 11 (Belfry) | Groups of 3; enemies that add junk cards (Ash, cost 1, does nothing) to your discard | `src/data/enemies.ts` |
| Fight 12 | The Ashen Warden: 90 HP, two phases (a 3-step pattern, then at 45 HP a faster 2-step pattern) | `src/data/enemies.ts` |
| Heat 1 to 5 (after the first win) | One modifier per level, stacking: +10% enemy HP; elites +1 intent; start HP 54; no heal on Skip; boss gains a third phase | `src/data/heat.ts` |

Every enemy has a fixed pattern (a cycle of 2 or 3 intents), so tapping an enemy shows its whole pattern and it can be learned. What stops one strategy always working: the three zones add multi-hit enemies (which beat pure block), junk-adding enemies (a dead Ash card is a bigger share of a thin deck, so they hurt small decks more and stop "skip every reward" winning), and Heat changes the numbers. Each fight is checked by the sim: a fight is accepted only if the greedy bot's win rate on it, from a fresh deck of the right size, falls inside a band set per zone (6.3).

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Fight 1, scripted: the Cinder starter deck, 3 energy, one enemy with a visible intent, a teach hand showing the two taps | The first tap on Play |
| Minute 5 | Fights 2 to 4: the first card reward (3 cards or Skip), the first elite, the first rest | Winning fight 1; the run continues without menus |
| Minute 15 | The end of the first run (a loss around fight 7 to 8, or a win): Ash earned, the first vault unlock, the Ward deck, and today's daily run | Ash from the run (2.4); finishing any run unlocks Ward and the daily |

The Spark deck unlocks on reaching zone 3 (fight 9). Heat 1 unlocks on the first win.

### 2.2 Playtime and replay

- **First session:** 1 to 2 runs, 10 to 25 minutes. An estimate, not measured.
- **Time to see everything:** 24 locked cards cost 810 Ash in total (2.4) at about 30 to 45 Ash per run, so about 22 runs, or about 4 hours, plus 5 Heat levels at one win each, plus 3 decks. Estimate; the test is the `?playtest=1` log and the 30-day sim in 6.4.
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
| Daily reward (Meta defaults: 10 + 2 per streak day, cap 50, paid out as Ash) | First `claimReward()` of the local day | Daily |
| Streak, with a grace day every 7 streak days (max 2 held) | `recordPlay()` on a new local day | Daily |
| Achievement | A counter reaches its target | See 2.4 |
| First win, Heat 1 | Beating the Warden | Once, at about 15 minutes of play on a good run |

Short hits (cards, kills) are balanced by a run-length goal (the Warden) and a long goal (the vault and Heat 5).

### 2.4 Monetisation

- **No purchases.** No shop, no real-money currency, and nothing about a card can be bought.
- **Ash** is the only currency. It comes from runs and from the daily reward. It unlocks cards in a **fixed order** shown in the vault with a progress bar, so there is no random unlock to chase: the next card costs 20 for each of the first 6, 30 for the next 8 and 45 for the last 10 (total 810). The Ash balance is tracked by the game as a stat (`ashEarned`), and each unlock calls `meta.unlock(cardId)` when the balance passes the next cost; the stat `ashSpent` records what unlocks cost, because `Meta` has no spend method (the same gap as in [hearthwick.md](hearthwick.md) 6.4).
- **Ads, if the portal runs them:** through `RunBreaks`, never by a direct portal call. None before the first run ends, and none in the first 5 minutes. After that, one break on the end-of-run screen at most once per 2 runs. One optional rewarded ad on the death screen revives the player once per run at 20% of max HP. Never during a fight. If an ad fails to load, nothing is shown and the player continues to the end-of-run screen.
- **Dark patterns avoided:** no timers, no energy, no fake scarcity, no expiry on Ash or unlocked cards, no loss for missing a day beyond the streak (the shared meta rule), and a grace day covers one missed day when held.
- **Achievements (12, `src/meta.ts` to be written):** `runs` 1, 10 and 25; `wins` 1 and 5; `fights` 50 and 200; `dailies` 7; `bossKills` 3; `cardsOneTurn` 8 (set with `setMax`); `elites` 10; `noDamageFights` 5.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 3 s or less on a mid phone (5 s budget). First card played: 10 s or less after load. First reward (the first enemy takes damage): 12 s or less. The game starts in fight 1 with no menu.
- **What teaches the game (no wall of text):** fight 1 is the tutorial and has a fixed hand of 3 Strikes and 2 Guards against one enemy that attacks for 5. The `TeachOverlay` hand from `packages/core/src/teach.ts` shows tap a card, then tap the enemy; then it points at End Turn. The second fight shows the enemy's intent and the first Guard; the first reward screen shows one line ("Pick 1. Skip heals 6."). Each hint is one gesture and one 31-unit line, shown once, and saved.

### 3.2 Screens and hierarchy

Screen list: title (Play or Continue run, Daily, Deck vault, Heat, streak line, mute), fight, card reward, rest, pause (Resume, Abandon run, Home), end of run (win and loss), vault (cards and Ash progress), settings (reduced motion, fast animations, mute). The shell is text-first; if the DOM or text shell from #252 is not ready, the game uses the shared Pixi scene.

```
Fight screen (1280 x 720)
+--------------------------------------------------------------+
| [II]  Fight 5 / 12  Foundry         Ash 12            [mute] |
|                                                              |
|     [ATK 7]          [ATK 3x2]          [BLOCK 5]            |
|   Cinder Rat        Slag Imp          Rust Guard             |
|   HP 18/22          HP 16/16          HP 24/24               |
|   (enemies, 3 at most, each 200 units wide)                  |
|                                                              |
| HP 41/60  Block 5    ( 3 energy: o o o )                     |
|  ___   ___   ___   ___   ___                                 |
| |Str| |Grd| |Str| |Kin| |Grd|     [Draw 7] [Discard 3]       |
| | 1 | | 1 | | 1 | | 1 | | 1 |     [  End Turn  ]            |
+--------------------------------------------------------------+
```

```
End-of-run screen (loss)
+--------------------------------------------------------------+
|        The tower wins. Fight 8 / 12 reached                  |
|   Ash earned: 8 fights x 3 = 24   (+0 win bonus)             |
|   Vault: next card at 20 / 20  -> UNLOCKED: Cinder Wave      |
|   Streak 3 days   Daily: not played                          |
|                                                              |
|   [New run] (primary)   [Daily]   [Revive: watch an ad]      |
+--------------------------------------------------------------+
```

What the player must read, in priority order: (1) enemy intents, (2) the hand and each card's cost and number, (3) energy, (4) own HP and block, (5) enemy HP, (6) draw and discard counts, (7) Ash and fight number. Card text on the board is limited to the number and a keyword icon (for example "6" with a sword, "5" with a shield, "Burn 3"), kept at 31 design units or more; the full text appears at 1.6x when the card is raised. Tap targets: cards 230 x 300, End Turn 240 x 88, enemies at least 88 units.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Card types differ by frame shape and icon (attack: notched frame and sword; skill: round-cornered frame and shield; power: star frame). Enemy intents are icons with numbers, never colour alone. Player energy and HP are numbers | Not yet checked with a simulator. Test: render each palette through deuteranopia and protanopia filters |
| Text size | Nothing the player must read below 31 design units; full card text at 1.6x on raise | No user text scale |
| Controls | Tap, drag and keyboard all work; no timed input, no hold, no precision drag | No remapping |
| Audio cues | Every sound has a visual twin (hits flash, block is a shield number, a kill is a number). Fully playable muted | No captions needed (no speech) |
| Motion | Shake is 3 to 5 units for 0.15 to 0.25 s; a setting turns shake, hit-stop and card flight to instant | The reduced-motion setting is not read from the system setting at launch; its design beyond those three is not done |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Touch: tap-tap or drag | Landscape only; a portrait phone shows the rotate notice as other games do. Uses `safe-area.ts`. At 852 x 393 the scale is about 0.47: a card is 108 x 141 px, the 31-unit text is 14 px |
| Desktop | Mouse (same as touch) and keyboard (1.4) | Canvas letterboxed to 16:9 |
| Portal iframe | As desktop | Sizes to test: 960 x 540, 800 x 450, 640 x 360. At 640 x 360 a card is 102 x 135 px and the 31-unit text is 15 px; five cards need an overlap of 12% (checked by layout test) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief ([design-system.md](../design-system.md) five choices, proposed, confirmed by #253): **setting** the Ashen Tower, a burnt-out clockwork tower lit by embers; **mood** tense (mood-assigned display font Barlow Condensed); **mode** dark; **energy** medium to high; **shape language** angular cut-metal cards with hard corners and a sharp outline. The tie between look and mechanic: the room's light is the player's remaining HP, so the background warms and brightens near full HP and goes dim and cold at low HP, which carries the risk without a number.

Palette proposal: ash background `#16130f`, ember text `#efe6da`, enemy-intent red `#e5533d`, player teal `#39b5a8`. These are proposals; the final set comes from the design-system generator and must pass `scripts/design/check-portfolio.mjs`, including "no two of the games look alike" against Hearthwick (light, cosy) and the existing dark games.

Feel profile (for #248): tense, untimed (turn-based, pressure from telegraphed attacks), session-based (a run), dark; music about 90 bpm, low strings and a muted drum; sound character metal, wood and flame. Pairs with Hearthwick (calm, light) so the two new games sit at opposite ends.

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
| Win the run | The tower's windows light one by one over 2 s | Rising chord |
| Loss | Room dims 30%, no shake | One low note |

Audio sources and licences: effects are generated in code through `packages/core/src/audio.ts` (`SOUNDS`, `varyPitch`), so there is no sample licence to track. Music uses the shared music system (`music.ts`, `music-presets.ts`) with a tense preset; any recorded track picked by ear needs a line in the asset licence manifest and a person chooses it, so it goes on the board as `needs-human`. Loudness: effects at 70% of music level off, music at 35% (starting values, set by ear). Silent on purpose: the card reward screen has no music sting, so the choice is not rushed.

### 4.3 Shareable moments

- A one-turn kill chain: 4 or more cards played in a turn, ending in a kill (about 3 s).
- The Warden falling and the tower windows lighting one by one (about 4 s), the trailer ending.
- The end-of-run summary card, with the final deck as a strip of cards.
- The daily result text from `meta.share({ title: "Cinderdeck Daily", score, extra: ["Fights 9 of 12", "Deck: 13 cards"] })`: plain text, no tracking link.
- Cover and preview video go in `release/itch-covers/` and `release/itch-gif-covers/` per the project notes.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

- **Renderer:** Pixi through `packages/core` (`game.ts`, `scene.ts`, `loop.ts`, `hud.ts`, `theme.ts`), because the shared overlays (`teach.ts`, `end-panel.ts`, `mute-button.ts`) draw in Pixi. No physics. Movement is tweened (`juice.ts` `Tween`, `ease`). Cards are drawn once as vector shapes into cached textures with Pixi text for the numbers, so there are no image assets to load. If #252's DOM or text shell lands first and suits cards, the render layer is swapped without touching `src/sim/`.
- **Core parts used:** `Rng` and `hashSeed` (`rng.ts`), `SafeStorage` (`storage.ts`), `Meta` (`meta.ts`, #249), `TeachOverlay` (`teach.ts`), `EndPanel` (`end-panel.ts`), `Analytics` (`analytics.ts`), `simulate` (`sim-harness.ts`), audio and music modules, `Shake` and `HitStop` (`juice.ts`).
- **Separation:** `src/sim/battle.ts` is pure logic with no Pixi and no DOM. It takes a run state and an action (play card, end turn, pick reward) and returns events (draw, play, damage, block, status, kill, intent). `src/play.ts` plays the events as animation. A run state is plain data, so it can be saved and replayed.
- **Determinism:** one `Rng` per fight, seeded from the run seed and the fight number; draws, shuffles and reward offers use it in a fixed order. The daily seeds from `meta.daily().seed`. Same seed and same actions give the same run, which lets bots compare decks and strategies and makes the daily fair.
- **Sim adapter:** `SimAdapter<S>` from `sim-harness.ts` with `tick` as one bot action (play a card or end the turn); `progress` is fights won, so a stuck bot is caught as a stall.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | Not built yet | The display test and a throttled-network run |
| Frame rate | 60 fps on a mid phone | Not built yet | `rateAudit` in `sim-harness.ts` (the sim result must be the same at 60, 144 and 240 Hz); the soak spec (Test T8) for frame-time drift |
| Bundle size | 1.5 MB total, no image assets (an assumption; portal limits are checked in `docs/portal-status.md` before upload) | Not built yet | The build output |
| Memory | Heap within 10% after a 10-minute soak of repeated runs | Not built yet | Soak spec (Test T8) |
| Entities | At most 8 cards in hand, 3 enemies, 20 live damage numbers and 100 particles | Not built yet | Count in the soak spec |

All "Measured" cells are empty because nothing exists to measure; they are filled in at the first playable build.

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Fight engine, 12-fight path, 3 zones, 2 elites, boss | In | The core of the ticket's "full runs" done condition |
| 48 cards (12 per deck and 12 shared), 24 unlocked at start | In | Enough for 3 distinct decks; data, not code |
| 3 starter decks (Cinder, Ward, Spark) | In | The ticket asks for starter decks between runs |
| Card reward, rest and upgrade | In | The roguelite part |
| Vault (Ash, fixed unlock order), achievements, Heat 1 to 5 | In | Shared meta; Heat is a data table |
| Daily seed run, streak, daily reward as Ash | In | Shared meta |
| Bot tests (greedy, random, deck balance, fight acceptance) | In | The ticket's done condition |
| Mid-fight save and resume | In, light | Saves at each fight start (6.2) |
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
| Saved data (keys, contents) | `SafeStorage` namespace `cinderdeck`. Key `meta` (written by `Meta`, versioned `v: 1`). Key `run` (versioned: the current run's seed, fight number, HP, deck, Heat, a reload count; written at the start of each fight and on each reward). Key `progress` (versioned: Ash totals, owned cards, decks, Heat reached, tutorial flags, settings). No personal data |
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
| Player loses (HP reaches 0) | The fight stops, the end-of-run screen shows fights reached, Ash earned and any unlock. One optional revive by ad at 20% HP, once per run. New run needs no wait |
| Restart mid-run | Pause then Abandon run ends the run: Ash for the fights won is kept, the run is not resumable. Nothing else is lost |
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
| Random bot wins (Cinder, Heat 0) | 3% or less of 500 seeded runs | `simulate` in `sim-harness.ts` |
| Random bot median fight reached | Fight 3 or later | Same |
| Greedy bot wins (Cinder, Heat 0) | 20 to 40% of 500 runs | Same |
| Greedy minus random | At least 1.5 fights further per run | Same |
| Deck balance | The three starter decks' greedy win rates within 15 points of each other | Same, 500 runs per deck |
| Every fight accepted | Greedy clear rate inside the per-zone band (Cellar 80 to 98%, Foundry 65 to 90%, Belfry 50 to 80%) | `src/data/fights.test.ts` |
| Time to first card played | 10 s or less after load | `?playtest=1` log, 5 cold players |
| First fight won by cold players | 4 of 5 | Same |
| Run length | A typical run 8 to 15 minutes; 3 of 5 players start a second run | Same; then the portal dashboard |
| First win | 1 of 5 cold players wins their first run (higher means too easy) | Same |
| Rule understood | 4 of 5 can say what an intent icon means without being told | Ask after the session |
| Desk score on [game-quality-framework.md](../game-quality-framework.md) | 28 of 40 or more (the ticket's line) | Scored before submission |
| Frame rate | 60 fps; the same sim result at 60, 144 and 240 Hz | `rateAudit` |

### 6.4 Status, risks and open questions

Status: intent, 2026-11-28. No code. #249 is open, so section 2 may change when it lands.

| Risk or question | Test that would answer it |
|---|---|
| Deckbuilders are a crowded genre on itch.io, and the reference game is well known (hook check, 29 Nov) | Play Slay the Web and Demon Bluff for ten minutes each (run length, phone readability, thumb play, daily mode); one more portal search for CrazyGames and Poki |
| Card text at 31 design units may not fit useful rules on a card | Layout test at 852 x 393 with the 12 longest card texts; if any need more than 3 lines of 14 characters, the card is simplified |
| Balance of 48 cards, 18 enemies and 3 decks is the largest balance job in the portfolio | Build 20 cards and 8 enemies first, check the bot pass lines, then add the rest |
| Bots may not play like humans, so greedy win rates could mislead | 5 cold playtests, with the win rate logged against the bot's for fights 1 to 6 |
| Fixed unlock order may feel flat compared with random card drops | Playtest question: did unlocking the next card feel like progress; if not, add a choice of 2 cards at each unlock |
| Reload-based protection against rerolls may frustrate a player who closes the tab by accident | Playtest log of reloads; if over 10% of runs include one, save mid-fight state in full instead |
| `Meta` has no spend method, so Ash uses `ashSpent` as a stat | Raise on #249 before code; switch if a spend method is added |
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
| 1.2 | 1 | The reason and three bot checks are written, but no evidence exists because there is no code |
| 1.3 | 2 | Five named choices, a predicted best strategy, why it is not the only one, and the test that checks it |
| 1.4 | 2 | Hand, energy, hit areas, animation times, fast-forward, shake and hit-stop are numbers with files |
| 1.5 | 2 | Table of 9 stages with what changes, fixed enemy patterns, and the fight acceptance band |
| 2.1 | 2 | Minutes 1, 5 and 15 each name what is available and what unlocked it |
| 2.2 | 1 | First session, total time and replay drivers are quantified, but all are estimates with no data |
| 2.3 | 2 | 10 rewards with trigger and interval, short hits balanced against a run goal and the vault |
| 2.4 | 2 | No purchases, Ash source and costs, ad rules and the dark patterns avoided are all stated |
| 3.1 | 2 | 3 s load, 10 s to first card, fight 1 as the tutorial with a fixed hand and one gesture |
| 3.2 | 2 | Screen list, two ASCII wireframes, reading priority, card text limit and tap target sizes |
| 3.3 | 1 | Shapes, icons and visual twins are done; reduced motion is not fully designed and colour-blind is not tested |
| 3.4 | 2 | Three device rows with orientation, safe area, and card pixel sizes at three iframe sizes |
| 4.1 | 2 | Five brief choices, the light-follows-HP idea, a palette proposal and a feel profile |
| 4.2 | 1 | Ten actions with visual and audio feedback, but loudness values are starting values and the music is not chosen |
| 4.3 | 2 | Four 3 to 4 second moments, the share text call and where the covers live |
| 5.1 | 2 | Pixi through core and why, named core parts, the pure sim split, seeded determinism and why it matters |
| 5.2 | 1 | Targets are given, but every "Measured" cell is empty because nothing is built |
| 5.3 | 2 | 13 items in, cut or next, each with a reason, all buildable by one person |
| 5.4 | 2 | Pause, ads, save keys and contents, storage blocked and age rating each have a stated behaviour |
| 6.1 | 2 | Glossary with units; numbers throughout; the banned words are absent from the prose |
| 6.2 | 2 | 12 failure situations with the intended behaviour, including reload mid-fight, soft-lock and clock back |
| 6.3 | 2 | 13 pass lines with how each is measured |
| 6.4 | 2 | Status and date, 10 risks, each with the test that answers it |

**Total:** 49 of 54 (91%). **Result:** pass. **Gaps to close:** 1.2 (bot results once `src/sim/battle.ts` exists), 2.2 (cold-playtest timings), 3.3 (colour-blind filter test and the reduced-motion design), 4.2 (pick the music preset and set loudness by ear), 5.2 (measure every budget on the first build).
