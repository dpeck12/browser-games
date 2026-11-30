# <Game title> design doc

- **Folder:** `games/<folder>`
- **Doc type:** intent (written before building) | as-built (written from the code on <date>)
- **Last checked against the code:** <date>, commit <short hash>
- **Owner:** <name>
- **Criteria:** v2
- **Related:** status log [docs/games/<folder>.md](../games/<folder>.md)

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

## 0. Concept

- **Hook (one sentence, verb-led):**
- **Audience and session:** who, phone or desktop, session length, where it is played.
- **Nearest live games and the difference:** (2 or 3, with the one thing this does differently)

## 1. Core loop and mechanics

### 1.1 The 30-second loop

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|

### 1.2 Why one loop is fun on its own

(Say why, and the test. A bot or an argument is not player evidence: write `player evidence:` with the playtest and date, or "none yet" and the test that would settle it.)

### 1.3 Choices and risk versus reward

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|

### 1.6 Loss to retry

What a loss feels like and how fast the player is back in. Fill in:

| Measure | Value | How measured |
|---|---|---|
| Seconds from loss to playing again | <s> (taps: <n>) | |
| Near-miss share of losses (lost with the goal within <x>% of done) | <pct> | bot runs at <skill levels> |
| Losses that feel unfair (cause not visible to the player) | | list them |
| What the loss screen shows (what went wrong, what to try, progress kept) | | |

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | | |
| Minute 5 | | |
| Minute 15 | | |

### 2.2 Playtime and replay

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|

### 2.4 Monetisation

### 2.5 Why come back

The pull to return tomorrow, as a number you can track.

| Question | Answer |
|---|---|
| What is left unfinished or waiting when a player leaves (streak, daily, next unlock, record to beat)? | |
| What brings them back on day 1, day 7? Name the hook, not "good game". | |
| Targets: D1 return, D7 return, sessions per player per day | D1 <pct>, D7 <pct>, <n> |
| How tracked (portal dashboard, saved data, playtest log), and what cannot be measured yet | |
| Anything here that pressures the player (streak loss, timers)? Why it is fair | |

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: <s>. First reward: <s>.
- What teaches the game (no wall of text):

### 3.2 Screens and hierarchy

Screen list: title, play, pause, end of run, and any others.

```
Play screen wireframe (ASCII)
```

```
End-of-run screen wireframe (ASCII)
```

What the player must read, in priority order:

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | | |
| Text size | | |
| Controls | | |
| Audio cues | | |
| Motion | | |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief (setting, mood, mode, energy):

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|

Audio sources and licences:

### 4.3 Shareable moments

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s | | |
| Frame rate | | | |
| Bundle size | | | |

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | |
| Ad calls | |
| Saved data (keys, contents) | |
| Storage blocked | |
| Age rating | |

## 6. Document quality

### 6.1 Glossary and exact names

(Terms, entity names and units used in this doc, so nobody has to guess.)

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player loses | |
| Restart mid-run | |
| Tab hidden or ad playing | |
| Ad fails to load | |
| Storage blocked or save corrupt | |
| Resize or rotate | |
| Double tap or key mash | |
| Soft-lock possible? | |

### 6.3 Success measures

Include at least one measure from each: first session, retry after a loss, and return (D1, D7). Say who measures it (`?playtest=1`, portal dashboard).

| Measure | Pass line | How measured |
|---|---|---|

### 6.4 Status, risks and open questions

| Risk or question | Test that would answer it |
|---|---|

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`. Stickiness lines (1.2, 1.6, 2.5, 6.3) score 2 only with a reason containing `player evidence:` (a real playtest or portal figure, with date). Bot results and arguments cap at 1.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | | |
| 0.2 | | |
| 0.3 | | |
| 1.1 | | |
| 1.2 | | |
| 1.3 | | |
| 1.4 | | |
| 1.5 | | |
| 1.6 | | |
| 2.1 | | |
| 2.2 | | |
| 2.3 | | |
| 2.4 | | |
| 2.5 | | |
| 3.1 | | |
| 3.2 | | |
| 3.3 | | |
| 3.4 | | |
| 4.1 | | |
| 4.2 | | |
| 4.3 | | |
| 5.1 | | |
| 5.2 | | |
| 5.3 | | |
| 5.4 | | |
| 6.1 | | |
| 6.2 | | |
| 6.3 | | |
| 6.4 | | |

**Total:** <n> of <max> (<pct>%). **Result:** pass | fail. **Gaps to close:** (list the 0s and 1s and what would lift them)
