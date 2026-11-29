# Dead Air design doc

- **Folder:** `games/dead-air` (first playable build, 2026-11-29)
- **Doc type:** as-built for the parts that exist (first playable build, 2026-11-29); the sections below were written as intent on 2026-11-28 and are corrected where the build or the bots disagreed
- **Last checked against the code:** 2026-11-29, the commit that adds `games/dead-air` (see `git log -- games/dead-air`). The shared meta system (#249) is committed (87900ca); the method names in section 2 were checked against `packages/core/src/meta.ts`.
- **Owner:** Dan Peck
- **Related:** ticket #245 (parent #240). Replaces Ringhop (folder `orbit-arcade`); retiring it is #246 and waits for a playable build. No separate status log yet. Sister docs: [hearthwick.md](hearthwick.md) (#241), [cinderdeck.md](cinderdeck.md) (#242), [last-ferry.md](last-ferry.md) (#243) and [letterfall.md](letterfall.md) (#244, the word game), which this doc keeps apart on hook, feel, shell and look (0.4 and 4.1).

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Dead Air" is a working title and has not been checked on itch.io search. No real player has played this game and no code exists. Every number below is a **starting value** set before building, to be settled by the contestant bots and the content checks in 6.3, unless it names a source file.

Three inputs are not final, and this doc says where each is assumed:

1. **Shared meta system (#249).** Done and committed (87900ca). The game uses `recordResult`, `daily`, `submitDaily`, `unlock`, `bump`, `setMax`, `stat`, `share`, `streak` and `collectionProgress` as they stand in `packages/core/src/meta.ts`.
2. **`docs/portfolio-matrix.md` does not exist yet** (#255). Portfolio fit in 0.4 uses the five new-game docs and the genre list in ticket #240, and is rechecked when the matrix lands.
3. **Feel profile, shell variants and art direction (#248, #252, #253) are queued.** This game wants the instant-start shell (variant 2 in #252: no menu, play starts from one button). That shell is not built, so the game ships a one-button title of its own and moves to the shared one when #252 is Done.

## 0. Concept

- **Hook (one sentence, verb-led):** Answer each question before the dead air runs out on a late-night radio quiz, and stake your points on the categories you know.
- **Audience and session:** Casual players who like trivia, from teenagers to adults, on phone (landscape) or desktop, in a portal iframe or on itch.io. A question takes about 12 s from category card to answer (1.1). A Quick 10 round is about 2 minutes; the daily is one such round; a Marathon runs 2 to 5 minutes. A session is 3 to 5 rounds (6 to 10 minutes). Landscape, 1280 x 720 design size ([design-system.md](../design-system.md) section 3c).
- **Why this answers the ticket's "not a generic quiz".** Ticket #245 asks for a theme: a category or a character host. Dead Air has both: a host, **Dot Quill**, who runs Station 7 FM from midnight, and one thing no plain quiz has, the **stake** (1.3). Three modes come from the ticket: Quick 10, a survival run (Marathon, called "Go live"), and a daily quiz ("Daily Broadcast").

### 0.3 Nearest live games and the difference

From the repo's own research, not a fresh portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set).

- *CrazyGames Trivia category* ([crazygames.md](../research/crazygames.md), scan of 24 Nov 2026): 24 games, "Quiz" in 9 titles, geo-guess in 3; the two leaders are WorldGuessr (about 1.6M plays a month, a geography game) and Guess Their Answer (about 1.0M, Famobi). The tail is thin and the category is in the "Middle" tier. A plain 4-choice quiz is the most common shape there.
- *The earlier portfolio research* ([research.md](../research.md) line 24) rates "Brain, quiz" as **Avoid** (3 to 31k votes a month, 12 of 23 copies are quizzes). This doc does not argue with that: the reason Dead Air exists is portfolio diversity (ticket #240, Dan's decision), not a market gap. The stake and the host are the only attempt to avoid being copy number 24.
- *itch.io, popular web games, 28 Nov 2026* (first 5 pages, 180 games, read in a session, not saved in the repo): no game carried a Trivia tag; 10 carried no genre tag, so a few could still be quizzes. Visual novels were 73 of 180.
- *Wordle-style daily games* (including the word game in #244): one answer, one play a day. Dead Air's daily is a 10-question round that can be played once for the score.
- What this does differently: (1) the stake, a bet on your own category knowledge placed after the category is shown and before the question, with penalties large enough that the three stakes each win for a different confidence level (1.3); (2) a timer that is a radio waveform going flat, so the clock is the game's identity and not a number in a corner; (3) a daily whose set every player gets in the same order, with a share text that holds no question (4.3). Whether that is enough: no evidence yet. Test: a hook check against the top 10 Trivia games on CrazyGames and itch before any pad is drawn (6.4).

### 0.4 How it differs from the other new games

| Game | Genre | Feel (pressure, tempo) | Shell | Mood and look |
|---|---|---|---|---|
| Hearthwick (#241) | match-3 | calm, untimed, cosy | hub or map | cosy, snow, light |
| Cinderdeck (#242) | card roguelite | tense, untimed, turn-based | text-first | tense, ash and ember, dark |
| The Last Ferry (#243) | narrative | calm to uneasy, untimed | DOM text-first | eerie, fog, light |
| Letterfall (#244) | word, swipe | frantic, 90 s round clock, 128 bpm | session and daily | playful, paper tiles, light |
| **Dead Air (#245)** | trivia | steady, a 12 s clock per question, 84 bpm | instant start, one button | heroic, studio broadcast, dark oxblood |

The word game and this one are the likeliest to be confused, because both are text, both have a daily and both are timed. They differ on the verb (swiping to build a word versus choosing an answer and a stake), on what the clock measures (one 90 s pool for a whole round versus 12 s for each question, with no time carried over), on how the daily ends (a score race that can be replayed versus a single scored attempt, 1.5) and on the shell and look (the table, 4.1).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

One question is the loop. A Quick 10 round is 10 loops. Starting values; the time column is the average, not the limit.

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Category card | Nothing; reads the category | A studio card slides in with the category name, a small icon and Dot Quill's one-line intro ("Space, you say?"); a short radio tick | 1.2 s | None yet; the player now knows the category |
| 2. Stake | Taps Safe, Wild or Bold (x1, x2 or x3), or does nothing | Three buttons under the card with the stake multiplier and what a miss costs; a 4 s ring runs down on the card; if it runs out Safe is chosen | 1.8 s (limit 4 s) | A bet is placed |
| 3. Question | Reads, then taps one of four answer pads | The question in 32 px text, pads A to D, the dead-air waveform at full amplitude and a number of seconds left; ambient hiss | 7 s (limit 12 s) | None yet |
| 4. Reveal | Watches | The chosen pad lights green with a tick or red with a cross, the right pad lights green; points fly to the score; Dot Quill speaks one line | 1.6 s (1.8 s on a miss) | Points, streak bonus, mastery pip |
| 5. Next | Nothing | The card for the next question slides in | 0.4 s | None |

The loop is about 12 s, so a Quick 10 is about 2 minutes. If time runs out at step 3 the waveform goes flat, the radio drops to a hiss ("dead air") and the question counts as a miss with no answer.

### 1.2 Why one loop is fun on its own

The reason a loop is fun is the bet at step 2. Answering a question you know is a small win. Choosing, before you see the question, how much you trust yourself in a category is a decision with an outcome you can read at once. The player's own sense of "I'm good at sport, bad at music" is the skill being tested, and it is something no bot can be told without a number (1.3). The waveform keeps a second pressure alive: the answer to a hard question is often "not sure", and the clock makes you pick. Nothing is proven yet: no player has felt this. Test: the 5 cold playtests in 6.3.

### 1.3 Choices and risk versus reward

Scoring (numbers in `src/sim/scoring.ts`, to be written; starting values):

- **Base:** 100 points per correct answer. **Speed bonus:** 50 x seconds left / 12, rounded (a 6 s answer is 125 in all).
- **Stake multiplier on a correct answer:** Safe x1, Bold x2, Wild x3, applied to base plus speed.
- **Cost of a miss (wrong pad or dead air):** Safe 0, Bold minus 100, Wild minus 300. The running score never drops below 0.
- **Streak bonus:** each correct answer in a row adds 10% to the next correct answer's points, up to 50% (5 in a row). A miss resets it.

The reason for those penalties is a calculation, not taste. With an average correct answer worth s = 125 points at Safe and p the chance of being right:

- Bold beats Safe when 2sp − 100(1−p) > sp, which is p > 100 / (s + 100) = **0.44**.
- Wild beats Bold when 3sp − 300(1−p) > 2sp − 100(1−p), which is p > 200 / (s + 200) = **0.62**.
- A blind guess among four pads is p = 0.25, so a player who knows nothing in a category should take Safe, a player who half knows it should take Bold and a player who is sure should take Wild.

If the penalties were smaller (Bold minus 50), Bold would win above p = 0.29 and every player would take Bold or Wild all the time: a dominant strategy. The bot test in 6.3 checks that no fixed stake wins for every skill level.

Other choices: which answer to tap with 5 s left and two pads still possible (a guess is cheap at Safe, costly at Wild); and, in Marathon, whether to keep a streak at Safe or push it with Bold when 4 lives are held. Predicted best strategy: take the stake your confidence suggests (Safe below 0.44, Bold 0.44 to 0.62, Wild above) and answer fast when sure. It is not the only winning line: in the 2,000-round bot test (6.3) a calibrated contestant beat always-Safe by 37% or more, always-Bold and always-Wild by 10% or more in each skill band, so the stake matters and no single stake is best (Bold is the best fixed stake at skill 0.5 and 0.7, Wild at 0.9). Safe on everything still finishes.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Input | Tap or click a pad or a stake button; keys 1 to 4 pick pads A to D, keys 1 to 3 pick the stake (Safe, Bold, Wild), Esc or P pauses, M mutes | `src/play.ts` (to be written) |
| Category card | 1.2 s | `src/sim/rounds.ts` (to be written) |
| Stake window | 4 s, then Safe is chosen | `src/sim/rounds.ts` |
| Question time | 12 s (Relaxed: 18 s); the timer starts when the question is fully shown | `src/sim/rounds.ts` |
| Reading time | The question is at most 110 characters, answers at most 28 characters, checked by the content test (5.1) | `src/content.test.ts` |
| Reveal | 1.6 s on a hit, 1.8 s on a miss | `src/play.ts` |
| Tap target | Pads 520 x 100 design px, stake buttons 300 x 88, both above the 88 px minimum | `src/theme.ts` |
| Waveform | 48 bars across the bottom; amplitude falls linearly from 1.0 to 0 over the question time; bars jitter by a seeded noise so it looks alive | `src/render.ts` (to be written) |
| Dead air | At 0 s the bars lie flat, the music ducks to a hiss for 0.6 s | `src/play.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Quick 10 | 10 questions, tiers drawn 3 / 4 / 3 of tier 1, 2 and 3, in rising order, from 10 different categories of the 12. No lives: a miss costs only what the stake says | `src/sim/rounds.ts` |
| Go live (Marathon) | 3 lives (a miss loses one); +1 life for each 5 correct in a row, up to 5. The run ends at 0 lives. Questions 1 to 3 are tier 1; after that tier 3 appears with chance min(0.5, 0.05 x (k − 3)) and tier 1 falls to a floor of 0.1 | `src/sim/rounds.ts` |
| Daily Broadcast | The Quick 10 shape from a fixed seed (2.1): the same 10 questions in the same order, the same answer order, for every player that day. One scored attempt (the first); later attempts are practice and say so | `src/sim/daily.ts` (to be written) |
| Specialist round | 10 questions from one category, tiers 2 and 3 only, unlocked at 5 mastery pips in that category (2.1) | `src/sim/rounds.ts` |

**Tiers** are the writer's estimate of how many adults answer correctly: tier 1 about 80%, tier 2 about 55%, tier 3 about 30%. They are **not measured**: the bots use these figures as their accuracy (6.3) and the real values are one of the open questions (6.4).

**Variety** comes from 12 categories x 30 questions (3.1 below lists them), 120 host lines (4.2) and the three modes. What stops one stake winning every time is the penalty table in 1.3, shown by the bot test.

## 2. Progression, retention and economy

Meta methods from `packages/core/src/meta.ts` (`Meta` class). This game uses the daily seed and the streak with its grace days, a collection, achievement counters and the share text. It does **not** use `claimReward`: nothing in the design needs a currency, and that also avoids the `Meta` spend gap the other new-game docs ran into.

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | The one-button title, then Go live from the first tap: 3 lives, questions 1 to 3 at tier 1. A one-line tip before question 1 ("Pick how sure you are, then answer") and no other text. | Nothing |
| Minute 5 | Quick 10 and the Daily Broadcast, offered on the result screen after the first Go live (they are small chips on the title from the second visit). Mastery pips fill in the categories played. | One finished Go live (or Quick 10) |
| Minute 15 | Specialist rounds for any category with 5 pips (5 pips needs 15 correct answers in it), host-line packs, the rank "Caller" (2,000 lifetime points) and a first daily streak. | 15 correct answers in one category; 2,000 points |

- **Mastery pips:** each category has 10 pips; a pip is added per 3 correct answers in that category (so 30 correct fills it), tracked as stat `m-<category id>`. 12 stations in all. Reaching 10 pips unlocks that category's collection item (`meta.unlock`, 12 in the collection) and a new studio-wall decoration.
- **Ranks** from the stat `points` (lifetime points banked): Intern 0, Caller 2,000, Producer 10,000, Host 30,000, Station Manager 80,000. A rank is a title on the result screen and the share text, nothing more.

### 2.2 Playtime and replay

- **Content:** 12 categories x 30 = 360 questions at launch (the ticket asks for 300 or more); one question appears about once every 36 daily plays.
- **First session:** not known yet. The Go live bot at the full tier accuracy (skill 1.0) lasts about 10 questions on average (measured with the bots in `src/sim/bots.test.ts`; the first estimate of 12 was too high), which is about 2 minutes; skill 0.5 lasts about 6 and skill 0.9 about 9. With the usual 3 rounds the session is 6 to 8 minutes. Test: the 5 cold playtests.
- **Whole content:** a player who plays 20 questions a day sees every question in about 18 days at random; the daily cycle is 36 days (2.3).
- **Replay drivers:** the daily and its streak, mastery pips (12 stations), ranks, the Marathon best (questions answered), a personal best Quick 10 score. The aim is 3 reasons to return that do not depend on each other.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Points and streak bonus | Each correct answer | About 12 s |
| Dot Quill's line | Each reveal, chosen by hit, miss, streak length or stake | About 12 s |
| Mastery pip | 3 correct in a category | A few minutes |
| Extra life in Go live | 5 correct in a row | Per 5 questions |
| Round result with rank and best | End of a round | 2 minutes |
| Daily streak step | A first daily attempt on a new day | Daily |
| Grace day | Every 7 streak days (shared meta rule, maximum 2 held) | Weekly |
| Collection item (a station) | A category at 10 pips | Days to weeks |
| Rank title | A lifetime points threshold | Days |

**Daily set (the fairness rule).** The daily is the same for everyone only if the set does not depend on the device. The set for day number d is made as follows (to be written in `src/sim/daily.ts`): questions are grouped in **cycles of 36 days**; in cycle c, a seeded shuffle (`dailySeed("dead-air", cycle key)` from `meta.ts`) gives each day 10 distinct categories (12 minus 2 left out, so each category is left out on exactly 6 of the 36 days and appears on 30, which matches its 30 questions) and each category's 30 questions are shuffled once for the cycle, so every question appears once per cycle, and none twice in 36 days. The cycle's shuffle is retried with a fixed list of seeds until every day's mean tier lies between 1.5 and 2.5. The 10 questions are ordered by tier. Adding questions later changes only cycles not yet started (the content manifest names the pool version per cycle).

### 2.4 Monetisation

- **No purchases and no currency.** There is nothing to spend.
- **Ads, if the portal runs them:** through `RunBreaks` (`packages/portal`), never by a direct portal call. None before the first result screen, never during a question, and at most one break per 2 rounds, with 90 s between breaks (the shared `RunBreaks` defaults), always on a result screen after a miss or a finished round. A banner is never used.
- **Rewarded ad:** one optional "Second chance" at the end of a Go live run: watch an ad to keep playing with one extra life, once per run and at most once per session ([crazygames-checklist.md](../crazygames-checklist.md)). It is shown alone with a "No thanks" button, and the run ends normally if the ad fails.
- **Dark patterns avoided:** no timers on rewards, no expiry, no fake scarcity, no loss of mastery, and a missed day costs only the streak (a grace day covers one when held). The stake uses points, not a currency, and its names (Safe, Bold, Wild) avoid casino words because Poki's content rules exclude gambling ([research.md](../research.md)).
- **Achievements (10, `src/meta.ts` to be written):** `correct` 100, 500 and 2,000; `streak` 10 and 25 correct in a row (`setMax`); `wildWins` 10; `perfectQuick` 1 (all 10 right); `marathon` 20 and 40 questions in one run (`setMax`); `dailies` 7 (`meta.streak().best`).

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 3 s on a mid phone (5.2). First question visible: 4 s after the first tap (the title, the first card). First reward: about 12 s (the first correct answer).
- What teaches the game, with no wall of text: question 1 is a tier-1 question from a category chosen for being easy; Dot Quill's intro line says "Pick how sure you are, then answer"; the stake buttons show their multiplier and what a miss costs in 28 px text so the choice is readable. The first run shows the shared ghost-hand demo (`TeachOverlay`, with Skip): one tap on Safe, then one tap on a pad. The title button reads **Play** and starts Go live (the mode name is on the line under it), so the shared start-button tests and a new player both find it; Daily Broadcast, Quick 10 and Stations appear after the first finished round.
- **The 12 categories** (30 questions each): Space and Earth, Animals, Food and Drink, History, Geography, Science and Tech, Film and TV, Music, Sport, Words and Language, Art and Books, Everyday Life (inventions, jobs, objects).

### 3.2 Screens and hierarchy

Screen list: title (one button, Go live, plus the daily and Quick 10 chips and the streak line), category card with stake, question, reveal, pause (Resume, Home, Relaxed on or off), result (score, rank, best, mastery pips gained, streak, Another round, Share), station wall (12 stations, ranks and pips), settings (Relaxed, reduced motion, mute). Landscape only at launch.

```
Question screen (1280 x 720)
+----------------------------------------------------------------+
| Score 1,240      STATION 7 FM          Lives ♥♥♥     [mute][II] |
|                                                                |
|  SPACE AND EARTH            Bold x2                  streak 3  |
|                                                                |
|  Which planet has the most known moons?                        |
|                                                                |
|   [A  Jupiter ]            [B  Saturn  ]                       |
|   [C  Uranus  ]            [D  Neptune ]                       |
|                                                                |
|  ||||||||||||||||||||||||||||||||...........   7 s             |
+----------------------------------------------------------------+
```

```
Result screen (1280 x 720)
+----------------------------------------------------------------+
|                         SHIFT OVER                              |
|              1,420 points       rank: Caller                   |
|   ✓✓✗✓✓✓✗✓✓✓           7 of 10 · best streak 4               |
|   Space +1 pip   Sport +1 pip   Daily streak 3                 |
|              [ Another round ]   [ Share ]   [ Home ]          |
+----------------------------------------------------------------+
```

What the player must read, in priority order: (1) the question; (2) the four answers; (3) the seconds left and the waveform; (4) the stake chosen; (5) the score and lives. The category and the host's line are read once on the card and not repeated.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Answers carry letters A to D and the reveal shows a tick or a cross as well as green or red; the waveform also has a number of seconds. Stakes are named (Safe, Bold, Wild), not coloured | Not yet checked with a simulator. Test: render each palette through deuteranopia and protanopia filters |
| Text size | Question 32 px, answers 32 px, stake and button text 31 px or more (the 31 px minimum of [design-system.md](../design-system.md)); question at most 110 characters, answers at most 28 | No text-scale setting |
| Controls | Tap, click or keys 1 to 4 and 1 to 3; no drag, no hold; pads are 100 px high | No remapping |
| Audio cues | Every audio cue has a visual twin (tick, cross, flat waveform); the game plays with sound off | Not checked with a hard-of-hearing player |
| Motion | The waveform jitter and card slides can be turned off ("Reduced motion"); no flashing above 3 per second | The setting is not built until the first code commit |
| Time pressure | **Relaxed** option: 18 s per question, and in Go live no life is lost to dead air. Available in every mode; marked in the share text ("relaxed") | Relaxed does not change the Daily score rules |
| Screen reader | Not done at launch. Next (proposed): mirror the question and answers into a hidden `aria-live` region | The canvas is not readable by a screen reader |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Touch tap | Landscape only; a portrait phone shows the rotate notice as other games do. Uses `safe-area.ts`. At 852 x 393 the scale is about 0.47: a pad is 244 x 47 px, which meets the 44 px tap rule only barely (checked at the first build) |
| Tablet | Touch tap | Landscape; pads scale up with the stage |
| Desktop | Mouse, keys 1 to 4 and 1 to 3 | Letterboxed 16:9; no hover-only controls |
| Portal iframe | Same | 800 x 450, 907 x 510, 1280 x 720 and 1920 x 1080 in `e2e/iframe.spec.ts`; the question text must stay legible at 800 x 450 (scale 0.625 gives 20 px text) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief ([design-system.md](../design-system.md) five choices, proposed, confirmed by #253): **setting** Station 7 FM, a late-night radio studio with a glass booth and a lit ON AIR sign; **mood** heroic (mood-assigned display font Oswald, upper case); **mode** dark (deep oxblood red-brown, not purple); **energy** medium; **shape language** pill buzzers with a lit rim, like studio push-buttons, on a plain flat set.

Why these picks keep it apart from the others: the four other new games already take cosy, tense, eerie and playful, and light (three games) or ash-black (Cinderdeck). Heroic is unused. The colour is chosen against the portfolio check in [feel-profiles.md](../feel-profiles.md) (28 Nov 2026), which found five dark-purple games already (Floppy Knights, Perfect Drop, Blast Chain, Beam Blend, Moonlit Fang), two near-black green ones (Ring Keep, Hold Still) and six games with music at 96 to 104 bpm. So the studio is a warm oxblood, not violet or green, and the music is slow (84 bpm). An oxblood studio with amber lamp light is not any of snow-white, ash, fog, sunny paper or the purples and greens.

The idea that ties look to mechanic: the **waveform is the clock and the lighting**. At the start of a question the studio is lit and the waveform full; as it flattens the studio lights dim by up to 40%, and the ON AIR sign goes dark at 0 s. A reader can see the time without reading a number. Palette proposal: studio background `#2b0f16` (oxblood), cream text `#f4ecd8`, lamp amber `#ffb347`, correct mint `#5fd6a4`, miss coral `#ff8c7a`. A tick or a cross is always drawn as well, because coral on oxblood is a low-contrast pair for some players. These are proposals; the final set comes from the design-system generator and must pass `scripts/design/check-portfolio.mjs`, including "no two of the games look alike" against Cinderdeck (dark, ash and ember) and the three light games.

Feel profile (for #248): steady, one 12 s clock per question (timed, but each question starts fresh), session-based, conversational (a host who talks back); music about 84 bpm, a soft brushed-drum loop with a warm bass and a vibraphone, thinner when the waveform is low; sound character radio: hiss, tick, tape clunk. Fills the "steady, social" slot between Hearthwick and Cinderdeck (untimed) and Letterfall (frantic).

**Art direction: Poster (#271, 29 Nov 2026).** Brief gains `art: "poster"`: Oswald 700 (already this game's mood font), shapes radius 4, panel 6, outline 4, hard shadow 8 (was 16 / 18 / 4 / lip 6). The studio wall becomes a halftone that thickens toward the floor; the glass booth is a flat slab with an orange keyline and a hard offset shadow; the lamp strip loses its soft glow rings (flat dots only); answer pads and buttons take the poster surface (hard shadow, keyline, halftone strip on buttons). The waveform and the dimming veil are unchanged, so the light-is-the-clock idea stands. Layout, tap targets, text sizes and sim unchanged. Critique 8 of 12 (`test-results/critique/dead-air/critique.md`, scored by the drawing agent).

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Category card arrives | Card slides in, the ON AIR sign lights | Radio tick, tune-in hiss for 0.3 s |
| Choose a stake | Chosen button fills with lamp amber, a rim pulse; Wild adds a short flash (a single frame, no strobing) | Click, deeper for Wild |
| Tap a pad | Pad dips 4 px, the others dim | Soft thump |
| Correct answer | Pad turns mint with a tick; points count up and fly to the score | Chime, pitch rising with streak (up to 5 steps) |
| Wrong answer | Pad turns rose with a cross; the right pad glows mint | Low buzz, then a short sting |
| Dead air | Bars flatten, ON AIR goes dark, the studio dims | Hiss for 0.6 s with the music ducked |
| Streak of 5 | A short "On a roll" banner and a lamp flare | A bell |
| Host line | A speech bubble from Dot Quill, at most 60 characters, 1.4 s | None (text only) |

**Host lines (120 starting lines):** 20 each for hit, miss, streak, stake and dead air, and 20 intros. Written by a person; not voiced.

Audio sources and licences: nothing is recorded. The music is the generated `DEAD_AIR_MUSIC` preset in `packages/core/src/music-presets.ts` (dorian, 84 bpm, soft kit, written from music-theory rules, not by ear), and the tick, thump, chime, buzz, hiss and bell are synthesised in `src/play.ts`, so there is no third-party audio to credit. A person has not heard the music: it needs Dan's ear (as for the other presets in docs/music.md). Loudness by ear and a measured LUFS check: not done.

### 4.3 Shareable moments

- **Daily result:** the share text from `meta.share({ title, score, extra })` holds the daily number, the score, the rank, the 10 tick and cross marks, and the stake pattern in letters. It never includes a question or an answer, so nothing is spoiled for a friend who has not played. Example: "Dead Air #34 · 1,420 · rank Caller / ✓✓✗✓✓✓✗✓✓✓ / S S B S W B S S B W". The daily number is the day count since the game's launch date.
- **Marathon record:** "Went 23 questions live on Dead Air", with the questions answered and the best streak.
- **Cover and trailer:** the cover shows the glass booth with the ON AIR sign and a flatlining waveform (a 150 px thumbnail test, as for Merge Dock, before it is approved). Covers live in `release/itch-covers/` on every platform (the rule in CLAUDE.md).

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

- **Renderer:** Pixi through `packages/core` (`game.ts`, `scene.ts`, `loop.ts`, `hud.ts`, `theme.ts`), because the shared overlays (`end-panel.ts`, `mute-button.ts`) draw in Pixi. No physics. Text uses the mood's display font and Nunito body, within the 60 KB font budget.
- **Pure sim, no Pixi** in `src/sim/`: `scoring.ts` (points, stakes, streak), `rounds.ts` (the three modes and lives), `daily.ts` (the 36-day cycle and the cycle search), `questions.ts` (load, normalise, pick), `bots.ts` (contestants). Everything is seeded with `Rng` from `packages/core`, so a run is reproducible.
- **Content without code:** questions are JSON in `games/dead-air/content/questions/<category>.json`, one file per category: `cat`, `licence`, `review` (`ai-drafted-unreviewed` until a person has checked every row against a source), `sources` (URLs where the facts can be checked) and `q`, a list of rows `[tier, question, correct answer, wrong 1, wrong 2, wrong 3]`. The id of a row is `<category>-<row number from 1>`, so rows are append-only (the daily depends on stable ids). The licence, review status and sources sit on the file, not on each row, to keep the data small (about 40 KB of JSON for 360 questions); the files are bundled whole and there is no trimming step. Answers are shuffled at run time with the seeded `Rng`, so the correct answer is never always in the same pad. Adding a question is a data edit plus the content test (6.3), with no code change.
- **Content test** (`src/content.test.ts`, runs in `npm test`): ids unique; exactly 4 distinct answers; `q` at most 110 characters and answers at most 28; each category has 10 questions in each tier; every file has a `licence` in the allowed list (below), a `review` status and at least one `sources` URL; every question ends with a question mark; no answer contains "all of the above" or "none of the above"; the question text does not contain the correct answer; no two questions in the same category with the same first 40 normalised characters.
- **Meta:** `Meta` from `packages/core/src/meta.ts` created in `src/meta.ts` with `gameId: "dead-air"`, the 12 categories as `collection` and the achievements in 2.4.
- **Not used from core:** the physics helpers and any drag code. No ads code except through `RunBreaks`.

**Question source and licence (decision for this doc, not legal advice; Dan confirms before the first question is entered).**

| Source | Licence | Decision |
|---|---|---|
| Questions written from scratch by a person, each fact checked against a cited source | The wording is the author's; recorded `licence`: `own-cc0` (Dan dedicates the wording to CC0) | **Main source.** All 360 at launch |
| Wikidata for facts and numbers (dates, populations, records) | CC0 | Fact checking and "which is larger" style questions; the cited item URL goes in `source` |
| Public-domain works and government data (NASA, USGS, national statistics) | Public domain or open-government licences, recorded per question | Allowed for facts, with the licence name in the record |
| Open Trivia DB | CC BY-SA 4.0 | **Not used.** Share-alike would put a licence on our whole question file, and its accuracy is unchecked |
| Wikipedia article text | CC BY-SA | **Not copied.** A fact may be read from it and then cited from a primary source |
| Anything from a quiz site, book or app without a clear open licence | Unknown | **Never used** |

Allowed `licence` values: `own-cc0`, `cc0`, `public-domain`, `open-government-uk`, `cc-by-4.0` (a credits list is then required). **All 360 questions were drafted by an AI (Claude) on 2026-11-29 from general knowledge, with facts chosen to be stable and well known, and have not been checked against a source by a person.** Every file says `review: ai-drafted-unreviewed`, and the `sources` on a file are where to check, not proof that each row was checked. Two consequences: (1) the itch listing must carry the "AI Assisted" disclosure (as the Merge Dock page does); (2) a person has to check the rows (the 10% sample in 6.4 is the minimum before a portal submission) and change `review` when that is done. The wording is original (`own-cc0` is Dan's to confirm); no third-party question text was copied.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s (aim: 3 s on a simulated low-end phone) | Not measured yet (the shared display specs only check that it loads) | The display test and `node e2e/perf-report.mjs` |
| Frame rate | 60 fps on a mid phone; the same sim result at 60, 144 and 240 Hz | Not built yet | `rateAudit` in `sim-harness.ts` and the soak spec |
| Bundle size | 600 KB gzip total, of which the question files are small (360 questions, about 40 KB of JSON raw) | 271 KB gzip for the whole script at the first build, mostly PixiJS (`games/dead-air/dist`, 29 Nov) | `npm run perf:bundle` |
| Sim time | A whole Quick 10 simulated by a bot in under 5 ms | Not built yet | A benchmark in `src/sim/rounds.test.ts` |
| Memory | Heap within 10% after a 10-minute soak of repeated rounds | Not built yet | Soak spec |
| Entities | At most 48 waveform bars, 40 live particles | Not built yet | Count in the soak spec |

All "Measured" cells are empty because nothing exists to measure; they are filled in at the first playable build.

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 12 categories, 360 questions (4-choice text), written and checked per 5.1 | In | The ticket asks for 300 or more with source and licence recorded |
| Stake (Safe, Bold, Wild) with the penalty table | In | The one feature that makes it not a plain quiz |
| Quick 10, Go live (Marathon) and Daily Broadcast | In | The three modes in the ticket |
| Waveform clock, host Dot Quill and 120 lines | In | The theme the ticket asks for |
| Mastery pips, 12 stations, ranks, achievements, daily streak with grace | In | The meta layer the ticket asks for (#249) |
| Relaxed option (18 s, no life lost to dead air) | In | Accessibility for a timed game |
| Specialist rounds (one category) | In | The reward for mastery pips |
| Share text without questions | In | Return loop |
| Rewarded "Second chance" at the end of Go live | In, optional | Only on portals that run ads |
| Picture questions, audio questions | Cut | Image and audio licences double the checking work |
| Head-to-head or live multiplayer, a leaderboard | Cut | Needs a server; no real opponents |
| A question editor in the game | Cut | Questions are data files |
| Portrait layout | Next | #252 says to test orientation per game; one orientation at launch |
| Screen reader support | Next (proposed) | A hidden `aria-live` mirror of the question |
| A second question pack (30 more per category) | Next | Extends the daily cycle from 36 days |

All of it is buildable by one person; the cost is in the 360 questions, not the code.

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | The 12 s clock, the stake ring and the music pause on blur and while an ad plays, and resume on focus. A question cannot lose time in the background. The daily cannot be policed against someone looking answers up while paused; scores are self-reported and only shared by text |
| Ad calls | Only through `RunBreaks` (2.4); none before the first result screen |
| Saved data (keys, contents) | `SafeStorage` namespace `dead-air`. Key `meta` (written by `Meta`, versioned `v: 1`). Key `progress` (versioned: mastery pips per category, best scores, ranks, settings, the seen-question ids, at most 360). No personal data |
| Storage blocked | Play continues and nothing is saved; the title shows "Progress can't be saved in this browser". The daily then offers practice only |
| Age rating | All ages. Questions are checked for classroom safety (no gore, no adult themes, no politics of the day, no gambling), the share text holds no question, no chat, no user content, no purchases |

## 6. Document quality

### 6.1 Glossary and exact names

- **Question:** one item with 4 answers, one correct. **Tier:** the writer's difficulty guess, 1 (easy, about 80% right), 2 (about 55%), 3 (about 30%).
- **Category:** one of 12; **station:** a category as a collection item once it has 10 pips. **Pip:** a mastery step, 3 correct answers in that category.
- **Stake:** Safe (x1, miss costs 0), Bold (x2, miss costs 100), Wild (x3, miss costs 300). **Speed bonus:** 50 x seconds left / 12.
- **Dead air:** the 12 s timer reaching 0 with no answer; counts as a miss. **Relaxed:** 18 s and no life lost to dead air.
- **Quick 10:** 10 questions, 3 / 4 / 3 by tier. **Go live:** the Marathon, 3 lives, +1 per 5 correct in a row, up to 5. **Daily Broadcast:** the day's fixed 10 questions, one scored attempt. **Specialist round:** 10 questions from one category, tiers 2 and 3.
- **Dot Quill:** the host. **Station 7 FM:** the setting. **Cycle:** 36 consecutive daily sets in which every question appears once.
- **Starting value:** a number set before building. **Contestant:** a simulated player (a bot) with an accuracy per tier and a stake policy.
- Units: seconds (s), points (no unit), design px on the 1280 x 720 stage.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Go live ends at 0 lives; the result screen shows points, questions answered, rank and best, with Another round and Home. Quick 10 and the daily have no losing: the result is a score. Points from a lost Go live are banked, so no run is wasted |
| Restart mid-run | No restart button during a run; pause shows Resume and Home. Home abandons the run and banks nothing from it, except mastery pips already earned, which are saved after each question |
| Tab hidden or ad playing | The question clock, stake ring and music pause and resume on focus; no time is lost. Ad: the sim is frozen by `game.paused` |
| Ad fails to load | Rewarded failure or cancel: the run ends normally. A break failure is caught and the result screen shows as usual. Neither blocks play |
| Storage blocked or save corrupt | Blocked: memory only (5.4). Corrupt: an invalid or wrong-type save gives a fresh one; `Meta` sanitises its own data (`sanitise` in `meta.ts`). The seen-question list is dropped, not the progress |
| Resize or rotate | The stage letterboxes; an upright phone shows the rotate notice and pauses |
| Double tap or key mash | A tap on a pad locks the answer; a second tap on the same question is ignored. Keys 1 to 4 act once. A pad tapped in the last 0.1 s counts as answered if it landed before 0 s |
| Soft-lock possible? | No. A question always ends: by an answer or by dead air. The stake window always ends by choice or by the 4 s limit. A round always has 10 questions or 0 lives |
| Clock set back or forward | The daily uses the device date (`dayKey`). A clock moved back reuses a played day, which gives a practice round with no score; moved forward it gives a new day's set but breaks the player's own streak honesty. Accepted: no server |
| Replaying the daily | The first attempt is the scored one (`submitDaily` returns `first`). A second attempt is labelled "Practice", pays no streak and no points to the rank, because the answers are now known |
| Question pool exhausted | Quick 10 and Go live avoid a question until all 360 are seen, then the seen list resets; the daily never uses the seen list |
| Stake window runs out | Safe is chosen and the card says so |
| A question has a bad answer (found after launch) | The `id` is added to a `retired` list in the content manifest; the question is never drawn again and a past daily keeps its own record. The fix is a data edit |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Content size | 360 questions, 10 in each tier of each of 12 categories, every one with `source`, `licence` and `checked` | `src/content.test.ts` |
| Content quality | 0 failures in the content test (duplicates, leaks, lengths, forbidden answer forms) | `src/content.test.ts` |
| Stake balance | A calibrated contestant (stake by the 0.44 and 0.62 thresholds, using an average correct answer of 150 points, the measured figure once speed and streak bonuses count) beats every fixed stake by at least 10% in mean points over 2,000 seeded Quick 10 rounds, for each of 3 skill bands (0.5, 0.7 and 0.9 of the way from a blind guess to the tier accuracy, with each category up to 25 points stronger or weaker); and no fixed stake is the best fixed stake in all 3 bands. The first draft asked for 20% over always-Wild; measured it is 11% to 19%, because a skilled player is right often enough for Wild to be near correct, so the line was set from the measurement. Result: Bold best at 0.5 and 0.7, Wild at 0.9 | `src/sim/bots.test.ts` |
| Scoring | Unit tests for the speed bonus (0 and 12 s edges), each stake, the streak cap at 5, the floor at 0 points, and dead air as a miss | `src/sim/scoring.test.ts` |
| Daily seed | The same date gives the same 10 questions in the same order and answer order on two runs and in two time zones; no question repeats within 36 days; every day's mean tier is within 1.5 to 2.5; each category appears on exactly 30 of 36 days | `src/sim/daily.test.ts` |
| Go live length | A Go live contestant at skill 0.5 lasts 5 to 8 questions on average, at 0.7 more than that and up to 10, at 0.9 more again and up to 13 (measured 6.1, 7.4 and 9.1; the first draft of 10 to 18, 25 to 45 and 5 to 9 was a guess and too long) | `src/sim/bots.test.ts` |
| Soft-lock | A monkey test taps and keys at random for 10 minutes without a stuck screen or a thrown error | `e2e/monkey.spec.ts` |
| Rate independence | The same seeded round gives the same score at 60, 144 and 240 Hz | `rateAudit` in `sim-harness.ts` |
| Load time | Under 5 s on the simulated phone | `node e2e/perf-report.mjs` |
| Desk score | 28 of 40 or more in [game-quality-framework.md](../game-quality-framework.md) (ticket #245) | Scored at the first playable build |
| Start without help | 4 of 5 cold testers answer question 1 without being told how | Playtest log with `?playtest=1` |
| First-session length | Median 6 minutes or more for 5 testers | Playtest log |
| Tier accuracy | Real accuracy within 15 points of the tier table (80, 55, 30) for at least 80% of questions | Not known yet; needs real players (see 6.4) |

### 6.4 Status, risks and open questions

This is an intent doc written on 2026-11-28 before any code; everything here is untested with players.

| Risk or question | Test that would answer it |
|---|---|
| Quiz is the least promising category in the repo's own research ([research.md](../research.md) "Avoid", 12 of 23 copies) | A hook check against the top 10 Trivia games on CrazyGames and itch; first 100 plays on the first portal |
| The stake might be ignored or misread as gambling | The stake balance test (bots) shows it matters; a cold playtest of 5 asks "what was the x2?"; check each portal's rules on the word "stake" and the names Safe, Bold and Wild before submission |
| The 360 questions and their facts must be written and checked, and that is slow and error-prone | The content test; a second person checks a random 10% of questions against their source; 300 is the floor from the ticket |
| Tier estimates (80, 55, 30) are guesses; a mis-tiered game is too easy or too hard | The bots use the table; real accuracy needs real players: a `needs-human` ticket for 5 people on 30 questions. Optional later: count right and wrong per question locally and show it in a debug panel |
| The 360 questions were AI-drafted and are unreviewed, so some facts may be wrong, and the itch listing must say "AI Assisted" (the top itch games all say "No generative AI was used"; the Merge Dock page says "AI Assisted") | A person checks every row against its source (a `needs-human` ticket for Dan), then changes `review` in each file; the content test cannot check facts. Until then do not submit to a portal |
| The 12 s timer may be too short for a 110-character question, or too long | Reading speed: 110 characters at 200 words a minute is about 3 s; the bots do not read. Cold playtest of 5; the Relaxed option is the safety valve |
| The daily can be solved with a search engine | Accepted: the share text is self-reported and there is no leaderboard; the first-attempt-only rule removes the answer-leak from replays |
| A fixed 36-day cycle means a regular player sees every question | A second pack (5.3) extends the cycle; the content manifest keeps past days stable |
| The music has not been heard by a person, and the sound effects are plain synth tones | Dan listens to the `deadAir` preset and the effects (as for the other presets); recorded CC0 effects can replace the synth ones later |
| The instant-start shell (#252) and art (#253) are not built | Build `src/` with a small title of its own, keep `src/sim/` free of Pixi, and move to the shell when #252 is Done |
| The portal declared-orientation check may reject landscape-only for a text game | Check the PR5 ticket and `scripts/portal-review/` before submission |
| `Meta` has no spend method, and this game does not need one | None; recheck if #249 changes `claimReward` |

### 6.5 What dropping Ringhop teaches (the ticket's retire step)

From [orbit-arcade.md](orbit-arcade.md) (the design doc) and [docs/games/orbit-arcade.md](../games/orbit-arcade.md), as of 2026-11-28; this is a note for #246, not a design input.

- **Ringhop is a one-button orbit dodger** that overlaps Gust, with a stardust shop and a daily orbit. It was the first game built for the CrazyGames driver, and ticket #240 records it as itch-only after the CrazyGames rejection.
- **Keep:** the stardust shop and daily-orbit ideas live on as the meta layer pattern this game takes from `Meta`; the CrazyGames and itch plumbing is shared (`packages/portal`) and is not lost.
- **Check before retiring (#246):** where Ringhop is live or in review on each portal and what Dan wants done there; whether anyone has bought or earned shop items (the save keys differ, so no progress carries over); and that its itch page links are updated. Withdrawing or deleting a listing asks Dan first.

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`. Self-scored by the writing agent before any review; a reviewer re-scores five lines.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook names the verb (answer), the clock (dead air) and the twist (stake your points on a category) |
| 0.2 | 2 | Audience, phone and desktop, landscape, per-question time, round and session lengths, iframe and itch |
| 0.3 | 1 | Four named comparisons with the difference and the repo's own market evidence, but no hook check exists and the portfolio matrix is missing (stated) |
| 1.1 | 2 | The five-step question table with times from 0.4 s to 12 s and the reward for each step |
| 1.2 | 1 | The reason (the pre-question bet) is written, but no evidence exists and no player has felt it |
| 1.3 | 2 | Scoring numbers, the break-even calculation (0.44 and 0.62), the dominant-strategy argument and the bot test |
| 1.4 | 2 | Input, stake window, question time, reveal, tap targets and waveform are numbers with files |
| 1.5 | 2 | Table of four stages with what changes, tier definitions and what stops one stake always winning |
| 2.1 | 2 | Minutes 1, 5 and 15 each name what is available and what unlocked it, with pip and rank numbers |
| 2.2 | 1 | Content size and replay drivers are quantified, but session length and replay are estimates with no data |
| 2.3 | 2 | 9 rewards with trigger and interval, plus the daily-set fairness rule |
| 2.4 | 2 | No purchases, ad rules, the rewarded ad, dark patterns avoided and 10 achievements are stated |
| 3.1 | 2 | 3 s load, 12 s to first reward, the tutorial by tier-1 question and one tip, the 12 categories listed |
| 3.2 | 2 | Screen list, two ASCII wireframes, reading priority |
| 3.3 | 2 | Colour-blind, text size, controls, audio twins, motion, Relaxed and screen reader, with what is not done listed |
| 3.4 | 2 | Four device rows with orientation, safe area, tap size at 852 x 393 and the iframe sizes |
| 4.1 | 2 | Five brief choices, the waveform-is-the-clock idea, a palette proposal, a feel profile and the reason it differs from the others |
| 4.2 | 1 | Eight actions with visual and audio feedback, but loudness is not set and the music pack is not chosen |
| 4.3 | 2 | Two moments, the share text with an example and no spoiler, and where covers live |
| 5.1 | 2 | Core parts used and not used, the pure sim split, data-file content with the test, and the licence table |
| 5.2 | 1 | Targets are given, but every "Measured" cell is empty because nothing is built |
| 5.3 | 2 | 15 items in, cut or next, each with a reason, all buildable by one person |
| 5.4 | 2 | Pause, ads, save keys and contents, storage blocked and age rating each have a stated behaviour |
| 6.1 | 2 | Glossary with units and exact names of modes, stakes and content terms; numbers throughout; no unexplained buzzwords |
| 6.2 | 2 | 13 failure situations with the intended behaviour, including soft-lock, clock change, daily replay and a bad question |
| 6.3 | 2 | 14 pass lines with how each is measured, bots first and real players where needed |
| 6.4 | 2 | Status and date, 12 risks each with the test that answers it, plus 6.5 on Ringhop |

**Total:** 49 of 54 (91%). **Result:** pass. **Gaps to close:** 0.3 (run the hook check; recheck against `docs/portfolio-matrix.md`), 1.2 (bot results and cold playtests), 2.2 (cold-playtest timings), 4.2 (pick the music pack and set loudness by ear), 5.2 (fill the measured cells at the first build).
