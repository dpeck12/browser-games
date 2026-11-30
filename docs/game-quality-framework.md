# Game quality framework: is this worth submitting?

Written 2026-11-25 after CrazyGames rejected Ringhop on "overall quality" with no detail. Use it before every portal submission, and score each game honestly. A "No" at a gate means don't submit yet.

## Where it comes from

No portal publishes a scored rubric. What exists:

| Source | What it gives | Mandatory? |
|---|---|---|
| [CrazyGames quality guidelines](https://docs.crazygames.com/requirements/quality/) | Qualitative list (onboarding, clear goals, responsiveness, no boring repetition, audio, art consistency) | "Not mandatory but strongly recommended"; list is non-exhaustive |
| [CrazyGames gameplay requirements](https://docs.crazygames.com/requirements/gameplay/) | Readable at fixed iframe sizes, English, no cross-promo, PEGI-12, land in gameplay within 1 click | Mandatory |
| CrazyGames Basic Launch metrics (our notes: [research/crazygames.md](research/crazygames.md)) | Playtime 10+ min, D1 return 10 to 15% "strong", 80%+ start-play conversion, thumbnail CTR top 20% (from 23 Nov 2026) | Decides Full Launch |
| [Poki blog: what makes a high-quality browser game](https://poki.com/blog/what-makes-high-quality-browser-game) | Instant play, short-session loop, visual cohesion, originality, big readable UI. Poki's own data: a 40 MB build had a 29.5 s median load and 50% play conversion; a 6 MB build had 3.7 s and 72% | Editorial, not rules |
| [Poki developer requirements](https://developers.poki.com/guide/requirements-quality) (read in full 30 Nov 2026; sdk.poki.com redirects here) | Hard requirements (16:9, incognito, no external requests, no branding, ad-blocker safe), SDK event order, ESC/space pause, skippable cutscenes, reward button rules, privacy policy, 10 s load line | Mandatory; QA checks them before going live |
| [Meta Instant Games game performance](https://developers.facebook.com/documentation/games/build/game-performance) | The most concrete numbers: first bundle under 5 MB (ideal 3 MB), playable in 5 s on 3G, memory 100 to 200 MB by device tier, 60 fps target with a 30 fps floor, no allocation in `update()`, audio bitrates | Platform advice, not our portals. We use it as the technical budget |
| [Abratabia web game QA checklist](https://www.abratabia.com/game-testing/qa-checklist.php) | Browser matrix with real iOS and Android, 60 s fps capture of the heaviest scene, heap growth over 15 min, save then close the tab then reopen, stuck input after interruptions, deploy and rollback steps, Pass/Fail triage | Single vendor blog; thresholds are directional |
| [Playgama testing guide](https://playgama.com/blog/uncategorized/comprehensive-guide-to-testing-methods-for-html5-games/) | Test types by phase, security (local storage tampering, exposed assets), accessibility, tools (Lighthouse, Puppeteer, PixelMatch) | Partly promotional |
| [web.dev Slow Roads](https://web.dev/slow-roads/) | 16.7 ms frame budget, object pooling, WebP halved the bundle, fps analytics from real players. Only 52% of players held 55 fps or more | Case study of one game |
| Retention benchmarks ([PocketGamer.biz 2016](https://www.pocketgamer.biz/considering-retention/), [GameAnalytics 2018 data](https://gameanalytics.com/blog/key-lessons-boost-game-retention/)) | D1 about 40%, D7 15 to 20%, D28 6 to 10%. Use D28, not D30 | **Mobile apps, old.** Web D1 runs lower, so use CrazyGames' 10 to 15% D1 as our line |
| [Facebook Instant Games quality guidelines](https://developers.facebook.com/documentation/games/launch/reviews/quality-guidelines) | The only formal pass/fail table: no crashes, load under 30 s, no placeholders or debug tools, English, honest titles. Plus a 14-item self-review (play 10 min, test on three device types, give it to someone who has never played) | Table is mandatory, recommendations are not |
| [GamePush testing checklist](https://docs.gamepush.com/tutorials/game-testing-checklist/) | Cross-portal technical and UX list (browsers, device sizes, pause on blur, popups closable, ad rules, audio) | Aggregated third-party list |
| Apple App Store 4.2 "Minimum Functionality" | Rejects thin or web-wrapper apps. Evidence is forum posts only; I did not read Apple's current text | Relevant only if we wrap for iOS |

Not researched: Google Play and Steam. Add them if we go there.

**Takeaway:** CrazyGames' real bar is the Basic Launch numbers. A manual QA pass (bugs, clones, content) comes first, and "quality" is the catch-all reason. So the framework below is built around those numbers.

## How to score

Three stages. Don't skip ahead.

### Stage 1: Hard gates (all must be Yes)

Fail any one and you stop. These are the things portals reject outright.

- [ ] No crashes, soft-locks or console errors in a 10-minute play (Facebook, CrazyGames QA)
- [ ] Loads in under 5 s on a normal connection; never over 30 s (Facebook, Poki)
- [ ] Playable in the first click or tap, no gate screens (CrazyGames: max 1 click)
- [ ] Readable at all CrazyGames iframe sizes (907x510 up to 1920x1080, mobile 800x450)
- [ ] Works on touch and keyboard/mouse as claimed; portrait or landscape handled
- [ ] English text, no placeholders, no debug tools, title and cover match the game
- [ ] Original: not a clone or asset flip of a named game; name not a bare genre word
- [ ] PEGI-12 safe, not kid-targeted
- [ ] Pauses on blur or ad, audio stops when hidden, ad failure never blocks play
- [ ] Portal's own checklist passes ([crazygames](crazygames-checklist.md), [poki](poki-checklist.md), etc.)
- [ ] Web technical budgets in Stage 1b are met, or each miss is written down with a reason
- [ ] Portal SDK events fire in the right order (see 1b); no event during an ad

### Stage 1b: Web technical budgets

Added 30 Nov 2026 from the web game QA research. "Enforced by" was checked against the repo on 30 Nov 2026. **Manual** means nothing in the repo checks it, so a person must tick it. **Gap** means we should automate it (ticket needed).

| Budget or rule | Line | Source | Enforced by |
|---|---|---|---|
| Time to interactive under 5 s on 4G with 4x CPU slowdown; never over 30 s | 5 s / 30 s | Facebook, CrazyGames, Poki | `e2e/perf.spec.ts` (T2/T3 e2e) |
| Gzip bytes the 5 s rule allows on a 4 Mbit/s link | about 918 KB | this framework | `npm run perf:bundle` (`scripts/bundle-size.mjs`, tier 3) |
| Initial download, portal cap | 50 MB (20 MB to qualify for the CrazyGames mobile homepage); Meta advises 3 to 5 MB | CrazyGames, Meta | Partly: the 918 KB budget is stricter. Total size and the 1,500 file limit are **Manual** |
| Total size and file count | 250 MB and 1,500 files (CrazyGames); itch.io 500 MB and 1,000 files | CrazyGames, itch | **Manual** |
| Time to gameplay for externally hosted files | 20 s | CrazyGames | **Manual** |
| Frame rate | 60 fps target, 30 fps floor on a mid-range phone | Meta, Abratabia | Title screen only: median frame under 4x CPU in `perf.spec.ts`. **Gap:** nothing measures the heaviest scene |
| Physics identical at 60, 144 and 240 Hz | no drift beyond one step | CrazyGames | `scripts/frame-rate.test.ts` (tier 3) covers the fixed step and Orbit Arcade's command buffer. **Gap:** other games' own physics not run at 144 Hz |
| Heap growth over 15 min of play | flag above 20%; memory under 100 MB low-end, 200 MB high-end | Abratabia, Meta | **Gap:** nothing runs a long session or reads the heap |
| No per-frame allocation in the update loop | pooled objects, no GC spikes | Meta, web.dev | **Manual** (check with the DevTools memory profile) |
| Poki SDK events in order | no two identical in a row; `gameplayStart` on first input, not on load; `gameplayStop` on any pause, menu, level end or cutscene; none during ads; `commercialBreak` only when returning from a pause | Poki | **Gap:** `@bg/portal` calls them (listed in the Poki checklist) but no test checks the order with a mock SDK |
| Pause on tab hide, resume by button; audio silent while hidden or during an ad | | GamePush, Poki | **Manual** (see the phone playtest checklist) |
| iOS audio resumes after a call or backgrounding: `audioContext.resume()` inside a touch or click, not just on `visibilitychange` | | CrazyGames | **Manual**. Games call `resume()`, but nothing tests an interruption |
| Storage works in incognito (try/catch around `localStorage`) | | Poki | `e2e/saves.spec.ts` covers failing and corrupt storage |
| Save, close the tab, reopen: state restored | | Abratabia, Poki | `saves.spec.ts` covers bad data; **Manual** for a real close and reopen |
| No external requests (fonts, CDN libraries, analytics) | | Poki | **Gap:** no test fails on a non-local request |
| No custom fullscreen button; no outgoing links or other portals' branding | | CrazyGames, Poki | **Manual** |
| Mobile control scheme chosen from the portal's device info, not `ontouchstart` or `maxTouchPoints` | | CrazyGames | Clean today (no use in `games/` or `packages/`); **Manual** for new games |
| Keys that adapt to the keyboard layout (`event.code`, so AZERTY works) and avoid Escape and Ctrl/Cmd+W | | CrazyGames | **Manual** |
| Readable at devicePixelRatio 1 in the portal iframe sizes (CrazyGames 907x510, 800x450 mobile; Poki 640x360, 836x470, 1031x580) | | CrazyGames, Poki | `e2e/iframe.spec.ts` and `layout.spec.ts`. **Gap:** Poki's three scale sizes are not in the device list |
| Zero console errors and no `window.onerror` in a 10 min play, in Chrome, Firefox and Safari | | Facebook, Abratabia | `smoke.spec.ts` on Chromium. **Manual** for Firefox and real Safari |
| Reduced motion, readable contrast, buttons large enough, no key-only action | | Playgama (WCAG) | **Manual**; not a portal gate, so it never blocks a submission. Score it in the notes |
| In-game privacy policy link when the game links out or uses analytics (hosted URL, not a Google Doc) | | Poki | **Manual** |

Anything marked **Gap** is a candidate for `scripts/verify.mjs`. Until it is automated, record the check and its date in the game's doc under `docs/games/`.

### Stage 2: Quality score (0 to 2 per line, max 40)

0 = missing or poor, 1 = acceptable, 2 = clearly good. Base each score on evidence (a playtest note, a recording, a number), not opinion.

**A. First minute (the CrazyGames and Poki "conversion" signal)**
1. Player understands the goal without reading text
2. First interaction produces a satisfying response in under 3 s
3. Controls are obvious and consistent (shown by overlay or gesture, skippable)
4. First run is winnable-ish and short; second run feels better than first

**B. Core loop and depth (the playtime and retention signal)**
5. One-more-go pull: players restart without being asked
6. Visible progress across runs (unlocks, best score, meta layer, new content by minute 5)
7. Difficulty curve has a ramp, not a wall; novice and expert both have a reason to continue
8. Enough variety that minute 10 differs from minute 2
9. No boring repetitive tasks (CrazyGames wording)
10. Real depth or a "twist" a player could describe in one sentence

**C. Feel and polish**
11. Juice: hit feedback, particles, screen shake, sound on every action
12. Visual quality: scored 0 to 3 on hierarchy, depth, cohesion and thumbnail read, pass at 8 of 12 with no 0, from screenshots at three sizes ([visual-quality-rubric.md](visual-quality-rubric.md); how to get there: [design-system.md](design-system.md), [art-rules.md](art-rules.md), [new-game-checklist.md](new-game-checklist.md))
13. Audio: consistent levels, music and SFX toggles, not too loud
14. Frame rate steady at 60 Hz and at 144 Hz (physics identical)
15. Big tap targets, nothing hidden by safe areas

**D. Differentiation and portal fit**
16. A distinct hook versus the top 10 in its category (check the live list)
17. Thumbnail would stand out at small size; covers exist in 1x1, 2x3, 16x9 plus preview videos
18. Fits the portal's audience (CrazyGames: English-speaking, session around 30 min)
19. Monetisation is non-intrusive: rewarded ads optional, no forced ads at start
20. Could be updated (new content, modes) after launch; portals reward "Updated"

### Stage 3: Evidence (cheap tests before submitting)

Scores in Stage 2 are guesses until these are done. Record the result in the game's doc under `docs/games/`.

| Test | Pass line | Maps to |
|---|---|---|
| Cold playtest: 5 people who have never seen it, no instructions, silent recording | 4 of 5 start playing without help; 3 of 5 play a second run | Conversion, D1 |
| Median total session time across those testers | 8 min or more (portal target is 10+) | Playtime |
| Time to first fun moment | Under 10 s | Conversion |
| Phone test on a real device (portrait and landscape) | No layout break, no accidental scroll or zoom | Gate |
| Bot or persona harness (we have one for Ringhop) | Novice median first run is 20 to 30 s **and** total plays per sitting would reach 10 min | Playtime |
| Itch.io or GamePix soft launch | Track plays, average session (itch analytics) for 7 days; use as a real signal | Playtime, CTR |
| Thumbnail test: show covers to 5 people at 150 px wide, ask which they'd click | Ours is picked at least once vs. 4 competitors | CTR |
| Real device matrix: Chrome desktop, Firefox desktop, Safari macOS, Chrome Android, Safari iOS. Play the whole first run on each, console open | No crash, no console error, no layout break. Note any Firefox WebGL or Safari audio difference | Gate, Stage 1b |
| Low-end hardware: a real phone under about 100 USD, or 4x to 6x CPU throttle, plus Slow 3G | Playable, 30 fps or more, no stuck load | Stage 1b frame rate |
| 15 min soak, then check the heap (DevTools memory) | Heap grows by less than 20%; no slowdown | Stage 1b memory |
| Interruption: lock the phone, take a call, background the tab, return | No stuck input, audio resumes after a tap, game paused until resume | Stage 1b audio |
| Save round trip: play, close the tab, reopen | Progress restored | Gate |
| Embed test: the game inside a cross-origin iframe on a real phone, with an ad blocker on | Plays; no scroll bleed to the parent page; no "ad blocked" message | Poki, CrazyGames |
| Stage 1b "Manual" rows ticked with a date | All ticked | Gate |

## Decision

- **Under 24 of 40, or any hard gate fails:** don't submit. Fix, re-score.
- **24 to 31:** submit to lenient portals only (itch.io, GameMonetize, GamePix, Y8). Treat as a data-gathering launch.
- **32 or more, and Stage 3 passes:** submit to CrazyGames and Poki.

### Triage when a check fails

Added 30 Nov 2026 (from the Abratabia checklist). Mark each failed line before applying the rule above:

- **Critical** (a hard gate, a crash, a lost save, a stuck load): blocks the release.
- **Major** (a Stage 1b row, a broken control on one device, an audio bug): fix before submitting to CrazyGames or Poki. A lenient portal may take the build if the miss is written down.
- **Minor** (cosmetic, one-device oddity): ship with a note in the game's doc and a ticket only if it recurs.

### Portal-specific rules

Each portal's checklist has its own pass/fail lines. The ones the Poki and CrazyGames pages add (30 Nov 2026) are in [poki-checklist.md](poki-checklist.md) and [crazygames-checklist.md](crazygames-checklist.md).

- CrazyGames lets you resubmit a failed game only as a "significantly improved" new game. So never submit there on the strength of a score under 32. A weak first submission costs the one shot.
- Poki's default deal is web-exclusive (see [README](README.md)), so decide about Poki **before** any other portal.

## Release and monitoring

Added 30 Nov 2026. The framework above decides whether to submit. These cover what happens after.

- [ ] **Error reporting.** **Gap:** there is no `window.onerror`, `unhandledrejection` or crash reporting in any game, so a crash on a portal is invisible to us. Add one small reporter in `@bg/core` (portal analytics, or Sentry if its use is approved) before the next submission. Send the game, build hash, browser, device class and fps tier. No personal data.
- [ ] **Real-player fps analytics.** Slow Roads found that only 52% of players held 55 fps. We only test on emulated low-end hardware. Sample median frame time per device class from live play and compare it with `perf.spec.ts`.
- [ ] **Staged rollout.** Playtest internally, then with a small group, then submit to one portal, then the rest. Merge Dock's first-launch bounce (#263) is an example of why: 68 of 99 launches never played.
- [ ] **Rollback.** Keep the previous zip for every platform (see [merge-dock-versions.md](merge-dock-versions.md)) and write down how to put it back. For hosted builds, keep versioned asset names with long cache headers and short cache on the HTML.
- [ ] **Cache and compression** on hosted builds: gzip or Brotli, versioned file names. Time a cold-cache load.
- [ ] **Retention is read against the right baseline.** Compare web D1 with CrazyGames' 10 to 15%, not the mobile 40%. Report D28, not D30. Record the actual numbers next to the score so the rubric can be recalibrated (step 4 below).
- [ ] **Security basics** only where a game has online features: a leaderboard, accounts or purchases. Check that `localStorage` edits can't award paid items, and that no server secret ships in the bundle. Not relevant to offline games.

## Reality check on Ringhop (derived from ROADMAP numbers, not a fresh test)

Roadmap says the novice median first run is 26 s, average 46 s, expert 58 s, and the bot caps at 75 s. At about 46 s per run, a 10-minute session needs roughly 13 restarts. That leans entirely on lines 5 to 8 (one-more-go pull, progress, variety), and the prototype was "not hand-tuned". That fits CrazyGames' "overall quality" reason. A scored pass before resubmitting would show which lines to fix. I have **not** scored it yet.

## How to use this

1. Copy the Stage 2 list into the game's `docs/games/<name>.md` and score it.
2. Run Stage 3 tests, record results with dates.
3. Apply the decision rule. Note the portal and result in `ROADMAP.md`.
4. After each portal outcome (CrazyGames metrics, itch analytics), compare against the score and adjust the weights. Over time this becomes our own calibrated rubric.
