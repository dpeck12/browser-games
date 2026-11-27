# <Game title> design doc

- **Folder:** `games/<folder>`
- **Doc type:** intent (written before building) | as-built (written from the code on <date>)
- **Last checked against the code:** <date>, commit <short hash>
- **Owner:** <name>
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

### 1.3 Choices and risk versus reward

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|

### 1.5 Challenge and variety

| Stage | What changes | Where defined |
|---|---|---|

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

| Measure | Pass line | How measured |
|---|---|---|

### 6.4 Status, risks and open questions

| Risk or question | Test that would answer it |
|---|---|

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`.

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
| 2.1 | | |
| 2.2 | | |
| 2.3 | | |
| 2.4 | | |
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
