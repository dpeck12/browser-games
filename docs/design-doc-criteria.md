# Design doc standard and evaluation criteria

Written 2026-11-27. **Every game has a design doc.** For a new game it is written before any game code (step 0 of [new-game-checklist.md](new-game-checklist.md)). For the 20 existing games it was written afterwards from the code, and says so in its status line.

- Where: `docs/design-docs/<game folder>.md`, one per folder under `games/`. `node scripts/check-design-docs.mjs` fails if a game has none, if a doc is missing a section, or if its scorecard is missing or has a section below the pass line.
- Template: [design-docs/_template.md](design-docs/_template.md). Copy it, don't start from a blank page.
- Index and scores: [design-docs/README.md](design-docs/README.md).

## How this relates to the other docs

| Doc | Scores | When |
|---|---|---|
| This page | the **design document**: does it say enough to build the game and judge it? | before building; again when the design changes |
| [game-quality-framework.md](game-quality-framework.md) | the **game**: is it worth submitting? | before each portal submission |
| [docs/games/*.md](games/) | the **status log**: what was built, checked, open | every session |
| [design-system.md](design-system.md), [art-rules.md](art-rules.md) | the **look**: derived from a five-choice brief | when drawing |

The design doc owns intent ("what the game is meant to be and why"). The status log owns history. If they disagree, the code wins, and the design doc is fixed.

## How to score a design doc

Each line is 0, 1 or 2. Write the score, then a short reason that points at a sentence in the doc.

- **0** = missing, or only buzzwords ("fun", "immersive", "fast-paced").
- **1** = present but vague, or true only in part (no number, no example, no edge case).
- **2** = an engineer or artist could build or test it from the text without asking.
- **N/A** = allowed only with a one-line reason (for example 2.4 on a game with no ads). It is left out of the percentage.
- Lines marked ★ are must-haves. A 0 on a ★ line fails the doc.

**Pass line:** no 0 on a ★ line, and every section at 60% or more of its available points. The total is a trend, not a target.

Retroactive docs score the **document**, not the game. A hole in the game that the doc admits ("no tutorial, known gap") still scores 2 for honesty. A hole the doc hides scores 0. Where something is unknown because no real player has played yet, write "no evidence yet" and the test that would settle it (see [NORTH-STAR.md](NORTH-STAR.md): G1 and G2).

## The criteria

### 0. Concept (added to the original list)

| ID | Check |
|---|---|
| 0.1 ★ | **One-sentence hook.** Can a player repeat it after one session? Verb-led, names the twist. Not "a fun arcade game". |
| 0.2 | **Audience and session.** Who it is for, device mix (phone vs desktop), expected session length, and where it is played (portal iframe, itch, phone browser). |
| 0.3 | **Differentiation.** Names the 2 or 3 nearest live games and says what this one does differently, with a link to a hook check where one exists ([research/hook-check-2026-11-25.md](research/hook-check-2026-11-25.md)). |

### 1. Core loop and mechanics

| ID | Check |
|---|---|
| 1.1 ★ | **The 30-second hook.** The repeatable micro-loop is written as action, feedback, reward, with timings (seconds per loop, what the player sees, hears and gets). |
| 1.2 | **Fun without the meta.** Says why one loop is worth repeating with no unlocks, currency or levels wrapped around it, and how that was or will be tested (a bot, a playtest, a 2-minute self-play). |
| 1.3 ★ | **Player agency.** Names the meaningful choices and the risk-versus-reward trade-off. States what the best strategy is and why it isn't the only one. |
| 1.4 | **Control and game feel, in numbers.** Responsiveness (input to response in ms or frames), weight and physics constants, hit-stop, shake, camera, buffering and forgiveness windows (coyote time, input buffer), not just a button map. |
| 1.5 | **Challenge and variety.** How obstacles, enemies or puzzles evolve (a table or curve), and what stops one dominant strategy working forever. Links the difficulty-curve test where one exists. |
| 1.6 (v2) | **Loss to retry.** Seconds and taps from a loss back into play, the near-miss share of losses from bot runs at named skill levels, losses a player cannot see the cause of, and what the loss screen tells them. A stickiness line (see the evidence rule below). |

### 2. Progression, retention and economy

| ID | Check |
|---|---|
| 2.1 | **Pacing and depth.** The unlock arc: what is available at minute 1, 5 and 15, and what unlocks it. |
| 2.2 | **Playtime and replay, quantified.** Expected first session, runs per session, hours to see everything, and the replay drivers (daily puzzle, procedural levels, goals, modes). |
| 2.3 | **Reward cadence.** When and why the player is rewarded (per action, per run, per session, long term), with the interval. Short-term hits balanced against a long-term goal. |
| 2.4 | **Monetisation alignment.** Where ads and any purchases sit, who triggers them, and why they do not break the loop or favour paying (rewarded ads optional, none in the first minute, no ad on failure to load). N/A with a reason if none. |
| 2.5 (v2) | **Why come back.** What is left waiting when a player leaves (streak, daily, unlock, record), the named hook for day 1 and day 7, D1 and D7 return targets and sessions per day, how they are tracked and what cannot be measured yet, and why any pressure (streak loss, timers) is fair. A stickiness line. |

### 3. Onboarding and UX/UI

| ID | Check |
|---|---|
| 3.1 ★ | **Time to fun.** Seconds from page load to first meaningful input, and to the first reward. What the player is shown instead of a wall of text (gesture, overlay, level 1 as tutorial). |
| 3.2 | **Visual hierarchy and layout.** What the player must read during play, in priority order. Screen list with a wireframe (ASCII is fine) for the play screen and the end-of-run screen. Minimum text and tap-target sizes ([design-system.md](design-system.md): 31 design px text, 88 px targets). |
| 3.3 | **Accessibility.** Colour-blind safety (is meaning carried by shape or text as well as colour?), text scale, remappable or alternative controls, audio cues with a visual twin, reduced motion or shake option, mute. State what is not done. |
| 3.4 | **Input and devices** (added). Touch, mouse and keyboard mappings, portrait versus landscape handling, safe areas, and how the game behaves at the portal iframe sizes. |

### 4. Aesthetics, audio and presentation

| ID | Check |
|---|---|
| 4.1 | **Cohesive identity.** Setting, mood, palette and shape language (the design brief's five choices), and how they reinforce the mechanic rather than decorate it. |
| 4.2 | **Juice and audio.** The feedback list per player action (particles, shake, tween, sound, music) and the audio plan (sources and licences, loudness, what is silent on purpose). |
| 4.3 | **Shareability.** The 3 to 5 second moments built to look good as a GIF, clip or screenshot, and what the cover and preview video show. |

### 5. Technical feasibility and scope

| ID | Check |
|---|---|
| 5.1 | **Engine and architecture fit.** Why this renderer and physics (Pixi, Canvas, Matter, DOM, none), which `packages/core` parts it uses, and what is deterministic (fixed step, seeded RNG) and why it matters here. |
| 5.2 ★ | **Performance budgets.** Load time (5 s budget), frame rate target, bundle size, memory, worst-case entity counts. Measured values where they exist, with the script that measured them. |
| 5.3 | **Scope realism and MVP cut line.** What is in, what was cut, what is next, in order, with the one-line reason each. Nothing listed that cannot be built by one person. |
| 5.4 | **Portal and platform constraints** (added). Pause on blur and on ad, ad API calls (`Portal`), save data (what is stored, where, what happens when storage is blocked), offline and failed-load behaviour, age rating. |

### 6. Document quality (meta-check)

| ID | Check |
|---|---|
| 6.1 ★ | **Actionable, not vague.** Concrete values, names and examples. A banned-word scan finds no unexplained "fun", "immersive", "engaging", "fast-paced", "intuitive", "dynamic", "epic", "seamless". |
| 6.2 ★ | **Edge cases and failure states.** What happens on losing, restarting mid-run, tab hidden, ad fails, storage blocked, resize or rotate, double taps, a soft-lock, and corrupt or missing save data. A list, one line each, with the game's actual behaviour. |
| 6.3 | **Measurable success** (added). Pass lines the design must hit: first-goal reach, session length, second-run rate, with how they are measured (`?playtest=1`, portal dashboard). From v2 on it needs at least one measure each for the first session, retry after a loss, and return (D1, D7). A stickiness line. Ties to the Stage 3 tests in [game-quality-framework.md](game-quality-framework.md). |
| 6.4 | **Status, risks and open questions** (added). States whether the doc is intent (pre-build) or as-built (retroactive), the date, the biggest design risks, and each open question with the test that would answer it. |

**Total:** 27 lines, 54 points at most (fewer with N/A); 29 lines and 58 points for a v2 doc. Seven ★ lines: 0.1, 1.1, 1.3, 3.1, 5.2, 6.1, 6.2.

### Criteria v2: stickiness (added 2026-11-30, #298)

The v1 criteria score whether a doc is complete and honest. They do not ask whether the game gives a player a reason to retry or to return. v2 adds lines 1.6 and 2.5, tightens 6.3, and adds an evidence rule.

- **Which docs.** A doc with `- **Criteria:** v2` in its header is scored on 29 lines. The existing docs (25 at 30 Nov 2026) are v1: the check script scores them on 27 lines and prints a warning that 1.6 and 2.5 are not scored. A v1 doc becomes v2 when its design is next re-scored; add the header line, the two sections and the two rows together. New game docs are v2.
- **Evidence rule.** The stickiness lines (1.2, 1.6, 2.5, 6.3) score 2 in a v2 doc only if the reason contains `player evidence:` followed by a real playtest or portal figure and its date. A bot run, a simulation or an argument caps the line at 1, however well written. "No player has played yet" is a valid 1, with the test that would settle it. This is the one place the honesty rule is stricter: a well-argued unknown scores 1, not 2.
- **Why a script cannot judge the rest.** The script checks structure and the evidence marker. Whether a loss is a fair near-miss, or a hook is real, is for the reviewer re-score (see Checking a doc).

## What changed from the original list

The original six headings are kept and every original question is covered. Additions, and why:

1. **0. Concept.** The hook, audience and differentiation were implied, never required. The hook check against live games already showed this is where weak ideas get caught.
2. **Numbers on every "does it specify" line.** A question a reader can answer "yes" to with one adjective is too weak. Each line now says what evidence counts (a number, a table, a wireframe).
3. **3.4 Input and devices.** A phone-first portfolio needs touch, orientation and safe-area behaviour written down, not assumed.
4. **5.4 Portal constraints.** Pause on blur, ad API, save data and iframe sizes decide whether a game is accepted, and they were nowhere in a design.
5. **6.3 Measurable success.** Ties each design to the playtest pass lines and the north star, so "did the design work?" has an answer.
6. **6.4 Status, risks, open questions.** Separates intent from as-built, which matters because 20 docs were written after the code.
7. **Scoring.** 0 to 2 per line, ★ must-haves and a pass line, so the check is repeatable and can be run by a script for the structure part and by a reviewer for the rest.
8. **Honesty rule.** A documented gap scores well. A hidden gap scores 0. This stops the scorecard rewarding flattery.

## Checking a doc

1. `node scripts/check-design-docs.mjs` (structure: file exists, all sections present, scorecard complete and arithmetic correct, pass line met, banned-word scan).
2. A reviewer (a person, or a second agent that did not write the doc) re-scores five lines picked at random. If any differs by 2, the whole scorecard is redone.
3. Re-run after any design change, and when a playtest contradicts the doc.
