# The Brass Oracle design doc

- **Folder:** `games/brass-oracle` (does not exist yet; no game code is written until #249 is Done and this doc passes the checker)
- **Doc type:** intent (written before building, 2026-11-28)
- **Last checked against the code:** not applicable yet (no code). Repo state when written: commit e821ee5, with the shared meta system (#249) in the working tree and not yet committed.
- **Owner:** Dan Peck
- **Related:** ticket #245 (parent #240). Replaces Ringhop; retiring it is #246 and waits for a playable build. Status log `docs/games/brass-oracle.md` will be created with the first code commit. Sister docs: [hearthwick.md](hearthwick.md) (#241), [cinderdeck.md](cinderdeck.md) (#242), [last-ferry.md](last-ferry.md) (#243), [letterfall.md](letterfall.md) (#244).

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"The Brass Oracle" is a working title and has not been checked on itch.io search. No real player has played this game and no code exists. Every number below is a **starting value** set before building, to be settled by the sims and playtests in 6.3, unless it names a source file. The question text, the host's lines and the facts are a person's call: the structure here is fixed by this doc, but the content goes on the board as `needs-human` for Dan to spot-check before release (see 6.4).

Three inputs are not final, and this doc says where each is assumed:

1. **Shared meta system (#249).** Method names (`recordPlay`, `recordResult`, `daily`, `submitDaily`, `claimReward`, `unlock`, `bump`, `setMax`, `share`, `streak`) are read from `packages/core/src/meta.ts` as it stands uncommitted on 2026-11-28. If #249 renames anything, section 2 is updated before code starts.
2. **`docs/portfolio-matrix.md` does not exist yet** (#255). Portfolio fit in 0.3 uses the genre list in ticket #240 and is rechecked when the matrix lands.
3. **Feel profile, shell variants and art direction (#248, #252, #253) are queued.** This game wants the DOM or text-first shell (variant 4 in #252), the same one [last-ferry.md](last-ferry.md) wants. Whichever of the two is built first writes the shared pieces (stage, choice buttons, timer, text); the other reuses them. Until #252 is Done they live under that game's `src/ui/`.

## 0. Concept

- **Hook (one sentence, verb-led):** Answer 10 questions with a 15-second clock for a brass fairground fortune-teller who reveals one surprising true fact after every answer, then keep your three strikes alive in Streak mode or race the same 10 questions as everyone else in the daily quiz.
- **Audience and session:** Casual quiz players who like "I didn't know that" facts, on phone (landscape or portrait) and desktop, in a portal iframe or on itch.io. A Quick round of 10 questions is about 2 to 3 minutes; Streak mode runs 3 to 8 minutes; the daily is 10 questions and about 2.5 minutes. A session is 2 to 4 rounds (5 to 10 minutes).
- **Question source, decided here.** The ticket asks to choose between our own questions and a CC-licensed set. This doc chooses **our own questions**, each with a recorded source and a check date:
  - A CC-licensed set (for example the Open Trivia Database, which is generally described as CC BY-SA) would give 300 questions at once, but share-alike terms may attach to the question data, quality varies and many questions are generic. The licence is verified from the source, not from this doc, if the choice is ever reopened.
  - Our own questions can be written around one idea (surprising true facts), carry a reveal line the player learns from, and have no licence to carry. Facts are not copyrightable; the wording is ours, and each question records the reference page its fact came from.
- **Nearest live games and the difference:** From general knowledge, not from a portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set).
  - *General-knowledge quiz apps and portal quizzes* (Trivia Crack style and the many "quiz" games on portals): endless generic questions, a wheel, ads between every round. The Brass Oracle has one host with a personality, a single theme (facts that surprise people), a reveal after every answer, and no repeats until the whole pool is seen.
  - *Millionaire-style ladders:* a long climb with lifelines. Our Streak mode keeps the lifelines but replaces the ladder with three strikes and rising difficulty.
  - *Our own Ringhop* (an orbit arcade, being replaced): no shared verb. The replacement is a different genre.
  - What this does differently: the host and theme, a surprising fact after each answer that becomes a collectible curio, a finite sourced pool with a no-repeat rule, and a daily quiz that never repeats a question for 36 days. Whether that is enough in a crowded genre: no evidence yet. Test: a hook check against the top 10 trivia games on itch and CrazyGames before any question is written (see 6.4).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

One question is the loop.

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Read | Reads the question (at most 110 characters) and four answers (at most 40 characters each) | The host leans in; the clock bar starts at 15 s; the answers appear over 0.3 s | 3 to 8 s | None |
| 2. Answer | Taps one answer (it takes effect when the finger lifts on the same button), or uses a lifeline (50/50 or Skip) | The chosen button locks; the host's eyes follow it; a drumroll tick for 0.4 s | 1 to 9 s | None yet |
| 3. Reveal | Watches | The right answer lights green with a check mark, a wrong pick shows a cross; the host reacts (one of 5 poses and a quip of 12 words or fewer) | 1.2 s | Points; streak count; the host's reaction |
| 4. Fact | Reads one line (at most 120 characters) | "Did you know" line under the answer; tap to continue, or it moves on after 3.5 s (a setting turns auto-advance off) | 2 to 4 s | The fact, which may unlock a curio |

A question is 8 to 20 s, so a 10-question round is 2 to 3 minutes. The first question appears 3 s or less after the player taps Play.

### 1.2 Why one loop is fun on its own

Intent: a question has an immediate answer-or-not result and a small piece of knowledge afterwards, so each loop gives something even when the player is wrong (the fact). It needs no unlocks. Evidence so far: none, since no code exists. A bot cannot know a fact, so bots here check scoring, pacing and the streak rules, not fun. Plan: write `src/sim/quiz.ts` as pure logic (no DOM) and settle structure by sim before any art is made (pass lines in 6.3):

- A **perfect bot** (always right) and a **tier bot** (right with probability 0.9 on easy, 0.65 on medium, 0.4 on hard questions, a stand-in for a casual player) play 1,000 seeded runs of each mode. The tier bot should average 6 to 8 correct out of 10 in Quick and survive 12 to 25 questions in Streak mode; if it does not, the tier mix or the strike rule changes.
- A **random bot** (picks an answer at random) should average 2.5 correct out of 10, which confirms the answer order is not biased.

Whether the questions are good is settled by 5 cold playtests, asking "did you learn something you wanted to tell someone" (6.3).

### 1.3 Choices and risk versus reward

- **Speed against safety.** A correct answer scores 100 plus up to 50 for speed (50 x seconds left / 15, rounded), so answering at 5 s scores about 133 and at 14 s about 103. Answering fast on a question you are unsure of risks a strike; waiting until 2 s left costs 40 points.
- **Which lifeline, and when.** 50/50 removes two wrong answers. Skip replaces the question with another of the same tier and scores nothing. Each can be used once per run; lifelines are not allowed in the daily so scores compare.
- **Streak mode: risk the next question or cash out.** After every 5 correct in a row the player may "bank" the run (stop and keep the score) or play on. A banked run records its score and streak; a run that ends on a third strike records the same score. So banking only protects the player's wish to stop on a high, not their score. It is a pacing choice, not a risk, and is kept to let a player end on a win.
- **Best known strategy (a prediction, untested):** answer quickly on easy questions to bank speed points, spend 50/50 on the first hard question you are not sure of, and keep Skip for a question you do not recognise in a hard streak. It is not the only strategy because a player with broad knowledge can ignore lifelines, and a slower, certain player scores less per question but survives longer in Streak mode. Test: the tier bot with a delay of 4 s against 10 s per answer: the faster bot should score more in Quick (bonus) and the slower should survive no longer in Streak (the strike rule is not tied to time except on timeout).

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Answer buttons | 4 buttons in a 2 x 2 block (landscape) or a column (portrait), each at least 88 design units tall and 520 wide | `src/ui/answers.ts` (to be written) |
| Activation | An answer registers on pointer up inside the same button; dragging off cancels, so a mis-tap can be undone before lifting | `src/ui/answers.ts` |
| Keyboard | 1 to 4 or A to D answer; F uses 50/50; S uses Skip; Space or Enter continues; Escape pauses | `src/ui/answers.ts` |
| Input to response | The pressed button highlights on the same frame as the touch | to be measured with the `?playtest=1` frame log |
| Clock | 15 s a question, bar plus a number; at 5 s it turns amber and ticks. The clock pauses when the tab is hidden and during an ad | `src/sim/quiz.ts` (to be written), `src/ui/timer.ts` |
| Timeout | At 0 the question counts as wrong (a strike in Streak mode) and the right answer is revealed | `src/sim/quiz.ts` |
| Reveal timing | 1.2 s for the answer, then the fact for 3.5 s; a tap skips to the next question; a setting turns auto-advance off | `src/ui/reveal.ts` |
| Scoring | 100 + round(50 x seconds left / 15) for a correct answer; in Quick, x(1 + 0.1 x consecutive correct, cap 1.5) | `src/sim/quiz.ts` |
| Host animation | 5 poses (idle, think, delight, wince, spin), each a 0.3 s CSS transition of transform and opacity | `src/ui/host.ts` |
| Hit-stop, shake, coyote time | Shake 4 units for 0.2 s on a strike (off with reduced motion); the others do not apply | `src/ui/host.ts` |
| Turn logic | The quiz is pure logic: a state and an answer return the next state and events. Animation and timers never change an outcome | `src/sim/quiz.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| Quick, questions 1 to 3 | Easy (tier 1) | `src/data/modes.ts` (to be written) |
| Quick, questions 4 to 7 | Medium (tier 2) | `src/data/modes.ts` |
| Quick, questions 8 to 10 | Hard (tier 3) | `src/data/modes.ts` |
| Streak, questions 1 to 5 | Easy | `src/data/modes.ts` |
| Streak, questions 6 to 15 | Medium | `src/data/modes.ts` |
| Streak, question 16 and on | Hard, with 1 in 4 a "Myth or fact" (2 answers, 8 s) | `src/data/modes.ts` |
| Daily | 10 questions: 3 easy, 4 medium, 3 hard, from at least 4 of the 6 drawers | `src/data/daily.ts` |
| Streak strikes | 3 strikes; 5 correct in a row wins one back (never above 3) | `src/sim/quiz.ts` |

Each question has a drawer (one of 6 categories), a tier (1 to 3, set by the author) and, for Myth or fact, two answers. The pool at launch is 360 questions: 6 drawers of 60, each 18 easy, 24 medium and 18 hard (108, 144, 108 in all), which is the size the daily needs to avoid repeats for 36 days. What stops one strategy always working: Streak mode never repeats a question until the whole pool has been seen (the 150 most recently answered are kept out; see 6.2), and tiers rise with progress, so a player who knows only one drawer meets the others.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Quick round, question 1 within 3 s: an easy question and the host; 2 lifelines banked | The first tap on Play |
| Minute 5 | The second Quick round; the first curio; Streak mode and Daily appear on the title screen | Finishing round 1 unlocks Streak and Daily; 5 correct answers in a drawer unlock its first curio |
| Minute 15 | 2 to 4 curios, Streak mode in use, the first Myth or fact question if a Streak run reaches question 16 | Correct answers per drawer; reaching question 16 |

No wait, no spend and no energy gates anything.

### 2.2 Playtime and replay

- **First session:** 2 to 4 rounds, 5 to 10 minutes. An estimate, not measured.
- **Time to see everything:** 60 curios need 300 correct answers in total (50 in each of 6 drawers, a curio every 5, see 2.4), so about 43 rounds at 7 correct per round, or 2 to 3 hours of play over days; the 360 questions can all be seen in about 36 Quick rounds. Estimates; the test is the `?playtest=1` log.
- **Replay drivers:** the daily quiz (the same 10 for everyone, a new set each day), the streak across days, Streak mode with a personal best, 60 curios across 6 drawers, and 10 achievements.
- **What changes on replay:** questions are drawn at random from those not recently seen, so a replay shows new questions for a long time. The daily is fixed per day. Answer order is shuffled for each run.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Right answer flash and a host reaction | Every question | Every 8 to 20 s |
| A fact line | Every question | Every 8 to 20 s |
| Speed bonus (up to 50 points) | A fast correct answer | Every correct answer |
| Consecutive-correct multiplier (to x1.5) | Quick mode, correct in a row | During a run |
| Curio (`curio-nature-01` and others) | 5 more correct answers in one drawer | About every 20 to 40 questions |
| Round result (score, correct, best streak) | End of a round | Every 2 to 3 minutes |
| Daily result and the daily streak | First `submitDaily()` of the local day | Daily |
| Lifeline banked (up to 3) | First `claimReward()` of the local day | Daily |
| Achievement | A counter reaches its target | See 2.4 |

Short hits (each answer and fact) are balanced by a round goal (a score) and a long goal (60 curios).

### 2.4 Monetisation

- **No purchases.** No shop and no real-money currency.
- **Lifelines** (50/50 and Skip) are the only consumable. A new player starts with 2 of each. The daily reward uses `claimReward()` only as the once-per-day gate: each successful claim adds one lifeline of the player's choice, up to 3 of each banked. The banked counts live in the game's own `progress` save (not in `Meta`), so `Meta`'s missing spend method does not matter here. Lifelines are not usable in the daily quiz, so no player gains a score advantage there.
- **Curios** (60, cosmetic collectibles: each is the fact from a question shown as a small illustrated card): 10 per drawer, unlocked by correct answers counted per drawer (`correct.nature`, `correct.places` and so on, bumped with `bump`; a curio at each of 5, 10, 15 ... 50 correct answers in that drawer) and recorded with `meta.unlock(id)`. Unlocking is by count, never by a particular question, so nothing rewards searching for a question.
- **Ads, if the portal runs them:** through `RunBreaks`, never by a direct portal call. None before round 3, none in the first 5 minutes, none during a question, and at most one break on the result screen per 3 rounds. No rewarded ads at launch: nothing in the design needs one. If an ad fails to load, nothing is shown and the player goes straight on.
- **Dark patterns avoided:** no timers on rewards, no expiry, no fake scarcity, no pay-to-skip, no penalty for a missed day beyond the streak, and a grace day covers one missed day when held (the shared meta rule).
- **Achievements (10, `src/meta.ts` to be written):** `rounds` 10 and 50; `perfectRounds` 1 and 5 (10 of 10 in Quick); `bestStreak` 10 and 25 (set with `setMax`); `dailies` 7 and 30; `fastAnswers` 25 (correct in under 2 s); `curios` 30 (read from `meta.collectionProgress()`).

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2 s or less on a mid phone (5 s budget; there is no engine and the question file is small). First answer: 10 s or less after load. First reward (reveal and the host reacting): 12 s or less.
- **What teaches the game (no wall of text):** question 1 is the tutorial: an easy question with 2 lifelines visible beside it. The clock bar is its own signal. One line is shown once ("Tap an answer. Faster is worth more.") and saved. The 50/50 and Skip buttons get one line each the first time they are available ("Removes two wrong answers"). The first Streak run shows the three strikes as three cogs.

### 3.2 Screens and hierarchy

Screen list: title (the host, Today's quiz with its status, Quick, Streak, Curios, settings, streak line, mute), question, reveal, round result, Streak bank prompt, Curios (6 drawers, 10 slots each), pause (Resume, Quit round, Home), settings (text size, reduced motion, auto-advance, mute). The title is the daily and session shell: today's quiz and the streak come first.

```
Question screen, landscape (1280 x 720)
+--------------------------------------------------------------+
| [II]  Quick 4/10       Score 312        Strikes: (o)(o)  [mute] |
|  +---------+   Which planet has a day longer than its year?   |
|  |  HOST   |   [=========-----] 9s                            |
|  | (brass  |                                                  |
|  |  oracle)|   [ A  Mercury ]      [ B  Venus  ]              |
|  +---------+   [ C  Mars    ]      [ D  Neptune ]             |
|   [50/50 x2] [Skip x1]                                         |
+--------------------------------------------------------------+
```

```
Round result screen
+--------------------------------------------------------------+
|  The Oracle is impressed: 8 of 10         Score 1,140        |
|  Best streak 6    Fastest answer 1.4 s    Curio unlocked: 1  |
|  Daily: not played     Streak 3 days                         |
|                                                              |
|  [Again] (primary)   [Daily]   [Share]   [Home]              |
+--------------------------------------------------------------+
```

What the player must read, in priority order: (1) the question, (2) the four answers, (3) the clock, (4) strikes (Streak mode), (5) score, (6) lifelines. The question is at least 40 design units; answers 36; nothing below 31, per [design-system.md](../design-system.md). The reveal shows the fact in the same place as the question so the eye does not move. In portrait the host sits above the question and the answers stack in a column.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | The right answer is shown with a check mark and a cross for a wrong one as well as green and red; answers are labelled A to D; strikes are cog icons with a cross, not colour | Not yet checked with a simulator. Test: render the palette through deuteranopia and protanopia filters |
| Text size | Three sizes in settings (100%, 125%, 150%); the DOM layout reflows | No dyslexia-friendly font option at launch |
| Controls | Tap, keyboard (1 to 4, A to D) and screen reader (answers are `button` elements, the question and fact are in an `aria-live` region); pointer-up activation lets a player correct a mis-tap | No switch-device testing |
| Audio cues | Every sound has a visual twin (the tick is the bar, the chime is the check mark). Fully playable muted | No captions needed (no speech) |
| Motion | A setting removes the host animation, shake and transitions. The clock is the game's pressure; an untimed practice mode is listed as a next item in 5.3 | The reduced-motion setting is not read from the system setting at launch; no untimed mode at launch |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Touch: tap an answer | Portrait and landscape both supported (declared orientation "any", which the portal submission check must accept; see the ticket "PR5: declared orientation must match the game"). Safe-area insets used for notches. At 393 x 852 each answer is full width and 56 CSS px tall |
| Desktop | Mouse and keyboard (1.4) | Text column capped at 720 CSS px |
| Portal iframe | As desktop | Sizes to test: 960 x 540, 800 x 450, 640 x 360. At 640 x 360 the host shrinks to a head-and-shoulders portrait and answers stay in a 2 x 2 block at 44 CSS px tall, which is the smallest this layout allows |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief ([design-system.md](../design-system.md) five choices, proposed, confirmed by #253): **setting** a night fairground, in a glass booth with a brass fortune-teller automaton, the Brass Oracle; **mood** mechanical (mood-assigned display font Chakra Petch); **mode** dark; **energy** medium; **shape language** riveted brass plates, round dials and gears.

The tie between look and mechanic: the clock is a dial on the booth and the strikes are three cogs. A strike makes a cog drop out and the Oracle's mechanism visibly slow; five correct in a row winds one back, so the host's machinery shows the run's health without a number.

The host's character: warm, theatrical and a little smug. She has 60 lines (12 for each of: correct, wrong, timeout, streak milestone, perfect round), each 12 words or fewer, no mockery of the player's knowledge. The lines are a `needs-human` read for tone.

Palette proposal: night plum `#1d1226`, brass `#d9a441`, verdigris teal `#3fa796`, ivory text `#f4ecd8`. These are proposals; the final set comes from the design-system generator and must pass `scripts/design/check-portfolio.mjs`, including "no two of the games look alike" against Cinderdeck (dark, ember and ash) and the other new games.

Feel profile (for #248): medium tempo, timed (15 s a question), session-based; music about 100 bpm, a music-box and a muted double bass; sound character brass clicks and gears. Fills the "medium, timed" middle of the range, between The Last Ferry (calm) and Letterfall (frantic).

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Question appears | Answers slide in over 0.3 s; the dial starts | Gear click |
| Press an answer | Button depresses 4 units; the host's eyes follow | Brass tap |
| Correct | Green and a check mark, the host pose "delight", 6 brass-spark particles | Bell, pitch up by one step per correct in a row (cap 5) |
| Wrong | Red and a cross, the right answer lit, the host pose "wince", a cog drops (Streak), shake 4 units | Low clunk |
| Timeout | The dial runs out, the host sighs | Descending two notes |
| Clock under 5 s | The bar turns amber, the dial shakes 1 unit | Quiet tick each second |
| Fact line | The text prints in a brass plate, 0.3 s | Paper slide |
| Curio unlocked | A card flips out of the booth's drawer | Music-box phrase |
| Perfect round | The Oracle spins, a lamp ring flashes | Fanfare |

Audio sources and licences: effects are generated in code through `packages/core/src/audio.ts` and used through the pixi-free `audio-entry.ts`, so no engine is loaded. Music uses the shared music system (`music.ts`, `music-presets.ts`); any recorded track picked by ear needs a line in the asset licence manifest and a person chooses it, so it goes on the board as `needs-human`. Loudness: effects at 65% of music-off level, music at 30% (starting values). Silent on purpose: during the fact line the music ducks to 15% so it can be read.

### 4.3 Shareable moments

- A curio card: the surprising fact on a brass plate (a still image, 1280 x 720).
- The Oracle's "delight" spin at a perfect round (about 3 s).
- The daily result text from `meta.share({ title: "The Brass Oracle", score, extra: ["8/10", "OOXOOOOXOO"] })`: plain text, no tracking link, a pattern of right and wrong with no questions or answers in it, so it spoils nothing.
- Cover and preview video go in `release/itch-covers/` and `release/itch-gif-covers/` per the project notes.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

- **Renderer:** none. A DOM page with CSS transitions (`opacity` and `transform` only). The host and curio art are inline SVG drawn from code, so there are no raster images. A Pixi canvas is not needed and would add weight for a text game.
- **Core parts used:** `Rng` and `hashSeed` (`rng.ts`), `SafeStorage` (`storage.ts`), `Meta` (`meta.ts`, #249), the pixi-free audio entry (`audio-entry.ts`), `Analytics` (`analytics.ts`), `simulate` (`sim-harness.ts`). Not used: the Pixi overlays (`teach.ts`, `end-panel.ts`, `hud.ts`, `mute-button.ts`), because they draw in Pixi; the DOM equivalents are shared with [last-ferry.md](last-ferry.md) (see the top of this doc).
- **Separation:** `src/sim/quiz.ts` is pure logic (the run state, tier mix, scoring, strikes, lifelines). `src/data/questions.json` is built from the question files. `src/ui/` renders.
- **Questions without code:** the questions live in `content/questions/<drawer>.csv`, one row per question, with columns `id, drawer, tier, type, question, a, b, c, d, correct, fact, source, checked, reviewBy`. A script `scripts/check-questions.mjs` (to be written) validates every file and fails the build on any error: it checks each row has the right number of unique answers, a valid `correct` letter, lengths within the limits in 1.1, a non-empty `source` URL and `checked` date, no duplicate question text, no banned words in the host's lines, and the pool totals in 1.5. A build step compiles the CSV to JSON. So adding a question is adding a row and running the check; no code changes.
- **Question rules** (checked by the script where it can be): no "current" or time-sensitive facts (no "currently", "latest", "today", "now", no year of 2020 or later in the text), because those go stale; any fact that could change has a `reviewBy` date and is avoided at launch; no politics, religion or graphic violence; one clear correct answer; a wrong answer must not be a defensible correct one.
- **Determinism:** a run uses one `Rng` seeded per run for question selection and answer order. The daily uses the day index since the epoch `2026-12-01` (`daysBetween` from `meta.ts`): cycle = floor(index / 36), position = index mod 36, and each tier's list is shuffled with `hashSeed("brass-oracle:" + tier + ":" + cycle)`; the day takes 3 easy, 4 medium and 3 hard from its position. Answer order for the daily is seeded from `meta.daily().seed` and the question id, so everyone sees the same order. Same day gives the same quiz; the next 36 days share no question.
- **Sim adapter:** `SimAdapter<S>` from `sim-harness.ts` with `tick` as one bot answer; `progress` is questions answered, so a stalled run is caught.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s (aim: 2 s on a simulated low-end phone) | Not built yet | The display test and `node e2e/perf-report.mjs` |
| Frame rate | 60 fps during transitions on a mid phone | Not built yet | The display test frame-time log |
| Bundle size | 300 KB gzip total: questions about 35 KB gzip (360 rows of about 300 bytes), host and curio SVG about 40 KB, script about 60 KB, fonts the rest (an estimate; portal limits are checked in `docs/portal-status.md` before upload) | Not built yet | `npm run perf:bundle` |
| Memory | Heap within 10% after 30 rounds in a soak | Not built yet | Soak spec (Test T8) |
| Question check | `scripts/check-questions.mjs` runs in under 2 s on 360 rows | Not built yet | The script itself |

All "Measured" cells are empty because nothing exists to measure; they are filled in at the first playable build.

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Quiz engine: Quick, Streak, Daily; tiers, strikes, lifelines | In | The ticket's three modes |
| 360 own-written questions with source and check date, 6 drawers | In | The ticket's "300+ with source and licence recorded" |
| Question files (CSV), the check script and build step | In | The ticket's "add questions without code" |
| The Oracle (host), 60 lines, 5 poses | In | The theme that keeps it from being generic |
| 60 curios, 10 achievements | In | Shared meta: `unlock`, `bump`, `setMax` |
| Daily quiz, streak, daily lifeline | In | Shared meta |
| Tests for scoring and the daily seed | In | The ticket's done condition |
| Settings: text size, reduced motion, auto-advance, mute | In | 3.3 |
| Untimed practice mode | Next | Accessibility; after launch data |
| More drawers and questions | Next | After launch data; adding is a CSV row |
| Report-a-mistake form | Next | Needs a backend; at launch the result screen shows the question id to copy |
| Image or audio questions | Cut | Needs licensed media |
| Multiplayer and leaderboards | Cut | Plain text share only |
| Paid lifelines | Cut, never | Not the design |
| Other languages | Cut | The CSV can be translated later |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | The clock, animation and music pause; resume on focus or when the ad ends. A question cannot time out while the tab is hidden. A player can look an answer up in another tab while paused: scores are self-reported and shared only as text, and this is accepted |
| Ad calls | Only through `RunBreaks` (2.4); none before round 3 |
| Saved data (keys, contents) | `SafeStorage` namespace `brass-oracle`. Key `meta` (written by `Meta`, versioned `v: 1`). Key `progress` (versioned: banked lifelines, per-drawer correct counts, the ids of the last 150 answered questions, best scores and streak, tutorial flags, settings). No personal data |
| Storage blocked | Play continues and nothing is saved, so questions may repeat; the title shows "Progress can't be saved in this browser". Save robustness is covered by Test T3 |
| Age rating | All ages. Questions follow the rules in 5.1 (no politics, religion or graphic violence); no chat, no user content, no purchases |

## 6. Document quality

### 6.1 Glossary and exact names

- **Question:** one item with a text, 4 answers (or 2 for Myth or fact), one correct answer, a fact line, a drawer, a tier, a source and a check date. **Drawer:** one of 6 categories: Nature, Places, Science, History, Everyday Things, Words and Numbers. **Tier:** 1 easy, 2 medium, 3 hard, set by the author. **Myth or fact:** a two-answer question with an 8 s clock.
- **Round:** one play. **Quick:** 10 questions, easy to hard. **Streak:** play until 3 strikes. **Daily:** the 10 questions of the local day. **Strike:** a wrong answer or timeout in Streak mode, shown as a cog. **Bank:** stop a Streak run after 5 correct in a row and keep the score.
- **Lifeline:** 50/50 (removes two wrong answers) or Skip (swap the question for one of the same tier, scoring nothing). **Curio:** a collectible card made from a fact, 10 per drawer. **The Brass Oracle:** the host.
- **Score:** 100 + round(50 x seconds left / 15) per correct answer, x(1 + 0.1 x consecutive correct, cap 1.5) in Quick. **Cycle:** 36 days of the daily with no repeated question.
- **Day:** a local calendar day as `YYYY-MM-DD` (the `Meta` rule); the daily epoch is 2026-12-01. **Streak, grace day:** as defined in `packages/core/src/meta.ts`. Units: design units on a 1280 x 720 canvas where a size is given for the shared tokens; CSS px where stated; times in seconds.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | Quick has no fail state: the score is shown. Streak ends on the third strike with the score and streak shown, and Again starts at once |
| Restart mid-run | Pause then Quit round ends the round; answers already given still count toward curios and counters, and the run's score is not recorded. Nothing else is lost |
| Tab hidden or ad playing | The clock, animation and music pause; resume on return |
| Ad fails to load | The result screen shows without a break; no message |
| Storage blocked or save corrupt | `SafeStorage` and `sanitise` in `meta.ts` fall back to fresh; a `progress` record that fails its shape check is dropped, so the seen list resets and lifelines return to the starting 2. A save from a newer version is ignored the same way |
| Resize or rotate | The layout switches between landscape and portrait; the question, the answers and the clock stay as they were, and the clock keeps its remaining time |
| Double tap or key mash | An answer is taken once: the buttons lock on the first accepted pointer-up until the reveal ends; extra key presses are ignored. Pressing Space during the fact skips it |
| Soft-lock possible? | No: every question has a clock, so a question always ends in an answer or a timeout. The pool never runs out because the seen list is trimmed to the 150 most recent and the pool is 360 |
| Pool exhausted for a tier in Streak | If fewer than 20 unseen questions remain in a tier, the seen list for that tier is cleared first, so the run continues |
| A wrong fact is found | The result screen shows the question id ("Q-0142") with a Copy button, so it can be reported and fixed in the CSV; the fix ships in the next build |
| Clock moved back | The meta rule: the streak does not change and no second reward is paid (`claimReward()` returns null). The daily keeps its set for the day |
| Daily played twice | The second attempt can raise the daily best but gives no second streak day or lifeline (`submitDaily` returns `first: false`) |
| Lifeline used in the daily | Not allowed: the buttons are hidden in the daily, so the score is comparable |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Question count | At least 360 valid rows: 6 drawers x 60, tiers 108, 144 and 108 | `scripts/check-questions.mjs` |
| Question sources | 100% of rows have a source URL and a check date | Same |
| Question accuracy | A person checks 30 random questions against their sources: at least 29 are right | A person, before release (`needs-human`) |
| Question lint | Lengths within the limits in 1.1; no time-sensitive words; no duplicate text | Same script |
| Answer order | Over 10,000 shuffled questions each answer position is 25% plus or minus 2 points | `src/sim/quiz.test.ts` |
| Scoring | Unit tests for the formula at 0 s, 5 s, 14 s and 15 s left, the multiplier cap, strikes and the bank rule | `src/sim/quiz.test.ts` |
| Daily seed | The same day gives the same 10 questions and option order; days 0 to 35 of a cycle share no question; the mix is 3, 4, 3 with at least 4 drawers; the cycle repeats from day 36 with a new shuffle | `src/sim/daily.test.ts` |
| Tier bot, Quick | Averages 6 to 8 correct of 10 over 1,000 runs | `simulate` in `sim-harness.ts` |
| Tier bot, Streak | Survives 12 to 25 questions on average | Same |
| Random bot | Averages 2.5 correct of 10, plus or minus 0.2 | Same |
| Rate audit | Same sim result at 60, 144 and 240 Hz | `rateAudit` |
| Time to first answer | 10 s or less after load | `?playtest=1` log, 5 cold players |
| First round finished | 5 of 5 cold players | Same |
| Tier correct rates | Cold players: easy 80% or more, medium 55 to 75%, hard 30 to 50% (about 50 answers per tier, so only a rough check) | Same |
| Learned something | 4 of 5 say they learned a fact they would repeat | Ask after the session |
| Rounds per session | Median 3 or more; 3 of 5 start a second session | Playtest log, then the portal dashboard |
| Desk score on [game-quality-framework.md](../game-quality-framework.md) | 28 of 40 or more (the ticket's line) | Scored before release |

### 6.4 Status, risks and open questions

Status: intent, 2026-11-28. No code. #249 is open, so section 2 may change when it lands.

| Risk or question | Test that would answer it |
|---|---|
| Writing 360 correct, sourced questions is the largest content job in the portfolio, and an unchecked wrong fact damages a trivia game most | Write 60 questions first (one drawer), check every source, then run the 30-question accuracy check; if any are wrong, tighten the process before the other five drawers |
| A drafted question may echo the wording of its source | Each fact is written as our own short sentence; a person spot-checks 30 against their sources for copied phrasing as well as accuracy |
| Trivia is a crowded genre and the theme must carry the difference | Hook check on the top 10 trivia games before any question is written; the cover test at 315 x 250 |
| Author-set tiers may not match real difficulty | Playtest tier correct rates; recalibrate any question that is more than 25 points off its tier |
| 15 s may be too short for hard questions on a phone, or too long for easy ones | Playtest the timeout rate by tier; if over 10% on hard, move hard to 20 s |
| Pausing to look answers up in another tab is possible | Accepted: no leaderboard; the daily is score-for-yourself and shared as text |
| The host's 60 lines may grate by round 5 | Playtest question; rotate lines with a no-repeat rule within a round, and add lines from the CSV-style file later |
| The shared DOM pieces may be written twice if both DOM games are built in parallel | Build this and [last-ferry.md](last-ferry.md) in sequence, or write the shared pieces first under #252 |
| The declared-orientation check may reject "any" | Check the PR5 ticket and `scripts/portal-review/` before submission |
| Whether Ringhop players are the same audience (decides how to retire it, #246) | Portal stats at retirement; not a design question |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`. Self-scored by the writing agent before any review; a reviewer re-scores five lines.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook names the verb (answer on a 15 s clock), the host and the twist (a surprising fact after every answer) |
| 0.2 | 2 | Audience, phone and desktop, both orientations, 2 to 3 minute rounds, 5 to 10 minute sessions, iframe and itch; the question source is argued |
| 0.3 | 1 | Three named alternatives and the difference, but no hook check exists and the portfolio matrix is missing (stated) |
| 1.1 | 2 | The four-step question table with times from 0.3 s to 20 s and the reward for each step |
| 1.2 | 1 | The reason and three bot checks are written, but bots cannot judge fun and no evidence exists because there is no code |
| 1.3 | 2 | Three named choices, a predicted best strategy, why it is not the only one, and the bot test that checks it |
| 1.4 | 2 | Buttons, activation rule, clock, timeout, reveal timing and the scoring formula are numbers with files |
| 1.5 | 2 | Table of 8 stages, the pool size and tier mix, and the no-repeat rule that keeps the pool varied |
| 2.1 | 2 | Minutes 1, 5 and 15 each name what is available and what unlocked it |
| 2.2 | 1 | First session, total time and replay drivers are quantified, but all are estimates with no data |
| 2.3 | 2 | 9 rewards with trigger and interval, short hits balanced against a round score and 60 curios |
| 2.4 | 2 | No purchases, lifelines and curios with their triggers, ad rules and the dark patterns avoided are all stated |
| 3.1 | 2 | 2 s load, 10 s to the first answer, question 1 as the tutorial, one line per new idea |
| 3.2 | 2 | Screen list, two ASCII wireframes, reading priority, text sizes and tap target sizes |
| 3.3 | 2 | Colour, text size, keyboard, screen reader, audio twins and motion are specified, with what is not done listed |
| 3.4 | 2 | Three device rows with orientation, safe area and the iframe sizes with the smallest button |
| 4.1 | 2 | Five brief choices, the dial-and-cogs idea, the host's character, a palette proposal and a feel profile |
| 4.2 | 1 | Nine actions with visual and audio feedback, but loudness values are starting values and the music is not chosen |
| 4.3 | 2 | Three moments, the share text call with no questions in it, and where the covers live |
| 5.1 | 2 | No engine and why, named core parts and the ones not used, the CSV pipeline and its check script, determinism with the daily formula |
| 5.2 | 1 | Targets are given, but every "Measured" cell is empty because nothing is built |
| 5.3 | 2 | 15 items in, cut or next, each with a reason, all buildable by one person |
| 5.4 | 2 | Pause, ads, save keys and contents, storage blocked and age rating each have a stated behaviour |
| 6.1 | 2 | Glossary with the exact score formula, drawers and units; numbers throughout; no unexplained banned words |
| 6.2 | 2 | 12 failure situations with the intended behaviour, including pool exhaustion, a wrong fact and a lifeline in the daily |
| 6.3 | 2 | 17 pass lines with how each is measured, including the ticket's scoring and daily-seed tests and the 300+ question rule |
| 6.4 | 2 | Status and date, 10 risks each with the test that answers it, including the cost of verifying every fact |

**Total:** 49 of 54 (91%). **Result:** pass. **Gaps to close:** 0.3 (run the hook check; recheck against `docs/portfolio-matrix.md`), 1.2 (sim results once `src/sim/quiz.ts` exists, and the cold-playtest "learned something" answer), 2.2 (cold-playtest timings), 4.2 (pick the music preset and set loudness by ear), 5.2 (measure every budget on the first build).
