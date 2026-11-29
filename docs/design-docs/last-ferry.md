# The Last Ferry design doc

- **Folder:** `games/last-ferry` (built 2026-11-29 as a playable vertical slice: the engine, 32 scene nodes, 8 endings, 20 notes and the full shell; 30 Nov update: the scene writing in 6.4 is done to 32 of the 40-node target)
- **Doc type:** intent (written before building, 2026-11-28)
- **Last checked against the code:** 2026-11-29, against the working tree of the first code commit ("The Last Ferry: playable vertical slice", #243; status log in `docs/games/last-ferry.md`). The numbers below that name a file were read from it; the rest are still starting values.
- **Owner:** Dan Peck
- **Related:** ticket #243 (parent #240). Replaces Wobble Wheels; retiring it is #246 and waits for a playable build. Status log `docs/games/last-ferry.md` will be created with the first code commit. Sister docs: [hearthwick.md](hearthwick.md) (#241) and [cinderdeck.md](cinderdeck.md) (#242), which this doc keeps apart on feel and shell.

> Rules: [design-doc-criteria.md](../design-doc-criteria.md). Numbers over adjectives. Every figure from the code names its file. "Not known yet" is a valid answer if it names the test that would settle it.

"The Last Ferry" is a working title and has not been checked on itch.io search. No real player has played this game; the first build exists (29 Nov 2026). Every number below is a **starting value** set before building, to be settled by the walker and the playtests in 6.3, unless it names a source file. The story text is a person's call: the outline here (passengers, endings, scene counts) is fixed by this doc, but the final wording goes on the board as `needs-human` for Dan to read and approve before release.

Three inputs are not final, and this doc says where each is assumed:

1. **Shared meta system (#249).** Method names (`recordPlay`, `daily`, `submitDaily`, `claimReward`, `rewardTotal`, `unlock`, `bump`, `setMax`, `share`, `streak`) are read from `packages/core/src/meta.ts` as it stands uncommitted on 2026-11-28. If #249 renames anything, section 2 is updated before code starts.
2. **`docs/portfolio-matrix.md` does not exist yet** (#255). Portfolio fit in 0.3 uses the genre list in ticket #240 and is rechecked when the matrix lands.
3. **Feel profile, shell variants and art direction (#248, #252, #253) are queued.** This game wants the DOM or text-first shell (variant 4 in #252). That shell is not built, so the game ships its own small DOM layer under `src/ui/` and moves to the shared one when #252 is Done.

## 0. Concept

- **Hook (one sentence, verb-led):** Work the last night ferry across a foggy river, choose what to say to five passengers and how to spend four measures of lamp oil, and watch trust and secrets decide which of eight endings you reach.
- **Audience and session:** Readers and interactive-fiction players who want a story that reacts to them, mostly on phone (portrait or landscape), also desktop, in a portal iframe or on itch.io. One crossing is 12 scenes and about 10 to 15 minutes. Replays are 8 to 12 minutes because known scenes can be skipped quickly. Played in short sessions, one crossing at a time.
- **Nearest live games and the difference:** From general knowledge, not from a portal search (no hook check exists for this game; [hook-check-2026-11-25.md](../research/hook-check-2026-11-25.md) covers only the second set).
  - *Twine and itch.io interactive fiction:* thousands of short branching stories, mostly a page of text with links and no game state shown. The Last Ferry shows its state (trust per passenger, lamp oil) and makes a resource decision every few scenes, so it plays as a game as well as a story.
  - *Choice-of-games style apps (for example the Choice of Games and Episode families):* long, paid or energy-gated. This is one 12-scene crossing, free, with no gating.
  - *Our own Wobble Wheels* (3D buggy, being replaced): no shared verb. The replacement is a different genre.
  - What this does differently: a hard length (one crossing), a visible state, a per-run resource (lamp oil), three optional timed choices, a daily crossing with a shuffled passenger list, and a count of choices not yet taken to pull a second playthrough. Whether that is enough to stand out: no evidence yet. Test: a hook check against the top 10 short interactive-fiction games on itch and CrazyGames before any scene is written (see 6.4).

## 1. Core loop and mechanics

### 1.1 The 30-second loop

One scene is the loop. A scene is longer than 30 s because it has to be read; the loop below is the repeatable unit.

| Step | What the player does | What they see and hear | Time | Reward |
|---|---|---|---|---|
| 1. Read | Reads 90 to 150 words as they appear | Text types in at 40 characters per second (tap to show it all); the backdrop and the speaking passenger's portrait change; low water and rope sounds | 15 to 40 s | New information, sometimes a clue note |
| 2. Look (optional) | Taps the lamp to spend 1 oil on "Look closer" (at most once per scene) | The lamp flares; one extra line and sometimes an extra choice appear; oil count drops by 1 | 3 s | A hidden fact or option |
| 3. Choose | Taps one of 2 or 3 choices (7 words or fewer each) | Chosen button holds for 0.2 s, the others fade | 3 to 10 s | None yet |
| 4. Consequence | Reads one line of reaction | A small trust change shows next to the passenger (a plus or minus 1 or 2 with an arrow icon), a short sound | 3 s | Trust change, note, flag |
| 5. Move on | Taps to continue | Cross-fade to the next scene over 0.4 s | 0.4 s | Next scene |

A scene takes 25 to 60 s; 12 scenes take 5 to 10 minutes of play, plus reading time for the longest scenes, which gives the 10 to 15 minute first play. Three scenes (the "rush" scenes, one per act at most) have an optional 8 s timer on the choice (1.4).

### 1.2 Why one loop is fun on its own

Intent: each scene gives a small piece of information and one decision with a visible price (a passenger's trust, or oil you will want in the fog). It is a good loop with no unlocks if a scene makes the player want the next one: that depends on writing, and a bot cannot judge writing. What can be checked is structure: that every choice leads somewhere different enough to matter. The walker (6.3) reports, for each choice, how many of the 8 endings stay reachable after it; a choice after which the reachable endings are the same as before is flagged as "no consequence" and must be fixed or cut. Evidence so far: the structural checks pass (`src/sim/story.test.ts`: every taken choice can still reach an ending, and every choice that is not a free fallback has an effect, a branch or an ending). There is no player evidence. Self-play is a poor test of a story you wrote. The test is 5 cold playtests, asking "did something you did earlier change what happened".

### 1.3 Choices and risk versus reward

- **What to say.** Each passenger has Trust from 0 to 5 (starts at 2). Honest, guarded and silent replies move it differently by passenger, so no reply is best for everyone.
- **When to spend oil.** The player starts with 4 measures of oil. "Look closer" costs 1. Each of the 3 fog scenes (acts 2 and 3) needs 1 oil to cross safely, or the ferry drifts (the Lamp Out ending branch). Spending oil on clues early risks the fog; saving it means missing facts that unlock better endings.
- **Whom to help.** Several scenes put two passengers' needs against each other (the cabin only fits one). Helping one lowers the other's Trust.
- **Timed or not.** The rush scenes can be timed (8 s). Three are in a normal crossing (Vesper at the rail, the leak in the hold, the knocking at the chart-room door), and the shoal scene is a fourth that only a drifting ferry meets. At the end of the timer the "say nothing" choice is taken, which is a real choice with its own result, not a penalty screen.
- **Best known strategy (a prediction, untested):** spend 1 oil early to learn what the ferry carries, keep 3 for the fog, and keep Trust at 3 or more with at least two passengers. That leads to the best of the 8 endings (Safe Harbour needs the quay, fewer than two drifts and two or more passengers at Trust 3 or more; `landing` in `src/data/scenes.ts`). It is not the only strategy because three other endings reward other priorities (the smuggler's cargo, the bailiff's list, the captain's chair), and one ending needs the opposite (staying behind). Test: the walker (6.3) records which choice sets reach each ending, and fails if any ending is reachable only by one exact path (too brittle); a random walker (10,000 crossings) fails if any ending is more than 40% of the runs. Both are in `src/sim/story.test.ts` and pass (numbers in 6.3).

### 1.4 Controls and game feel

| Parameter | Value | Source file |
|---|---|---|
| Choice input | Tap a button (at least 88 design units tall and full width), or press 1, 2 or 3 | `src/ui/choices.ts` (to be written) |
| Text reveal | 40 characters per second; a tap or Enter shows the rest at once; a setting makes it instant | `src/ui/text.ts` |
| Input to response | The chosen button highlights on the same frame as the tap | to be measured with the `?playtest=1` frame log |
| Mis-tap guard | A choice must be tapped twice within 1.5 s only when it is the destructive kind (marked with a red edge: hand over the list, throw the cargo); other choices act on one tap | `src/ui/choices.ts` |
| Timed choice | 8 s bar, default on; off in settings; at 0 the "say nothing" choice is taken; the bar pauses when the tab is hidden | `src/ui/timer.ts`, `src/data/scenes.ts` |
| Scene change | 0.4 s cross-fade; backdrop parallax shift of 8 units over the scene | `src/ui/stage.ts` |
| Trust indicator | A number and a bar per passenger, change shown for 1.2 s | `src/ui/hud.ts` |
| Keyboard | 1 to 3 choose; Space or Enter continues; L looks closer; Escape pauses | `src/ui/choices.ts` |
| Turn logic | The story engine is pure logic: given a state and a choice it returns the next state and events. Animation never changes an outcome | `src/sim/story.ts` |
| Hit-stop, shake, coyote time | None; no action game timing applies | not in code |

### 1.5 Challenge and variety

The "challenge" is information and resource pressure, not reflexes.

| Stage | What changes | Where defined |
|---|---|---|
| Act 1, Boarding (scenes 1 to 4) | Meet 3 to 5 passengers; first choice at about 10 s; one oil spent teaches Look closer; Trust starts at 2 | `src/data/scenes.ts` (to be written) |
| Act 2, Mid-river (scenes 5 to 8) | First fog scene (1 oil); first rush scene; the first secret is revealed or missed; passenger conflicts begin | `src/data/scenes.ts` |
| Act 3, The far bank (scenes 9 to 12) | Two fog scenes; second rush scene; the landing decision; the ending is chosen from state | `src/data/endings.ts` |
| Replay: later crossings | Unseen branches are counted on the title screen ("Roads not taken: 14 of 31 choices"); some lines change when a note has been found before | `src/data/scenes.ts` |
| Daily crossing | 3 of the 5 passengers board (seeded), one weather modifier is drawn (fog scenes 2 or 4; oil 3 or 5) | `src/data/daily.ts` |

Scenes are graph nodes with conditions (storylets), not a fixed tree: 32 scene nodes exist today (`src/data/scenes.ts`) and 12 are visited per crossing, chosen by state: most of the 12 slots have two to seven nodes that compete for them (the slot table is at the top of `scenes.ts`). The text is about 4,550 words including choices, reactions, the 8 endings and 20 notes (1,561 of them scene text, longest scene 69 words); the target of about 40 nodes and 7,500 words is not reached (6.4). What stops one path always working: endings read different state (Trust, oil, notes, flags), and the choice that lifts one passenger's Trust lowers another's.

## 2. Progression, retention and economy

### 2.1 Pacing and unlocks

| Time | What is available | What unlocked it |
|---|---|---|
| Minute 1 | Scenes 1 to 2: first choice at about 10 s; the lamp (Look closer) taught on scene 2 with one line | The first tap on Play |
| Minute 5 | Scene 5 or 6: the first fog scene, the first rush scene and the first note in the Journal | Playing through Act 1 and the oil choices made so far |
| Minute 15 | The first ending, the Journal (notes and endings), the daily crossing, "Roads not taken" | Finishing any crossing unlocks the Journal and the daily |

Nothing is locked behind waiting, and no scene is locked behind spending.

### 2.2 Playtime and replay

- **First session:** one crossing, 10 to 15 minutes, one ending of 8. An estimate, not measured.
- **Time to see everything:** 8 endings and 20 notes need about 6 to 10 crossings of 8 to 12 minutes, so about 1.5 to 2 hours (estimate; the walker gives the minimum number of crossings needed to see every choice).
- **Replay drivers:** 8 endings, 20 collectable notes, a count of unseen choices, the daily crossing (a new passenger list and weather each local day), a streak, and 10 achievements.
- **What changes on replay:** the same choices lead to the same results (no randomness in a normal crossing), so a replay is a deliberate change of plan, not a reroll. Only the daily is seeded.

### 2.3 Reward cadence

| Reward | Trigger | Interval |
|---|---|---|
| New information, consequence line | Every scene | Every 25 to 60 s |
| Trust change shown | A choice that moves it | About every 1 to 2 scenes |
| Clue note unlocked (`note-01` to `note-20`) | Look closer, or a revealing choice | About every 2 scenes, 6 to 9 per crossing |
| Act complete (a one-line title card) | End of scene 4, 8 and 12 | Every 4 scenes, about 3 to 5 minutes |
| Ending (`end-` plus name, 1 of 8) | The landing decision and state | Once per crossing, at 10 to 15 minutes |
| "Roads not taken" count falls | A first-time choice | Every crossing |
| Daily reward (paid as 1 extra lamp oil for the next crossing, max 2 held) | First `claimReward()` of the local day | Daily |
| Streak, grace day every 7 streak days (max 2 held) | `recordPlay()` on a new local day | Daily |
| Achievement | A counter reaches its target | See 2.4 |

Short rewards (consequences, notes) are balanced by a crossing-length goal (an ending) and a long goal (all 8 endings and 20 notes).

### 2.4 Monetisation

- **No purchases.** No shop and no real-money currency.
- **Lamp oil** is the in-run resource: 4 per crossing. The daily reward (the Meta defaults 10 + 2 per streak day, cap 50) is converted by the game into one extra oil for the next crossing, up to 2 held. Extra oil is a small margin, not a route to any ending, because every ending is reachable with 4 oil (checked by the walker). The extra-oil balance is the stat `oilBanked`, and used oil is the stat `oilSpent`, because `Meta` has no spend method (the same gap as in [hearthwick.md](hearthwick.md) 6.4).
- **Ads, if the portal runs them:** through `RunBreaks`, never by a direct portal call. None before the first ending, none during a crossing, and at most one break on the ending screen per 2 endings. No rewarded ads at launch: nothing in the design needs one.
- **Dark patterns avoided:** no timers on rewards, no expiry on notes or endings, no spoiler paywall, no penalty for a missed day beyond the streak (the shared meta rule).
- **Achievements (10, `src/meta.ts` to be written):** `endings` 1, 4 and 8; `notes` 10 and 20; `dailies` 7; `crossings` 10; `oilSpent` 30; `trustMax` 5 (set with `setMax`); `rushChoices` 20.

## 3. Onboarding and UX/UI

### 3.1 Time to fun

- Load to first input: 2 s or less on a mid phone (5 s budget; there is no game engine to load). First choice: 10 s or less after load. First reward (a consequence line and a trust change): 15 s or less.
- **What teaches the game (no wall of text):** scene 1 is 60 words and ends in a choice, so the first tap is the tutorial. Scene 2 shows the lamp with one 31-unit line ("Spend oil to look closer. You have 4."). The first rush scene shows its timer once with "Tap to choose before it runs out, or say nothing". Each hint is one line, shown once, and saved.

### 3.2 Screens and hierarchy

Screen list: title (Play or Continue, Daily, Journal, streak line, "Roads not taken" count, settings), scene (stage, text, choices, HUD), pause (Resume, Restart crossing, Home), ending (the ending title, what you did, notes found, daily result), Journal (endings and notes), settings (text size, reduced motion, timed choices on or off, instant text, mute). The shell is a DOM page (`div` and `button` elements), responsive to both orientations, with the layout below.

```
Scene screen, portrait phone (393 x 852 CSS px)
+------------------------+
| [II]   Act 2   Oil 3 [M]|
|------------------------|
|  [ backdrop + portrait ]|
|  (fog, ferry rail)      |
|------------------------|
| Maren   Trust ###..  +1 |
|                         |
|  The case is locked and |
|  she holds it like a    |
|  child. "Don't ask,"    |
|  she says.              |
|                         |
| [Lamp: look closer -1]  |
| [ Ask about the case ]  |
| [ Offer her your coat ] |
| [ Say nothing         ] |
+------------------------+
```

```
Ending screen
+--------------------------------------------------+
|  Ending 3 of 8: The Quiet Shore                  |
|  You stayed. The ferry crossed without you.      |
|                                                  |
|  Passengers ashore: 3    Notes this crossing: 7  |
|  Roads not taken: 14 of 31                       |
|  Streak 3 days    Daily: open                    |
|                                                  |
|  [Cross again] (primary)   [Daily]   [Journal]   |
+--------------------------------------------------+
```

In landscape the stage and portrait take the left 45% and the text and choices the right 55%, using the same elements. What the player must read, in priority order: (1) the scene text, (2) the choices, (3) the speaker and their trust change, (4) oil, (5) the act. The Journal and settings can be ignored mid-crossing. Text is at least 31 design units (about 18 CSS px on the page default scale) and choices are 88 units or taller, per [design-system.md](../design-system.md).

### 3.3 Accessibility

| Area | What is done | What is not done |
|---|---|---|
| Colour-blind | Trust is a number and a bar, never colour alone; destructive choices carry a text mark ("(final)") as well as a red edge; passengers have different silhouettes | Not yet checked with a simulator. Test: render the palette through deuteranopia and protanopia filters |
| Text size | Three text sizes in settings (100%, 125%, 150%); the layout reflows because it is a DOM page | No dyslexia-friendly font option at launch |
| Controls | Tap, keyboard (1 to 3) and screen reader (choices are `button` elements, the scene text is in an `aria-live` region); no precision input | No switch-device testing |
| Audio cues | Every sound has a text or visual twin; the game is fully playable muted | No captions needed (no speech) |
| Motion | Timed choices can be turned off, text can be instant, and the fog drift can be turned off; the default for reduced motion is the system setting, read once when the first save is made (`src/main.ts`) | Cross-fades are not built, so there is nothing else to turn off |

### 3.4 Input and devices

| Device | Input | Notes (orientation, safe area, iframe sizes) |
|---|---|---|
| Phone | Touch: tap choices; tap text to complete it | Portrait and landscape both supported (declared orientation "any", which the portal submission check must accept: see the ticket "PR5: declared orientation must match the game"). Safe-area insets used for notches. At 393 x 852 a choice button is full width and 56 CSS px tall |
| Desktop | Mouse and keyboard (1.4) | Text column capped at 640 CSS px so lines stay readable |
| Portal iframe | As desktop | Sizes to test: 960 x 540, 800 x 450, 640 x 360. At 640 x 360 the layout uses the landscape two-pane form, with scrolling text if three choices do not fit; the choices never scroll out of sight (they are pinned) |

## 4. Aesthetics, audio and presentation

### 4.1 Identity

Design brief ([design-system.md](../design-system.md) five choices, proposed, confirmed by #253): **setting** a night ferry in river fog, set one night after a flood closed the old bridge; **mood** calm (display font Patrick Hand, body and reading font Lora; the mood was eerie with Cinzel, but a light eerie theme fails the muted-text contrast check at every hue, 4.38 against 4.5 in `scripts/design/derive-theme.mjs`, so the portfolio check cannot pass; the eerie feel comes from the fog and the art); **mode** light (fog-white pages, ink figures); **energy** medium (low also failed the likeness check against the other light sea and ice games); **art direction** Ink sketch (#268, `docs/art-directions.md`): wobbling hand-drawn outlines, hatched shading and a pale wash, ink on fog-white paper, applied on 29 Nov 2026 (it was flat paper cut-out scenery before).

The tie between look and mechanic: the fog is the oil. As oil falls the backdrop fog deepens (opacity 0.1 per oil spent, to 0.4 at 0 oil) and the lamp's glow shrinks, so the resource reads without a number.

Palette (generated, `games/last-ferry/src/theme.ts`, brief in `scripts/design/briefs.mjs` with `hueShift -30`, `actionShift -150`, `art: "sketch"` and `bodyFont: "lora"`): fog background `#d2efee`, ink text `#031a1a`, pale blue wash buttons `#a8cff7` with ink labels, lamp accent `#733c1a`, river from the theme's water material. It passes `scripts/design/check-portfolio.mjs`.

Fonts: Patrick Hand 400 (23.4 KB) and Lora 500 (21.4 KB), 44.8 KB in total, under the 60 KB budget; Nunito is dropped, as `docs/art-directions.md` asked, and both licence texts are next to the files in `public/fonts/`. How the ink look is drawn: in the DOM, boxes and buttons have four unequal corner radii, a second fainter ring (the sketched-twice outline) and diagonal hatching along a button's lower edge (`src/ui/style.ts`); on the stage canvas every outline is a seeded wobbling stroke (`inkLine`, `inkLoop`, `src/ui/art.ts`, maths from `@bg/core/ink-math`), the sky and river are flat washes shaded with hatching instead of gradients, and the lamp's glow is three flat washes whose size still shows the oil. Layout, text sizes, tap targets and the story are unchanged.

Feel profile (for #248): calm moving to uneasy, untimed except the optional timed choices, session-based with long-form replay; music about 60 bpm, a low drone with water texture; sound character water, rope and bell. Fills the "calm untimed" and "long-form" targets in the ticket.

Visual critique (`node scripts/design/critique-shots.mjs last-ferry`, 29 Nov 2026, rubric in `docs/visual-quality-rubric.md`): hierarchy 2, depth 3, cohesion 3, thumbnail 1, total 9 of 12. Scored by the agent that drew the art, because no second agent was available. Screenshots and `critique.md` are kept in `test-results/critique/last-ferry/` (not committed). Phone-size check at 852 x 393 and 315 x 250 done; text 31 units or more and 88 unit buttons come from the unchanged type scale and `Button`.

### 4.2 Juice and audio

| Player action | Feedback (visual) | Feedback (audio) |
|---|---|---|
| Text appears | Typed reveal at 40 characters per second | Soft tick every 3 characters (off by default; setting) |
| Tap a choice | Button holds 0.2 s, others fade | Wooden tap |
| Trust up or down | Number and bar change, arrow icon for 1.2 s | Rising or falling two-note |
| Look closer | Lamp flares, backdrop brightens for 1 s, oil drops | Match strike and flame |
| New note | A paper corner folds in at the Journal icon | Page turn |
| Fog scene | Backdrop fog thickens, bell | Low bell |
| Timed choice running | Bar shrinks over 8 s | Quiet pulse in the last 3 s |
| Act title card | 1.5 s card | A single bell |
| Ending | The ferry lights a different colour per ending; 2 s hold on the title | One of 8 short phrases |

Audio sources and licences: effects are generated in code through `packages/core/src/audio.ts` and used through the pixi-free `audio-entry.ts`, the way Wobble Wheels used it, so no engine is loaded. Music uses the shared music system (`music.ts`, `music-presets.ts`); any recorded track picked by ear needs a line in the asset licence manifest and a person chooses it, so it goes on the board as `needs-human`. Loudness: effects at 60% of music-off level, music at 30% (starting values). Silent on purpose: the ending screen has no music for 2 s so the title lands.

### 4.3 Shareable moments

- The ending title card over the ferry lit in that ending's colour (a still image, 1280 x 720).
- The fog closing in as the lamp runs low (about 3 s).
- The daily result text from `meta.share({ title: "The Last Ferry", score, extra: ["Ending 3 of 8", "Notes 7"] })`: plain text, no tracking link, and no spoiler about which ending (the number of the ending only).
- Cover and preview video go in `release/itch-covers/` and `release/itch-gif-covers/` per the project notes.

## 5. Technical feasibility and scope

### 5.1 Engine and architecture

- **Renderer:** a DOM page for all text and buttons, over one full-page 2D canvas (`src/ui/art.ts`) that draws the backdrop (7 kinds) and the speaker's silhouette from theme colours, so there are no raster images. The canvas is not a game engine: it is a picture, redrawn about 30 times a second for the fog drift, and the shared display tests expect one canvas filling the page. A Pixi stage is not needed and would add weight and a fixed aspect ratio that suits a text game badly.
- **Core parts used:** `Rng` (`rng.ts`), `SafeStorage` (`storage.ts`) and `Meta` (`meta.ts`, #249), each through a new Pixi-free `exports` entry (`@bg/core/rng`, `/storage`, `/meta`), the pixi-free audio entry (`audio-entry.ts`: `GameAudio`, `MusicPlayer`), theme helpers, and the shared text shell from #252 (`@bg/core/shell`: `TextShell`, `mountTextShell`, `sessionSummary`), which this is the first game to use. Not used: the Pixi overlays (`teach.ts`, `end-panel.ts`, `hud.ts`, `mute-button.ts`, `pause-menu.ts`), because they draw in Pixi; the pause overlay, end screen, hint lines and mute button are DOM in `src/ui/app.ts`. Not used yet: `Analytics` and `simulate` (the walker and random walker in `src/sim/` cover the same ground).
- **Separation:** `src/sim/story.ts` is pure logic: state (scene id, Trust per passenger, oil, flags, notes, history of choice ids) plus a choice returns the next state. `src/data/scenes.ts` and `src/data/endings.ts` are data. `src/ui/` renders. A crossing is plain data, so it can be saved at every scene and replayed.
- **Determinism:** a normal crossing has no randomness. The daily uses `dailySeed("last-ferry", day)` from `meta.daily().seed` through `Rng` to pick which 3 passengers board and the weather. Same seed and same choices give the same crossing, which lets the walker check every path and makes the daily the same for everyone.
- **The walker:** a depth-first search over `(scene id, flags relevant to later conditions, oil, Trust band)` with state hashing. It checks that every scene is reachable, every choice has a target, no state has zero choices that is not an ending, all 8 endings are reachable, and the numbers in 1.3 and 6.3. It also holds one recorded golden path per ending, replayed as a test, which is the ticket's "a test walks every ending".

### 5.2 Performance budgets

| Budget | Target | Measured | Measured by |
|---|---|---|---|
| Load time | 5 s (aim: 2 s on a simulated low-end phone) | Not built yet | `node e2e/perf-report.mjs` and the display test |
| Frame rate | 60 fps during cross-fades on a mid phone | Not built yet | The display test frame-time log |
| Bundle size | 400 KB gzip total (an estimate; portal limits are checked in `docs/portal-status.md` before upload) | Script 99.7 KB raw, 32.6 KB gzip (one chunk, `vite build` output, 2026-11-29), plus 2 font files of 15 KB and 17 KB | `npm run perf:bundle` |
| Memory | Heap within 10% after 20 crossings in a soak | Not built yet | Soak spec (Test T8) |
| Walker run time | Under 30 s for the full state search | Not built yet | The walker test |

Only the bundle size is measured (from the build output); load time, frame rate, memory and the walker run time are not measured yet and are filled in from the display and soak tests. For comparison, Wobble Wheels measured 155 KB transferred and 1.6 s to the first drawn screen with an engine loaded ([wobble-wheels.md](wobble-wheels.md) 3.1 and 5.2).

### 5.3 Scope: in, cut, next

| Item | Status | Reason |
|---|---|---|
| Story engine, about 40 scenes, 5 passengers, 8 endings | In | The ticket's done condition; data, not code |
| State: Trust per passenger, lamp oil, notes and flags | In | The ticket asks for a state variable and a light mechanic |
| 3 optional timed choices | In | The "timed choice" option in the ticket; off-switch in settings |
| Journal (20 notes, 8 endings), "Roads not taken" count | In | Shared meta: `unlock`, `bump`, `setMax` |
| Daily crossing (seeded passenger list and weather), streak, daily reward | In | Shared meta |
| DOM shell, canvas backdrops (7 kinds) and portrait silhouettes (5, one expression each) | In | No engine, small bundle. Three expressions per passenger are Next |
| Walker and golden-path ending tests | In | The ticket's done condition |
| Settings: text size, timed choices, instant text, reduced motion, mute | In | 3.3 |
| Second story ("another ferry") | Next | Only after real players finish crossings |
| Translations | Next | The text is data, so it can be added later |
| Voice acting, branching art per ending | Cut | Cost for one person |
| Rewind or undo a choice | Cut | Endings need consequences; "Cross again" is quick |
| Real-money or ad-gated content | Cut, never | Not the design |
| Online leaderboards | Cut | Plain text share only |

### 5.4 Portal and platform constraints

| Concern | Behaviour |
|---|---|
| Pause on blur or ad | The text reveal and the timed-choice bar pause; music pauses; resumes on focus or when the ad ends. A timed choice never expires while the tab is hidden |
| Ad calls | Only through `RunBreaks` (2.4); none before the first ending |
| Saved data (keys, contents) | `SafeStorage` namespace `last-ferry`. Key `meta` (written by `Meta`, versioned `v: 1`). Key `crossing` (versioned: scene id, Trust, oil, flags, notes this crossing, choice history, seed, daily flag; written at every scene). Key `progress` (versioned: endings, notes, seen choices, oil banked, tutorial flags, settings). No personal data |
| Storage blocked | Play continues and nothing is saved; the title shows "Progress can't be saved in this browser". Save robustness is covered by Test T3 |
| Age rating | Teen: mild peril and some dark themes (a flood, a smuggler, a missing captain); no gore, no strong language, no chat, no user content, no purchases. Confirm the portal's own wording before submission |

## 6. Document quality

### 6.1 Glossary and exact names

- **Crossing:** one playthrough, 12 scenes. **Scene:** one screen of story text with 2 or 3 choices. **Act:** a group of 4 scenes. **Storylet:** a scene node with conditions on state, used to pick the next scene.
- **Trust:** 0 to 5 per passenger, start 2. **Lamp oil:** 4 per crossing, plus banked oil from the daily reward (max 2). **Look closer:** spend 1 oil on a scene for a hidden fact or option, once per scene. **Fog scene:** a scene that needs 1 oil to cross safely. **Rush scene:** a scene with an optional 8 s timer; at 0 the "say nothing" choice is taken.
- **Note:** a collectable clue (`note-01` to `note-20`). **Ending:** one of 8 (`end-safe-harbour`, `end-long-way-round`, `end-quiet-shore`, `end-lamp-out`, `end-bailiffs-count`, `end-free-passage`, `end-captains-chair`, `end-far-bank`). **Journal:** the list of endings and notes. **Roads not taken:** the count of choices never made.
- **Passengers (5):** Maren (a nurse with a locked case), Teodor (a bailiff with a list), Ilse (a child travelling alone), Obadiah (an old smuggler), Vesper (a stranger who knows your name). **The player:** the new deckhand. **Captain Hale:** the captain, missing at the start.
- **Daily:** the seeded crossing of the local day. **Day:** a local calendar day as `YYYY-MM-DD` (the `Meta` rule). **Streak, grace day:** as defined in `packages/core/src/meta.ts`.
- **Daily score:** 100 x the ending's value (1 to 5) + 20 x passengers ashore + 10 x notes this crossing, 700 at most.
- Units: design units where a size is given for the shared tokens; CSS px where stated; times in seconds.

### 6.2 Edge cases and failure states

| Situation | What happens |
|---|---|
| Player "loses" | There is no fail state: every crossing ends in one of 8 endings, some of them poor. The ending screen offers Cross again at once |
| Restart mid-run | Pause then Restart crossing discards that crossing's state; notes already found are kept (they are saved when found). Nothing else is lost |
| Tab hidden or ad playing | Text reveal, the timer and music pause; resume on return. A timed choice cannot expire in the background |
| Ad fails to load | The ending screen shows without a break; no message |
| Storage blocked or save corrupt | `SafeStorage` and `sanitise` in `meta.ts` fall back to fresh; a `crossing` record that fails its shape check or names an unknown scene id is dropped and the player starts a new crossing. A save from a newer version is ignored the same way |
| Resize or rotate | The layout switches between the portrait and landscape forms; the text position and the choices stay as they were, and a timed choice keeps its remaining time |
| Double tap or key mash | A choice is taken once: the buttons lock on the first tap until the next scene; a double tap on a destructive choice is the confirmation, not two choices. Pressing 1 to 3 during the reveal completes the text first |
| Soft-lock possible? | No: every scene has at least one choice that needs no oil, no Trust and no note ("say nothing" or an equivalent). The walker fails if any non-ending scene has no such choice |
| Oil at 0 in a fog scene | The lamp choice is greyed out ("no oil") and "Steer blind" is the way on; the ferry drifts. One drift is a late landing, two stop Safe Harbour, and steering blind in all three fog scenes goes to the Lamp Out scene (`adrift`): ring the bell (the Lamp Out ending) or burn the last oil and row for the shore (The Long Way Round). A defined path, not a dead end |
| Clock moved back | The meta rule: the streak does not change and no second reward is paid. The daily keeps its seed for the day it was set |
| Daily played twice | The best score is kept; the second attempt gives no second streak day or reward (`submitDaily` returns `first: false`) |
| All 8 endings and 20 notes found | The Journal shows complete; "Roads not taken" shows 0; replay continues to work |

### 6.3 Success measures

| Measure | Pass line | How measured |
|---|---|---|
| Every scene reachable | 100% | The walker in `src/sim/story.test.ts` |
| Every ending reachable | 8 of 8, each with a golden path that replays to it | Same |
| No dead ends | Every non-ending scene has a no-cost choice (6.2) | Same |
| Every choice has an effect | After it, the set of reachable endings or the state differs, or it is flagged and fixed | Same |
| No dominant strategy | No one set of choices reaches more than 40% of endings; no ending reachable by only one exact path | Same |
| Random walker | 10,000 random crossings reach at least 5 of the 8 endings; none exceeds 40% of runs | `simulate` in `sim-harness.ts` |
| Content lint | At most 160 words a scene, 3 choices, 7 words a choice label | `src/data/scenes.test.ts` |
| Time to first choice | 10 s or less after load | `?playtest=1` log, 5 cold players |
| First crossing finished | 4 of 5 cold players | Same |
| First play length | Median 10 to 15 minutes | Same |
| Second crossing | 3 of 5 start another | Same; then the portal dashboard |
| Choices felt | 4 of 5 say something they did earlier changed what happened | Ask after the session |
| Desk score on [game-quality-framework.md](../game-quality-framework.md) | 28 of 40 or more (the ticket's line) | Scored before submission |

Measured on 29 Nov 2026 (`src/sim/story.test.ts`, normal crossing, 4 oil): the walker visits about 63,000 states in about 3 seconds (re-measured 30 Nov with 32 nodes; its state key counts only the trust thresholds the story tests), reaches the 27 scenes a full boat can meet (the other 5 need a daily boarding list, which the daily test covers) and all 8 endings, finds no dead end, and every ending has more than one path. With 3, 5 and 6 oil there is no dead end either, and all 10 boarding lists of the daily play through at 3 and 5 oil. The random walker (seed 243, 10,000 crossings, 30% chance to look closer) ends (32 nodes, 30 Nov) in The Long Way Round 38%, The Quiet Shore 26%, Lamp Out 12%, Safe Harbour 8%, Free Passage 6%, Bailiff's Count 6%, The Captain's Chair 2%, The Far Bank 2%. To keep The Long Way Round under 40% the rowing choice in the Lamp Out scene now needs three trusting passengers, or it ends in Lamp Out. No ending is over 40%, but the random walker is a poor model of a player (it steers blind half the time), so these shares say nothing about real play. The display tests (hook, pause, smoke, layout, resize, iframe) pass in Chromium.

### 6.4 Status, risks and open questions

Status: intent, 2026-11-28; first playable build 2026-11-29. The engine, the walker tests, the page, the meta layer and the save are built; the scene writing reached 32 of about 40 nodes on 30 Nov (all three rush scenes written); what is left is about 8 more nodes and the human items: Dan's read of the story text, music chosen by ear, and 5 cold playtests. #249 landed, and section 2 matches it.

| Risk or question | Test that would answer it |
|---|---|
| Writing quality decides whether this works, and a bot cannot judge it | Dan reads and approves the text (`needs-human`); 5 cold playtests with the "something I did changed what happened" question |
| About 7,500 words and 40 scenes are the largest writing job in the portfolio. 32 nodes and 4,550 words are written; the walker (63,000 states, 3 s unloaded) still finds no dead end and all 8 endings | Add the last 8 nodes only if cold playtests say crossings feel alike; otherwise the 32 stand |
| Interactive fiction is a crowded, low-click genre on portals | Hook check on the top 10 short interactive-fiction games; the cover test at 315 x 250 |
| Reading a lot of text on a phone may lose players before the first ending | Log the scene on which sessions end; if more than 30% leave before scene 5, shorten the first scenes |
| The timed choices may stress some players | Playtest question; they are off-able and default can be flipped if more than 2 of 5 turn them off |
| `Meta` has no spend method, so oil uses `oilSpent` (a `Meta` stat) and `oilBanked` (`progress.ts`) | Built that way; switch if a spend method is added to `meta.ts` |
| #253 (art directions) is not signed off, and the DOM pause overlay is the game's own | The look comes from the generator and the art is code, so a restyle is a theme change; offer the DOM pause overlay to #252 when a second text game needs it |
| The portal declared-orientation check may reject "any" | Check the PR5 ticket and `scripts/portal-review/` before submission |
| Whether Wobble Wheels players are the same audience (decides how to retire it, #246) | Portal stats at retirement; not a design question |

### 6.5 What dropping Wobble Wheels teaches (the ticket asks for this)

From [wobble-wheels.md](wobble-wheels.md) and [performance.md](../performance.md), as of 2026-11-27:

- **The 3D engine was not the problem.** It measured 1.6 s to the first drawn screen and 155 KB transferred in the 25 Nov display test, and 190 KB gzip in the bundle report. It was thin on content: three courses, one buggy, nothing else unlocks (the doc calls it "a known gap"), no daily or random course, and a desk score of 24 of 40 (26 of 40 after the 26 Nov re-score). The lesson is about depth, not engine cost, and this game's design puts its effort into replay (8 endings, notes, daily) for that reason.
- **Real phone feel and frame rate with three.js were never measured.** It is the reason a second 3D game is not planned: there is no evidence either way. If a 3D game is wanted again, it starts with a phone frame-rate test before design.
- **Keep:** the pixi-free audio entry and the HTML-over-canvas approach, which this game reuses fully (a DOM page and `audio-entry.ts`). `docs/spec-3d-stunt.md` and the code stay in git history.
- **Check before retiring (#246):** whether any other game imports `three` or `cannon-es` (read the workspace `package.json` files), so unused dependencies can be removed; where Wobble Wheels is live or in review on each portal, and what Dan wants done there. Dropping it makes the portfolio fully 2D, which is a deliberate result to record in `docs/portfolio-matrix.md`.

## Scorecard

Scored against [design-doc-criteria.md](../design-doc-criteria.md). 0, 1, 2 or N/A (with reason). The `Score` column is read by `scripts/check-design-docs.mjs`. Self-scored by the writing agent before any review; a reviewer re-scores five lines.

| ID | Score | Reason (point at a sentence in this doc) |
|---|---|---|
| 0.1 | 2 | The hook names the verb (choose what to say) and the twist (lamp oil and trust decide 8 endings) |
| 0.2 | 2 | Audience, phone and desktop, portrait and landscape, 10 to 15 minute crossing, iframe and itch |
| 0.3 | 1 | Three named alternatives and the difference, but no hook check exists and the portfolio matrix is missing (stated) |
| 1.1 | 2 | The five-step scene table with times from 0.4 s to 40 s and the reward for each step |
| 1.2 | 1 | The reason and the structural walker check are written, but no evidence exists and writing quality cannot be bot-tested |
| 1.3 | 2 | Four named choices, a predicted best strategy, why it is not the only one, and the walker check for a dominant strategy |
| 1.4 | 2 | Input, reveal rate, timer, scene change, trust indicator, keyboard are numbers with files |
| 1.5 | 2 | Table of 5 stages with what changes, the storylet structure and what stops one path always winning |
| 2.1 | 2 | Minutes 1, 5 and 15 each name what is available and what unlocked it |
| 2.2 | 1 | First session, total time and replay drivers are quantified, but all are estimates with no data |
| 2.3 | 2 | 9 rewards with trigger and interval, short hits balanced against an ending and the full set |
| 2.4 | 2 | No purchases, oil rules, ad rules and the dark patterns avoided are all stated |
| 3.1 | 2 | 2 s load, 10 s to first choice, scene 1 as the tutorial, one line per new idea |
| 3.2 | 2 | Screen list, two ASCII wireframes, reading priority, text and tap target sizes |
| 3.3 | 2 | Text size, screen reader, keyboard, audio twins and motion options are specified, with what is not done listed |
| 3.4 | 2 | Three device rows with orientation, safe area, a pinned choice area, and the iframe sizes |
| 4.1 | 2 | Five brief choices, Ink sketch rules, the fog-equals-oil idea, fonts within budget, a passing visual critique and a feel profile |
| 4.2 | 1 | Nine actions with visual and audio feedback, but loudness values are starting values and the music is not chosen |
| 4.3 | 2 | Three moments, the share text call with no spoiler, and where the covers live |
| 5.1 | 2 | No engine and why, named core parts and the ones not used, the pure sim split, determinism and the walker |
| 5.2 | 1 | Targets are given, but every "Measured" cell is empty because nothing is built |
| 5.3 | 2 | 13 items in, cut or next, each with a reason, all buildable by one person |
| 5.4 | 2 | Pause, ads, save keys and contents, storage blocked and age rating each have a stated behaviour |
| 6.1 | 2 | Glossary with units, named passengers and endings; numbers throughout; no unexplained banned words |
| 6.2 | 2 | 11 failure situations with the intended behaviour, including soft-lock, oil at 0 and clock back |
| 6.3 | 2 | 13 pass lines with how each is measured |
| 6.4 | 2 | Status and date, 9 risks each with the test that answers it, plus 6.5 on Wobble Wheels as the ticket asks |

**Re-scored 29 Nov 2026 after the first build:** no line changes. 1.2 stays 1 (structure is tested, no player evidence), 2.2 stays 1 (no timings), 4.2 stays 1 (loudness untuned, music not chosen), 5.2 stays 1 (only the bundle is measured). 0.3 stays 1 (no hook check yet).

**Total:** 49 of 54 (91%). **Result:** pass. **Gaps to close:** 0.3 (run the hook check; recheck against `docs/portfolio-matrix.md`), 1.2 (the walker results and cold playtests), 2.2 (cold-playtest timings), 4.2 (pick the music preset and set loudness by ear), 5.2 (measure every budget on the first build).
