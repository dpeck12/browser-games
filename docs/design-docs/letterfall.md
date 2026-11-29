# Letterfall design doc

- **Folder:** `games/letterfall` (first playable build 29 Nov 2026; section 6.4 lists what is built and what is not)
- **Doc type:** intent, updated against the first build on 2026-11-29 (the sim, meta and play screens exist; numbers marked as measured come from the bots in `src/sim/bot.test.ts`)
- **Last checked against the code:** 2026-11-29, first build (commit recorded in `docs/games/letterfall.md`). Written against the shared meta system as committed in 87900ca (#249).
- **Owner:** Dan Peck
- **Related:** ticket #244 (parent #240). Replaces Moonlit Fang; retiring it is #246 and waits for a playable build. Status log [docs/games/letterfall.md](../games/letterfall.md). Sister docs: [hearthwick.md](hearthwick.md) (#241), [cinderdeck.md](cinderdeck.md) (#242), [last-ferry.md](last-ferry.md) (#243).

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"Letterfall" is a working title and has not been checked on itch.io search. No real player has played this game; it has been played only by the bots in `src/sim/bot.ts`. Numbers are **starting values** unless 6.3 gives a measured result or the number names a source file.

Three inputs are not final, and this doc says where each is assumed:

1. **Shared meta system (#249).** Method names (`recordPlay`, `recordResult`, `daily`, `submitDaily`, `unlock`, `bump`, `setMax`, `share`, `streak`) are read from `packages/core/src/meta.ts` as it stands uncommitted on 2026-11-28. If #249 renames anything, section 2 is updated before code starts.
2. **`docs/portfolio-matrix.md` does not exist yet** (#255). Portfolio fit in 0.3 uses the genre list in ticket #240 and is rechecked when the matrix lands.
3. **Feel profile, shell variants and art direction (#248, #252, #253) are queued.** This game wants the session and daily shell (variant 3 in #252). That shell is not built, so the game ships a title screen of its own and moves to the shared one when #252 is Done.

## 0. Concept

- **Hook (one sentence, verb-led):** Swipe through touching letters to spell words that vanish so new letters fall in, and race a 90-second clock on a daily board that is the same for every player.
- **Audience and session:** Word-game players who like a daily puzzle but want to play more than once a day, mostly on phone (landscape), also desktop, in a portal iframe or on itch.io. A round is 90 s plus up to 30 s of time won back (a hard budget of 30 s per round, `RULES.bonusBudget` in `src/sim/board.ts`); with the title and result screens that is about 2 minutes. A session is 3 to 5 rounds (6 to 10 minutes); the daily is one round. Landscape, 1280 x 720 design size ([design-system.md](../design-system.md) section 3c).
- **Option chosen, and why.** The ticket lists three: a daily 5-letter guess game, a swipe-to-spell game with timed rounds, or an anagram ladder. This doc chooses **swipe-to-spell with timed rounds and a falling refill**:
  - A daily 5-letter guess game has one 3-minute play a day and is the most copied format; a clone has nothing of its own to offer.
  - An anagram ladder has no clear fail state and weak input on a phone (typing).
  - Swipe-to-spell gives a 90 s session that can be repeated, fills the portfolio's missing "frantic, timed" slot (Hearthwick, Cinderdeck and The Last Ferry are untimed), and a daily seed still gives the return loop the ticket wants.
- **Nearest live games and the difference:** From general knowledge, not from a portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set).
  - *Boggle-style swipe games* (many on the app stores and itch.io): a fixed 4 x 4 grid shuffled each round, find as many words as you can. In Letterfall the letters you use are removed and the columns refill from a fixed per-column stream, so each word changes the board, and the daily is the same stream for everyone.
  - *Wordle-style daily guess games:* one play a day. Letterfall also has a daily, but it is a score race rather than a single answer, and the player can play more rounds after it.
  - *Our own Moonlit Fang* (a rooftop runner, being replaced): no shared verb. The replacement is a different genre.
  - What this does differently: the falling refill (words reshape the board), a daily board that is the same for all, and a share text that holds no answer, so nothing is spoiled. Whether that is enough in a crowded genre: no evidence yet. Test: a hook check against the top 10 word games on itch and CrazyGames before any tile is drawn (see 6.4).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

One word is the loop. A 90 s round is about 25 to 50 loops.

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Scan | Looks for a word in the 5 x 5 grid of letter tiles | Tiles sit still; after 6 s with no word, one valid 3-letter start is hinted (a tile pulses) | 1 to 4 s | None |
| 2. Swipe | Presses a tile and drags through touching tiles (including diagonals), each tile once | Each tile lights on entry and plays one note of a rising scale; the letters build a word bar above the grid | 0.5 to 2 s | None |
| 3. Release | Lifts the finger | If the word is valid: tiles pop (0.15 s), the word flies to the word list, score text rises. If not: the path shakes (0.2 s) and clears, no penalty | 0.15 s | Points; time added for long words |
| 4. Refill | Nothing | Tiles above fall at 0.12 s per cell; new tiles drop in from the top of their column | 0.2 to 0.5 s | A new board to read |

A loop is 2 to 6 s. The first word of a round starts the clock (practice and daily alike), so reading the board first costs nothing.

### 1.2 Why one loop is fun on its own

Intent: spelling a word and watching the board change is the whole pleasure; each word is also a small decision (take the quick 3-letter word now, or set up a 7-letter one that needs the letters that will fall). It needs no unlocks. Evidence so far: none, since no code exists. Plan: write `src/sim/board.ts` and a solver as pure logic (no Pixi) and settle structure by bot before any art is made (pass lines in 6.3):

- A **short-word bot** (always plays the shortest valid word, 1.2 s per word) and a **best-word bot** (plays the highest-scoring word, 3 s of thinking per word) both play 200 seeded rounds. The best-word bot should score at least 25% more than the short-word bot. If not, the length bonus does not reward the harder play.
- Neither bot should score more than 2x the other. If one does, one strategy dominates and the length multipliers change.
- Every daily seed for the next 365 days passes the board quality gate (1.5).

Bots cannot say whether it feels good. That is settled by 2 minutes of self-play by the owner, then 5 cold playtests (6.3).

### 1.3 Choices and risk versus reward

- **Short or long.** A 3-letter word clears 3 tiles and scores about 3 to 6 points in 1 to 2 s. A 6-letter word scores about 12 to 25 points and adds 2 s, but takes 3 to 6 s to find. The multiplier by length (3 letters x1, 4 x1.5, 5 x2, 6 x3, 7 x4, 8 or more x5) makes the long word worth more per second only for a player who can find it fast.
- **What to remove.** Removing tiles lets the columns above fall, which changes the next board. Clearing the bottom of a column brings its top letters down; keeping a rare letter (Q, Z, X, J) in a column until a word fits is a bet.
- **Chain or think.** Words played within 3 s of the last add 10% per chain step, up to +50%. Taking a slow word breaks the chain.
- **Gold tiles.** A gold tile (about 1 in 20 letters) doubles the word's score. Waiting for a gold tile to line up costs clock.
- **Best known strategy (a prediction, untested):** play quick 4 and 5-letter words to keep the chain going, save a 7 or 8-letter word for the last-15-second bonus (x1.5 on every word), and keep vowels in the grid. It is not the only strategy because a player who sees long words quickly does better by playing only those. Test: the two bots in 1.2 plus a third bot that plays only words of 6 or more letters; if it beats the best-word bot by more than 15%, lower the 6 and 7-letter multipliers.

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Grid | 5 x 5, cell 104 design units (520 x 520) | `src/play.ts` (`GRID_X`, `CELL`) |
| Tile hit area | A circle of radius 0.42 of a cell, so diagonal moves between tiles are forgiving. A move to the previous tile removes the last tile (backtrack) | `src/play.ts` (`HIT`, `cellAt`) |
| Swipe | Press a tile, drag through neighbours (8 directions), release to submit; a word needs 3 or more letters, a shorter release is cancelled with no penalty | `src/input.ts` |
| Tap mode | Tapping tiles one after another also builds a word; tapping the last tile again submits; tapping the word bar clears. For players who cannot swipe | `src/input.ts` |
| Typing mode | Typing letters selects a valid path for them on a keyboard; Enter submits; Backspace removes the last | `src/input.ts` |
| Input to response | The tile lights on the same frame the pointer enters its hit area | to be measured with the `?playtest=1` frame log |
| Tile pop, fall, refill | 0.15 s, 0.12 s per cell, 0.2 s | `src/play.ts` |
| Note ladder | One note per tile in the path on a 7-note major scale, one octave up for a path longer than 7 | `packages/core/src/audio.ts` (`SOUNDS`, `varyPitch`) |
| Time | 90 s start; +1 s per letter over 4 for each valid word, at most 30 s won back in a round and at most 120 s on the clock; the last 15 s turn the timer red and score x1.5. The 30 s budget was added after the first bot run: without it a bot that finds a 9-letter word every 3 s won back more time than it spent and a round lasted 400 s | `src/sim/board.ts` (`RULES`) |
| End grace | A swipe begun before 0 s may be released up to 1.5 s later and still counts | `src/sim/board.ts` (`submit`, `RULES.grace`) |
| Shake and hit-stop | Invalid word: `Shake` 0.2 s at 3 units. Word of 7 or more letters: `Shake` 0.2 s at 5 units, hit-stop 40 ms. Valid shorter word: none | `packages/core/src/juice.ts` |
| Keyboard | Letters, Enter, Backspace, Space (shuffle is not offered, see 6.2), Escape pauses. `P` also pauses, but only while the word bar is empty, because `P` is also a letter in typing mode (the shared pause test presses `P`) | `src/input.ts` |
| Fixed step | None: the board is event-driven. The round clock runs on real time but only the sim decides scoring; animation speed never changes an outcome | `src/sim/board.ts` |

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|
| First 10 letters of each column (the opening grid and its first refill) | Letters from the common stream: each block of 10 letters in a column holds 3 to 5 vowels, no rare letters | `src/sim/stream.ts` |
| From the 11th letter of a column on (about 30 s in) | High-value letters (Q, Z, X, J) join the stream at about 1 in 25; gold tiles at 1 in 20 from the first letter. The stream is counted in letters, not seconds, so the same seed gives the same letters whatever the player's speed | `src/sim/stream.ts` |
| Last 15 s | Score x1.5 and the timer turns red with "Last call: x1.5". Music speeding up 10% and the grid tilting are not built (4.2) | `src/play.ts` |
| Round 1 | Fixed practice seed 2026 with a taught first word (`TUTORIAL_SEED`, `startTeach`) | `src/play.ts` |
| Daily | A new seed each local day from `meta.daily().seed` | `src/meta.ts` (`seedFor`) |
| Long Words mode | Only words of 5 or more letters count; time starts at 120 s. Unlocked after the first 7-letter word or 10 rounds | `src/sim/board.ts` (`MODES`) |

Each column draws from its own seeded stream, so the same seed gives the same letters in the same order, whatever the player does. The player's words change which of the stream's letters reach the board and when. **Board quality gate** (a test, run for every daily seed and every practice seed in the tests): the starting grid must hold at least 30 valid words, at least 4 of them with 5 or more letters, and at least 7 vowels. A seed that fails is skipped or shifted, never shown. After every refill the solver checks that at least one valid word exists; if none does, the board is re-dealt from the stream (6.2). The word-list quality gate and the stream rule are why no round can be unwinnable.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | The practice round (Classic, 90 s): fixed seed, the first word taught with a hand showing the swipe, clock starts at the first word | The first tap on Play |
| Minute 5 | Rounds 2 to 4 on random seeds; the first tile skin unlocked; Daily and the streak line appear on the title screen | Finishing round 1 unlocks Daily; cumulative words played unlock skins |
| Minute 15 | Long Words mode (after the first 7-letter word or 10 rounds), the Wordbook, 2 to 3 skins | A 7-letter word, round count, word count |

No wait, no spend and no energy gate anything.

### 2.2 Playtime and replay

- **First session:** 3 to 5 rounds, 6 to 10 minutes. An estimate, not measured.
- **Time to see everything:** 8 skins and 10 achievements need about 5,000 words, 30 daily plays and a 600-point round, so about 6 to 8 hours spread over weeks. An estimate; the test is the `?playtest=1` log and the portal dashboard.
- **Replay drivers:** the daily board (a score race against yourself and anyone you share with), a streak (any finished round counts, not only the daily), a Wordbook of every distinct word you have found, 8 tile skins, Long Words mode, and 10 achievements.
- **What changes on replay:** practice rounds use a random seed each time. The daily is a new seed every local day. The Wordbook count rises with each new word.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| Pop, note ladder, score text | Every valid word | Every 2 to 6 s |
| Time added (+1 s per letter over 4) | A word of 5 or more letters | About every 10 to 20 s |
| Chain bonus (+10% per step, to +50%) | Words within 3 s of each other | During a run of quick words |
| Gold tile (word x2) | A word that includes a gold tile | About every 20 to 40 s |
| New word in the Wordbook | A distinct word found for the first time | Often for the first sessions, rarer later |
| Round result (score, best word, words found) | End of a round | Every 1.5 to 2 minutes |
| Tile skin (`skin-wood` and others) | An achievement counter | See 2.4 |
| Daily result and streak | First `submitDaily()` of the local day | Daily |
| Achievement | A counter reaches its target | See 2.4 |

Short hits (words) are balanced by a round goal (a score) and a long goal (the Wordbook, skins).

### 2.4 Monetisation

- **No purchases and no currency.** There is nothing to spend. The `Meta` daily reward (`claimReward`) is **not used** in this game: the streak, the daily and the Wordbook are the return loop, and skins are the only reward, unlocked by play. That also avoids the `Meta` spend gap found in the other three new-game docs.
- **Skins** (8, cosmetic, `meta.unlock(id)` by achievement): `skin-paper` (start), `skin-wood` (100 words), `skin-slate` (25 rounds), `skin-gold` (a 7-letter word), `skin-ink` (a 400-point round), `skin-neon` (7 dailies), `skin-moon` (14 dailies), `skin-stamp` (1,000 words). A skin changes tile art only, never the score.
- **Ads, if the portal runs them:** through `RunBreaks`, never by a direct portal call. None before round 3, none in the first 5 minutes, none during a round, and at most one break on the result screen per 3 rounds. No rewarded ads at launch: nothing in the design needs one. If an ad fails to load, nothing is shown and the player goes straight on.
- **Dark patterns avoided:** no timers on rewards, no expiry, no fake scarcity, no penalty for a missed day beyond the streak, and a grace day covers one missed day when held (the shared meta rule).
- **Achievements (10, `src/meta.ts` to be written):** `words` 100, 1,000 and 5,000; `rounds` 25; `longest` 7 and 8 (set with `setMax`); `bestRound` 400 and 700 (`setMax`); `dailies` 7 and 14.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 3 s or less on a mid phone (5 s budget). First word: 12 s or less after load. First reward (a word clears with the note ladder): 12 s or less. The word list loads before the title shows (1.09 MB; about 1 s on a simulated 4 Mbit/s link with gzip, an estimate).
- **What teaches the game (no wall of text):** the practice board is fixed and holds a clear 4-letter word. The `TeachOverlay` hand from `packages/core/src/teach.ts` shows one swipe through it. The clock does not start until the first word is spelled. A single line ("Swipe letters. Lift to score.") is shown once and saved. The long-word time bonus is shown the first time it triggers (one line).

### 3.2 Screens and hierarchy

Screen list: title (today's board and the streak, Play, Daily board, Long Words if unlocked, Wordbook, a Skin button that cycles the unlocked skins, mute), play, pause (Resume, Home), round result, Wordbook. There is no settings screen: swipe, tap mode and typing mode are always on, and reduced motion is read from the system setting at launch (shake off). The title is the daily and session shell: today's board and streak come first, because the return reason is the top item.

```
Play screen (1280 x 720)
+--------------------------------------------------------------+
| [II]  Classic         TIME 1:12  (+3)        Score 184  [mute] |
|                                                              |
|  +---------------------------+     Words (this round)        |
|  | R  E  T  A  P             |     STONE   10                |
|  | S  O  N  L  E             |     TONES   dup  0            |
|  | I  M  *A* D  T   (gold)  |     MELON    12   x2          |
|  | E  C  U  R  S             |     ...                       |
|  | G  H  T  I  N             |                               |
|  +---------------------------+     Chain x2  (+20%)          |
|        [ M E L O N ]  <- word bar                            |
+--------------------------------------------------------------+
```

```
Round result screen
+--------------------------------------------------------------+
|  Round over: 312 points         Daily best 412               |
|  Words 27   Longest: 7 letters   New words in Wordbook: 9    |
|  Streak 4 days                                               |
|                                                              |
|  [Play again] (primary)   [Share]   [Home]                   |
+--------------------------------------------------------------+
```

What the player must read, in priority order: (1) the grid, (2) the word being built, (3) the clock, (4) score and chain, (5) the word list. Text on tiles is at least 56 design units, and everything else at least 31, per [design-system.md](../design-system.md). Buttons are 88 units or larger.

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Meaning is never colour alone: gold tiles carry a star mark; the red last-15-seconds clock also shows "x1.5"; letters are text. Tile skins are checked for contrast | Not yet checked with a simulator. Test: render each skin through deuteranopia and protanopia filters |
| Text size | Tile letters 56 units or more; nothing else below 31 | No user text scale |
| Controls | Swipe, tap mode and typing mode all work; no precision beyond tile size; the 1.5 s end grace | No remapping; no switch-device testing |
| Audio cues | Every sound has a visual twin (the word flies, the number rises, the clock reddens). Fully playable muted | No captions needed (no speech) |
| Motion | Shake is turned off by the system reduced-motion setting, read once at launch. The clock cannot be removed because it is the game | Hit-stop is not built and tile flight has no reduced-motion switch; there is no untimed mode at launch (it is listed as a next item in 5.3) |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Touch swipe or tap mode | Landscape only; a portrait phone shows the rotate notice as other games do. Uses `safe-area.ts`. At 852 x 393 the scale is about 0.47: a tile is 49 px wide, letters 26 px. If cold players mis-select more than 8% of tiles, the grid becomes 4 x 4 (6.4) |
| Desktop | Mouse drag, or typing mode | Canvas letterboxed to 16:9 |
| Portal iframe | As desktop | Sizes to test: 960 x 540, 800 x 450, 640 x 360. At 640 x 360 a tile is 37 px, which is the smallest this layout allows; below that the game shows the rotate or enlarge notice |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief ([design-system.md](../design-system.md) five choices, proposed, confirmed by #253): **setting** a bright tabletop of paper letter tiles; **mood** playful (mood-assigned display font Fredoka); **mode** light; **energy** high; **shape language** chunky rounded paper tiles with a thick bottom edge, like wooden blocks.

The tie between look and mechanic: tiles are physical. They drop with a small bounce, stack with a soft thud, and the word you build is a row of tiles lifted into the word bar, so removing letters feels like picking blocks off a table.

Palette proposal: sunny table `#ffe9a8`, tile cream `#fffaf0`, ink `#2a2438`, coral accent `#e8505b`, teal `#3ba99c`. These are proposals; the final set comes from the design-system generator and must pass `scripts/design/check-portfolio.mjs`, including "no two of the games look alike" against Hearthwick (light, snow, grey to colour) and The Last Ferry (light, fog).

Feel profile (for #248): frantic, timed (90 s rounds), session-based, bright; music about 128 bpm, bouncy marimba and a clap, rising 10% in the last 15 s; sound character wooden clicks and a bell for long words. Fills the "frantic, timed" targets the ticket asks for.

**Art direction: Soft toy (#270, restyled 29 Nov 2026, [art-directions.md](../art-directions.md)).** As built: the brief gains `art: "toy"`; `src/theme.ts` keeps Fredoka 700 and Nunito 600 (31 KB) with the Soft toy shape language (radius 28, panel 32, outline 5, lip 8, object rounding 0.4, lit). The generated palette, not the proposal above, is in use: sunny table `#f0dda9`, crimson primary `#b80049`, green accent `#03654e`. Tiles keep the skin's own lip colour and gain a gloss bar and a 5-unit outline in the fill's darker tone (`drawTile` in `src/play.ts`); two shelves of fat blocks (`drawToyScenery`) stand behind the grid; buttons take the shared lip and gloss from the core `Button`. Grid, tile size, hit radius, sim, 88-unit tap targets and the first-minute flow are untouched. Critique 29 Nov (self-scored): hierarchy 2, depth 2, cohesion 3, thumbnail 2, total 9 of 12. Known: the scenery greens and tans sit close to the tile skin colours, so the shelves are kept faint.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Enter a tile in the path | Tile lights and lifts 6 units, a line joins it to the last | One note on the scale, rising per tile |
| Backtrack | Last tile drops back | Soft low tick |
| Valid word | Tiles pop 0.15 s, 6 paper-scrap particles each, the word flies to the list, score text rises | A bright chord on the last note |
| Word of 7 or more letters | Shake and "+3 s" (one per letter over 4) on the clock. A larger pop and hit-stop are not built | The `win` sound |
| Invalid or repeated word | Path shakes 0.2 s and clears; a repeat shows "dup" in the list | Low double knock |
| Gold tile in a word | Gold flash, "x2" | Coin chime |
| Last 15 s | Timer reddens and "Last call: x1.5" shows. Grid tilt not built | Music speed-up not built (the music bed has no tempo control) |
| Round end | The remaining tiles fall off the table | Descending three notes |
| New skin | The tile flips to the new art | Short fanfare |

Audio sources and licences: effects are generated in code through `packages/core/src/audio.ts` (`SOUNDS`, `varyPitch`), so there is no sample licence to track. Music uses the shared music system (`music.ts`, `music-presets.ts`) with an upbeat preset; any recorded track picked by ear needs a line in the asset licence manifest and a person chooses it, so it goes on the board as `needs-human`. Loudness: effects at 70% of music-off level, music at 40% (starting values, set by ear). Silent on purpose: the result screen has no music for 1 s so the score reads.

### 4.3 Shareable moments

- A long-word swipe: a 7-letter word lit across the grid with the note ladder (about 3 s).
- The last 15 seconds: the red clock and the grid tilting while words pop (about 4 s).
- The daily result text from `meta.share({ title: "Letterfall", score, extra: ["Words 27", "Longest 7"] })`: plain text, no tracking link, and no words in it, so there is no answer to spoil and nothing offensive can appear.
- Cover and preview video go in `release/itch-covers/` and `release/itch-gif-covers/` per the project notes.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

- **Renderer:** Pixi through `packages/core` (`game.ts`, `scene.ts`, `loop.ts`, `hud.ts`, `theme.ts`, `input.ts`, `juice.ts`). No physics: tiles move by tween (`juice.ts` `Tween`, `ease`). Tiles and skins are drawn once as vector shapes into cached textures with Pixi text for the letters, so there are no image assets to load.
- **Core parts used:** `Rng` and `hashSeed` (`rng.ts`), `SafeStorage` (`storage.ts`), `Meta` (`meta.ts`, #249), `TeachOverlay` (`teach.ts`), `EndPanel` (`end-panel.ts`), `Analytics` (`analytics.ts`), `simulate` (`sim-harness.ts`), audio and music modules, `Shake` and `HitStop` (`juice.ts`).
- **Separation:** `src/sim/board.ts` is pure logic with no Pixi and no DOM: the grid, path validation, scoring, time and refill. `src/sim/stream.ts` makes the per-column letter streams. `src/sim/solver.ts` finds every valid word on a board with a trie search (also the hint and the bot). `src/play.ts` plays the events as animation.
- **Word list:** `games/letterfall/public/words.txt`, loaded with `fetch` before the title and held as a sorted array plus a `Set` (`src/sim/words.ts`; prefix checks are a binary search, which is all the solver needs). Built from **ENABLE** (`enable1.txt`, 172,823 words, fetched 2026-11-29) by `scripts/build-words.mjs`: a-z words of 3 to 10 letters, minus `data/blocklist.txt`, giving 125,030 words (about 1.09 MB raw, 316 KB gzip). Words of 11 or 12 letters were dropped: a 5 x 5 grid almost never holds one and they cost 75 KB gzip. **Licence verified 29 Nov 2026 (#278):** the original ENABLE readme (archived at sources.debian.org/src/scowl/6-2/r/enable/README) says "The ENABLE master word list, WORD.LST, is herewith formally released into the Public Domain"; quotes and URLs are in `data/WORDLIST-SOURCE.txt`, and the credit ships as `public/LICENSE-words.txt`. No SCOWL fallback was needed. **Block list:** `data/blocklist.txt` holds 503 reviewed entries (profanity, sexual terms, slurs, violence, self-harm, drugs, with inflections), written for this game; `src/sim/blocklist.test.ts` checks that none is in the accepted set and none appears on generated boards, refills or found words.
- **Determinism:** the board, the streams and the daily use `Rng` seeded from `dailySeed("letterfall", day)` for the daily and from a stored seed otherwise; the stream per column is `hashSeed(seed + ":col" + index)`. Same seed and same words give the same round, which lets bots compare strategies, makes the daily fair, and makes the daily-seed test exact.
- **Sim adapter:** `SimAdapter<S>` from `sim-harness.ts` with `tick` as one bot word (the sim charges the bot's think time against the clock); `progress` is score, so a stalled bot is caught.

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s (aim: 3 s on a simulated low-end phone) | Not built yet | The display test and `node e2e/perf-report.mjs` |
| Frame rate | 60 fps on a mid phone; the same sim result at 60, 144 and 240 Hz | Not built yet | `rateAudit` in `sim-harness.ts` and the soak spec (Test T8) |
| Bundle size | 700 KB gzip total, of which the word list 450 KB gzip | JS 242 KB + word list 310 KB + fonts 34 KB gzip = 588.5 KB (29 Nov, `node scripts/bundle-size.mjs --games letterfall`; the script estimates 3.31 s on slow 4G, within its 918 KB budget) | `npm run perf:bundle` |
| Solver time | 8 ms or less per 5 x 5 board on a mid phone | The test asserts 24 ms or less on the dev machine (3x headroom for a phone); the actual mean is not recorded yet | A benchmark in `src/sim/solver.test.ts` |
| Memory | Heap within 10% after a 10-minute soak of repeated rounds | Not built yet | Soak spec (Test T8) |
| Entities | At most 25 tiles, 40 live particles, 40 words in the list | Not built yet | Count in the soak spec |

Cells that still say "Not built yet" have not been measured on a phone or in a soak. Load time, frame rate, memory and entity counts are the next measurements.

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| 5 x 5 swipe grid, falling refill, per-column streams | In | The core and the difference |
| Solver, hint, dead-board re-deal | In | Needed by bots and by fairness |
| Classic (90 s) and Daily | In | The return loop the ticket wants |
| Long Words mode | In | A second mode from one data row |
| Word list, trie, licence record, block list | In | The ticket's done condition |
| Wordbook (distinct words found), 8 skins, 10 achievements | In | Shared meta: `unlock`, `bump`, `setMax` |
| Tap mode and typing mode | In | Access without swiping |
| Tests for validation and the daily seed | In | The ticket's done condition. Built: `words.test.ts`, `stream.test.ts`, `solver.test.ts`, `board.test.ts`, `bot.test.ts`, `meta.test.ts` |
| Untimed practice mode | Next | Accessibility; only after launch data |
| Portrait layout | Next | #252 says to test orientation per game; one orientation at launch |
| Definitions and word explanations | Cut | Needs a second licensed data set |
| Multiplayer and online leaderboards | Cut | Plain text share only |
| Paid or random unlocks | Cut, never | Not the design |
| Other languages | Cut | The list, stream and scores are English-only |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | The clock, animation and music pause; resume on focus or when the ad ends. A round cannot lose time in the background. The daily cannot be verified against someone reading answers elsewhere while paused; scores are self-reported and only shared by text |
| Ad calls | Only through `RunBreaks` (2.4); none before round 3 |
| Saved data (keys, contents) | `SafeStorage` namespace `letterfall`. Key `meta` (written by `Meta`, versioned `v: 1`). Key `progress` (versioned: skins, best scores, tutorial flags, settings, last seed). Key `wordbook` (versioned: the distinct words found, at most 3,000). No personal data |
| Storage blocked | Play continues and nothing is saved; the title shows "Progress can't be saved in this browser". Save robustness is covered by Test T3 |
| Age rating | All ages. Words come from a pruned list, the share text holds no words, no chat, no user content, no purchases |

## 6. Document quality

### 6.1 Glossary and exact names

- **Grid:** the 5 x 5 tiles. **Tile:** a letter with a value; a **gold tile** doubles the word. **Path:** the tiles a swipe passes through, each used once, touching in 8 directions. **Word bar:** the letters of the current path.
- **Round:** one timed play (90 s, up to 120 s on the clock). **Classic:** the standard round on a random seed. **Daily:** the round on the seed of the local day. **Long Words:** only words of 5 or more letters count.
- **Stream:** the seeded letter sequence for one column. **Refill:** new tiles from the stream after tiles are removed. **Board quality gate:** the rule in 1.5 that every shown board must meet. **Dead board:** a grid with no valid word.
- **Chain:** words within 3 s of each other. **Last call:** the last 15 s of a round (score x1.5). **Wordbook:** every distinct valid word the player has found. **Skin:** a cosmetic tile style.
- **Letter values:** A E I O U L N S T R = 1; D G = 2; B C M P = 3; F H V W Y = 4; K = 5; J X = 8; Q Z = 10. **Word score:** the sum of letter values x the length multiplier (3: 1, 4: 1.5, 5: 2, 6: 3, 7: 4, 8 or more: 5) x 2 if a gold tile is used x the chain bonus x 1.5 in last call. A word already played this round scores 0.
- **Day:** a local calendar day as `YYYY-MM-DD` (the `Meta` rule). **Streak, grace day:** as defined in `packages/core/src/meta.ts`. Units: design units on a 1280 x 720 canvas; times in seconds.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | There is no fail state: the clock ends the round and the result screen shows the score. Play again starts at once |
| Restart mid-run | Pause then Restart starts a new round with the same seed; the old round's words are not added to the Wordbook or the counters. Nothing else is lost |
| Tab hidden or ad playing | The clock, animation and music pause; resume on return. A swipe in progress is cancelled with no penalty |
| Ad fails to load | The result screen shows without a break; no message |
| Storage blocked or save corrupt | `SafeStorage` and `sanitise` in `meta.ts` fall back to fresh; a `wordbook` record that fails its shape check is dropped; the player starts as new. A save from a newer version is ignored the same way |
| Resize or rotate | Canvas rescales and keeps the aspect ratio; a rotate to portrait shows the rotate notice and pauses the clock |
| Double tap or key mash | A word is scored once: the path is consumed on release, and extra Enter presses on an empty bar do nothing. A repeated word scores 0 and shows "dup" |
| Soft-lock possible? | No: after every refill the solver checks for at least one valid word. If none exists the 25 tiles are re-dealt from the streams in order (advancing them), with a "New letters" message; the sim test fails if a re-deal ever loops 3 times in a row |
| Valid word that is not in the list | It is rejected like any non-word. A feedback line on the result screen ("Missing a word?") is a next item, and the block-list review covers the opposite case |
| Time reaches 0 mid-swipe | A swipe begun before 0 s counts if released within 1.5 s; one begun after does not |
| Clock moved back | The meta rule: the streak does not change. The daily keeps its seed for the day it was set |
| Daily played twice | The best score is kept; the second attempt gives no second streak day (`submitDaily` returns `first: false`) |
| Daily seed fails the quality gate | The seed is shifted by one and the gate re-run; the test over the next 365 days fails if any day needs more than 3 shifts |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Word validation | The accepted list passes a unit test with 200 known words (accepted) and 200 non-words and block-list entries (rejected) | `src/sim/words.test.ts` |
| Daily seed | The same day gives the same board and stream; different days differ; the next 365 days all pass the board quality gate | `src/sim/stream.test.ts` |
| Solver | Finds every valid word on 1,000 random boards, checked against a slow reference | `src/sim/solver.test.ts` |
| Best-word bot vs short-word bot | Best scores at least 25% more over 200 rounds. **Measured 29 Nov (30 seeds): short 784, best 1,459, ratio 1.86** | `src/sim/bot.test.ts` (200 seeds), `simulate` in `sim-harness.ts` |
| No dominant strategy | Neither bot scores more than 2x the other; the 6+ letter bot is no more than 15% above the best-word bot. **Measured: best vs short 1.86x; 6+ bot 1,506 vs best 1,459 (1.03x).** The bots model a player: think time is 1.2 s plus 1 s per letter over 3, and the best bot finds words of up to 7 letters (the 6+ bot up to 8). These think times are my assumptions, not measured human speeds; the 2x line only holds with them | Same |
| Rate audit | Same sim result at 60, 144 and 240 Hz. **Passes** (a round is event-driven, one bot word per tick) | `rateAudit` in `bot.test.ts` |
| Time to first word | 12 s or less after load | `?playtest=1` log, 5 cold players |
| First round finished | 5 of 5 cold players | Same |
| Mis-select rate | 8% or less of tiles entered are removed by backtracking within 0.3 s | Same, on 852 x 393 |
| Rounds per session | Median 3 or more | Same; then the portal dashboard |
| Second session | 3 of 5 return the next day or start a second session | Playtest log |
| Desk score on [game-quality-framework.md](../game-quality-framework.md) | 28 of 40 or more (the ticket's line) | Scored before submission |

### 6.4 Status, risks and open questions

Status: first build, 2026-11-29. Built: the pure sim (`src/sim/`: words, stream, solver, board, bot) with 49 tests, the meta layer (`src/meta.ts`: daily seed, streak, 10 achievements, 8 skins, Wordbook), the play scene (swipe, tap and typing input, falling refill, teach hand, hint, pause with Resume and Home, result screen with the end panel, Wordbook screen, mute, music, ads only through `RunBreaks`), the theme and the word list. Not built: music speed-up and grid tilt in the last 15 s, hit-stop, a settings screen, the word flying to the list, tile and note art beyond the first pass, covers and previews. Not done by a person: no hand-play, no phone test, no cold playtest.

| Risk or question | Test that would answer it |
|---|---|
| Word games are a crowded genre and swipe-to-spell is common | Hook check on the top 10 word games before the first tile is drawn; the cover test at 315 x 250 |
| The word list's licence | Verified public domain from the original readme on 29 Nov 2026 (`data/WORDLIST-SOURCE.txt`); credit file `public/LICENSE-words.txt` |
| The word list may slow loading on a poor link | Measured 316 KB gzip for about 125,000 words (under the 450 KB budget). Test: the load-time budget on a throttled link |
| 5 x 5 tiles of 49 px may cause mis-selects on a phone | Playtest the mis-select rate; if over 8%, the grid becomes 4 x 4 at 128 units |
| The falling refill may make boards feel random compared with a fixed Boggle grid | Playtest question: did what you removed change what you could spell; the bots show whether strategy matters |
| An offensive word could be accepted if the block list is incomplete | The block list is a `needs-human` review; the share text holds no words, so nothing offensive can leave the game |
| Self-reported daily scores can be gamed by pausing the tab to look words up | Accepted: there is no leaderboard; scores are only for the player and shared text |
| The shared meta system has no way to show "words found today" yet | Use the `wordbook` key and the `words` stat; raise on #249 only if it is needed in `Meta` |
| #252 (session shell) and #253 (art) are not built | Keep `src/sim/` free of Pixi so the render layer and title can be swapped |
| Whether Moonlit Fang players are the same audience (decides how to retire it, #246) | Portal stats at retirement; not a design question |

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`. Self-scored by the writing agent before any review; a reviewer re-scores five lines.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook names the verb (swipe to spell), the twist (words vanish and letters fall in) and the daily board |
| 0.2 | 2 | Audience, phone and desktop, landscape, 90 s rounds, 6 to 10 minute sessions, iframe and itch; the option choice is argued |
| 0.3 | 1 | Three named alternatives and the difference, but no hook check exists and the portfolio matrix is missing (stated) |
| 1.1 | 2 | The four-step word table with times from 0.15 s to 6 s and the reward for each step |
| 1.2 | 2 | The reason and the bot checks are written, and the bots have run: best is 1.86x short, the 6+ bot is 1.03x best. The bot think times are assumptions, stated in 6.3 |
| 1.3 | 2 | Five named choices, a predicted best strategy, why it is not the only one, and the bot test that checks it |
| 1.4 | 2 | Grid, hit area, input modes, animation times, clock rules, shake and hit-stop are numbers with files |
| 1.5 | 2 | Table of 6 stages, the stream rules and the board quality gate that keeps every board playable |
| 2.1 | 2 | Minutes 1, 5 and 15 each name what is available and what unlocked it |
| 2.2 | 1 | First session, total time and replay drivers are quantified, but all are estimates with no data |
| 2.3 | 2 | 9 rewards with trigger and interval, short hits balanced against a round score and the Wordbook |
| 2.4 | 2 | No currency, skins and their triggers, ad rules and the dark patterns avoided are all stated |
| 3.1 | 2 | 3 s load, 12 s to the first word, clock starts at the first word, one swipe shown by the hand |
| 3.2 | 2 | Screen list, two ASCII wireframes, reading priority, text and tap target sizes |
| 3.3 | 2 | Colour, text, three input modes, audio twins and motion are specified, with what is not done listed |
| 3.4 | 2 | Three device rows with orientation, safe area, tile pixel sizes and the fallback grid |
| 4.1 | 2 | Five brief choices, the physical-tiles idea, a palette proposal and a feel profile |
| 4.2 | 1 | Nine actions with visual and audio feedback, but loudness values are starting values and the music is not chosen |
| 4.3 | 2 | Two moments, the share text call with no words in it, and where the covers live |
| 5.1 | 2 | Pixi through core and why, named core parts, the pure sim split, the word list plan and licence step, determinism |
| 5.2 | 1 | Targets are given and bundle size is measured, but load time, frame rate, memory and entities are not |
| 5.3 | 2 | 14 items in, cut or next, each with a reason, all buildable by one person |
| 5.4 | 2 | Pause, ads, save keys and contents, storage blocked and age rating each have a stated behaviour |
| 6.1 | 2 | Glossary with the exact score formula and units; numbers throughout; no unexplained banned words |
| 6.2 | 2 | 13 failure situations with the intended behaviour, including dead board, mid-swipe at 0 s and seed gate failure |
| 6.3 | 2 | 12 pass lines with how each is measured, including the ticket's validation and daily-seed tests |
| 6.4 | 2 | Status and date, 10 risks each with the test that answers it, including the word list licence |

**Total:** 50 of 54 (93%). **Result:** pass. **Gaps to close:** 0.3 (run the hook check; recheck against `docs/portfolio-matrix.md`), 2.2 (cold-playtest timings), 4.2 (pick the music preset and set loudness by ear), 5.2 (measure every budget on the first build, starting with the word trie).
