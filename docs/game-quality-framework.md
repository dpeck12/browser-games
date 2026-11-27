# Game quality framework: is this worth submitting?

Written 2026-11-25 after CrazyGames rejected Ringhop on "overall quality" with no detail. Use it before every portal submission, and score each game honestly. A "No" at a gate means don't submit yet.

## Where it comes from

No portal publishes a scored rubric. What exists:

| Source | What it gives | Mandatory? |
|---|---|---|
| [CrazyGames quality guidelines](https://docs.crazygames.com/requirements/quality/) | Qualitative list (onboarding, clear goals, responsiveness, no boring repetition, audio, art consistency) | "Not mandatory but strongly recommended"; list is non-exhaustive |
| [CrazyGames gameplay requirements](https://docs.crazygames.com/requirements/gameplay/) | Readable at fixed iframe sizes, English, no cross-promo, PEGI-12, land in gameplay within 1 click | Mandatory |
| CrazyGames Basic Launch metrics (our notes: [research/crazygames.md](research/crazygames.md)) | Playtime 10+ min, D1 return 10 to 15% "strong", 80%+ start-play conversion, thumbnail CTR top 20% (from 23 Nov 2026) | Decides Full Launch |
| [Poki blog: what makes a high-quality browser game](https://poki.com/blog/what-makes-high-quality-browser-game) | Instant play, short-session loop, visual cohesion, originality, big readable UI | Editorial, not rules. Poki's own guidelines page redirected and wasn't read |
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

## Decision

- **Under 24 of 40, or any hard gate fails:** don't submit. Fix, re-score.
- **24 to 31:** submit to lenient portals only (itch.io, GameMonetize, GamePix, Y8). Treat as a data-gathering launch.
- **32 or more, and Stage 3 passes:** submit to CrazyGames and Poki.
- CrazyGames lets you resubmit a failed game only as a "significantly improved" new game. So never submit there on the strength of a score under 32. A weak first submission costs the one shot.
- Poki's default deal is web-exclusive (see [README](README.md)), so decide about Poki **before** any other portal.

## Reality check on Ringhop (derived from ROADMAP numbers, not a fresh test)

Roadmap says the novice median first run is 26 s, average 46 s, expert 58 s, and the bot caps at 75 s. At about 46 s per run, a 10-minute session needs roughly 13 restarts. That leans entirely on lines 5 to 8 (one-more-go pull, progress, variety), and the prototype was "not hand-tuned". That fits CrazyGames' "overall quality" reason. A scored pass before resubmitting would show which lines to fix. I have **not** scored it yet.

## How to use this

1. Copy the Stage 2 list into the game's `docs/games/<name>.md` and score it.
2. Run Stage 3 tests, record results with dates.
3. Apply the decision rule. Note the portal and result in `ROADMAP.md`.
4. After each portal outcome (CrazyGames metrics, itch analytics), compare against the score and adjust the weights. Over time this becomes our own calibrated rubric.
