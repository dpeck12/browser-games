# Testing strategy: audit and revamp plan

Written for: Dan (and any agent working in this repo) deciding what to build next in game testing. Audit date 26 Nov 2026. Baseline measured the same day.

## Status (29 Nov 2026)

The plan below was written on 26 Nov. This table says what exists now, checked against git and the code on 29 Nov. Run commands are in the README ("Local checks").

| Piece | Ticket | State | Where |
|---|---|---|---|
| `npm run verify` with tiers T0 to T3, `isolate: false`, `vitest --changed`, one summary file | #199, #208 | Done | `scripts/verify.mjs` (c926920), `vitest.config.ts`, `test-results/summary.md` |
| Pre-push gate (tier 0 plus `npm audit`) | #217 | Done; hook fixed 29 Nov | simple-git-hooks in `package.json`; `verify.mjs` now starts children from an upper-case-drive path, which is what stopped Vitest double-loading under Git Bash |
| Monkey spec, saves spec, autoplay harness, soak | #200, #201, #202, #206 | Done | `e2e/monkey|saves|autoplay|soak.spec.ts`, `e2e/bot.ts`, `playwright.long.config.ts` (f4b1d23); `npm run test:monkey` and so on |
| Portal SDK fakes | #203 | Done | `packages/portal/src/sdk-fakes.ts` and test |
| Coverage report and under-70% list | #204 | Done | `npm run coverage`, `scripts/coverage-report.mjs` |
| Property tests (fast-check) | #205 | Done 29 Nov | `games/{light-puzzle,block-spin,tidal-merge,territory}/src/sim/*.property.test.ts` |
| `npm run new-game` | #207 | Done 29 Nov | `scripts/new-game.mjs` |
| `npm run package` | #209 | Done 29 Nov | `scripts/package.mjs`, `scripts/zip-lib.mjs` |
| Asset licence manifest and command | #212 | Done 29 Nov | `docs/asset-manifest.json`, `npm run assets`, generated `docs/asset-licences.md` |
| Build target review | #219 | Decided 29 Nov: keep es2022 | below |
| Asset optimisation | #221 | Report done, no safe change to make | below |

### What the scaffold proves

`npm run new-game -- zz-scaffold-test "ZZ Scaffold Test"` was run on 29 Nov and the game it wrote was checked, then removed. It typechecked, passed Biome and the conventions check, passed its own 5 unit tests, built, and passed in Chromium: smoke, hook, pause, layout (phone set), autoplay with the bot driving to a game over and a retry, and all 7 save-robustness modes. `scripts/new-game.test.mjs` keeps the cheap parts of that in the suite.

### Property tests: what they check

- **Beam Blend (light-puzzle):** a generated level is solvable, its par is the proved minimum and the solution replays to solved; any run of legal moves keeps pieces on free floor, one to a cell, never changes the board it started from, and fixed pieces never move; every offered move is legal and a turn twice is the identity; `solved` agrees with every lantern lit.
- **Block Spin:** a quarter turn keeps every cell and four are the identity; cells are conserved through random play (cells placed minus 8 per cleared row); score never drops; the tray stays three; the game ends exactly when nothing fits; a refused placement changes nothing.
- **Tidal Merge:** score never falls, the tide stays in range, every piece is a real tier at a finite position inside the walls, pieces never outnumber drops minus merges, same seed and drops give the same game.
- **Isle Rivals (territory):** troops are never negative or fractional, squads stay on their bridge, combat only destroys troops (the total never grows faster than the towns can grow it), a refused send changes nothing, time never runs back, a finished match never changes, a match always ends by the time limit.
- Run counts are small and bounded by `interruptAfterTimeLimit`, not by a long test timeout, so a loaded machine checks fewer cases instead of failing.

### Flaky tests

- `games/light-puzzle/src/daily.test.ts` solved the whole daily pool in one test with a hard-coded 120 s timeout. It is now one test per pool entry, so each search has the suite's normal timeout to itself and one slow search cannot fail the rest.
- `packages/core/src/playtest.test.ts` is deterministic (the clock is injected) and passes in 14 s alone. The failure that blocked pushes on 28 Nov was the Git Bash double-load (every suite fails there; this was just the first one listed), not timing. No change to the test was needed; the hook fix removes the cause.
- The remaining load sensitivity is in the Playwright specs: on a machine at 100% CPU the layout spec took 57 s against its 60 s timeout and some saves tests took 2 minutes. They pass alone. Several sessions running Playwright at once also share `test-results/artifacts`, which corrupts trace zips ("End of central directory record signature not found"): give a run its own `--output <dir>`.

### Build target (#219)

Kept at `es2022`. Evidence (Ringhop, 29 Nov 2026, same source, `vite build --target`): es2022 893,688 bytes, esnext 893,688 bytes (identical), es2020 900,016 bytes (0.7% bigger). Vite only lowers syntax, and the games use nothing newer than ES2022, so a newer target changes nothing and an older one costs size. The syntax floor is top-level await in each `main.ts` (ES2022: Chrome 89, Safari 15, Firefox 89), which is the oldest browser the games already need. The portal checklists in `docs/` ask only that the game works in current Chrome, Edge, Firefox and Safari (CrazyGames, GameDistribution) and name no minimum version, so no portal requirement forces a lower or higher target. Revisit only if a portal names a minimum browser or Vite or PixiJS is upgraded (the comment in `vite.shared.ts` points here).

### Asset optimisation (#221)

`npm run assets -- --sizes` (29 Nov): 157 shipped files, 3.5 MB in all. By kind: audio 1.4 MB, data 1.3 MB, fonts 0.85 MB. No images ship in any `public/` folder (art is drawn in code), so there is nothing to convert to WebP or AVIF. Two files are over 300 KB: Merge Dock `music.ogg` (1.1 MB, stereo 96 kbps, 101 s) and Letterfall `words.txt` (1.07 MB, the filtered ENABLE list, which a zip compresses well). No change was made: shrinking the music (mono or 64 kbps would save roughly 40%) changes how it sounds and nobody can listen to it here, and the word list belongs to the Letterfall session. The report stays as a gate: any new file over 300 KB shows up in the list. Fonts are already woff2 subsets of 10 to 25 KB each.

## Where we are (26 Nov baseline)

| Layer | What exists | Baseline |
|---|---|---|
| Unit and sim (Vitest) | 118 files, 20 games plus 4 packages, sims kept separate from rendering | 1,074 pass, 2 skipped, 171 s |
| Bots and personas | Real bots or personas in 11 of 20 games (abyss-serpent, hold-still, idle-colony, merge-dock, moonlit-fang, orbit-arcade, perfect-drop, ring-defense, sprout-empire, tidal-merge, wobble-wheels) | Used for difficulty curves and pacing |
| Display tests (Playwright) | Smoke, hook, layout, resize, iframe, teach, music, playtest, visual, perf specs over a device matrix | All 20 games clean on tap size, safe area, off-screen; text size tracked in `e2e/known-issues.ts` |
| Real players | Playtest log kit (`?playtest=1`), phone checklist | Slowest, so kept to a minimum |
| CI | None (removed 26 Nov to save minutes) | Everything runs locally |

The foundations are good. The weak spots are below.

## Gaps, in order of how much risk they leave

1. **No real-browser play-through.** The e2e suite proves a game loads, lays out and starts. Nothing opens the built game, plays it to a game-over or win screen through the real UI, and checks the result. Sim bots test the logic, not the wiring (input, scene changes, save, end screen, retry). Bugs like the stray line (#61, #79) and footer overprint (#78) lived exactly in that gap.
2. **9 of 20 games have no bot at all** (blast-chain, block-spin, demolition, light-puzzle, one-touch, ragdoll-duel, stunt-builder, territory, wet-paint). Their balance and "can it be finished" are unverified by machine.
3. **No fuzz or monkey testing.** Random taps, drags, keys, blur/focus, rapid pause, resize and double-tap are never thrown at a game. This is the cheapest way to find crashes and stuck states.
4. **No save-data testing.** Corrupt, old-version or missing localStorage, and storage that throws, are untested per game. A bad save on a returning player is a permanent crash.
5. **No soak or leak test.** Nobody plays 10 minutes (the portal playtime target) and watches heap, DOM nodes and frame time drift.
6. **Portal SDK behaviour is not simulated.** Ad start/finish/fail, pause and resume calls, and no-SDK fallback are covered only by heuristics (#24).
7. **No coverage numbers.** `@vitest/coverage-v8` is not installed, so we cannot see which sim code no test touches.
8. **No single entry point or tiers.** Tests are a pile of npm scripts. Without CI, nothing says "run this before committing" versus "run this before a release". The unit suite is also slower than needed: Vitest itself reports about 26 s saved with `isolate: false`.
9. **Accessibility basics unchecked**, such as colour contrast of text on its background and reduced-motion handling.

## Proposed structure: four tiers

| Tier | When | Contents | Budget |
|---|---|---|---|
| T0 Fast | Every change | typecheck, Vitest for changed games only, one smoke per changed game | under 30 s |
| T1 Commit | Before commit or merge | full Vitest, smoke + hook + teach across all games on 2 devices | under 5 min |
| T2 Release | Before a portal upload | full display matrix, play-through, monkey, save-corruption, portal-bundle check | under 25 min |
| T3 Nightly or on request | Rarely | soak, perf under throttle, visual baselines, WebKit | any |

One command, `npm run verify -- --tier=1`, runs a tier and writes a single summary to `test-results/summary.md`.

## The new pieces

### A. Autoplay harness (biggest win)
Extend the `window.__bg` hook with a small, per-game `autoplay` contract: `bg.autoplay.step()` returns what to press next from the game's sim bot, or the game exposes `bg.state()` (score, phase, lives). A Playwright spec then loads the real build, taps Play, lets the bot drive real input events, and asserts: reached game-over or win within N seconds, score changed, retry works, nothing logged to the console, save was written. This reuses the bots that already exist; for the 9 games without one, a **generic monkey bot** (below) is the fallback.

### B. Monkey and fuzz spec
Seeded random input (tap, drag, key, multi-touch, rapid double tap, blur, resize, orientation) for 60 s per game. Fails on a page error, an unhandled rejection, a frozen render loop, or a canvas gone blank. The seed is printed so any failure replays exactly.

### C. Save robustness spec
Per game: start with (a) no storage, (b) storage that throws, (c) garbage JSON, (d) a save with fields missing, (e) a save from an older schema. The game must still reach the title screen and play. This can run mostly in Vitest against `packages/core/src/storage.ts` plus a Playwright pass for the real games.

### D. Portal SDK fake
A mock of the CrazyGames, Poki, GamePix and Y8 SDK surfaces driven by the test: ad success, ad error, ad never returns, tab hidden during an ad. Assert gameplay pauses, audio mutes, and the game recovers. This also unblocks the "real ad shown result" work in #24.

### E. Soak spec (T3)
Autoplay for 10 minutes. Sample JS heap, DOM node count and frame time every 10 s. Fail if the heap grows past a set slope or frame time degrades.

### F. Coverage and mutation, used sparingly
Add `@vitest/coverage-v8`, publish a per-game coverage table, and treat sims under 70% as a to-do list. Run mutation testing (Stryker) only on the two or three economy sims where a wrong constant costs money-feel, not everywhere.

### G. Speed and ergonomics
Set `isolate: false` for the sim packages (about 26 s), add `vitest --changed`, add a `verify` script with tiers, and a failure summary that lists the failing game, device and first error line.

### H. Property tests for sims
Add `fast-check` to games with solvers or generators (light-puzzle, block-spin, tidal-merge, territory). Properties: generated levels are solvable, a move never breaks board invariants, the economy never goes negative or NaN.

## Honest limits

Automation will not tell us whether a game is fun, whether touch latency feels right, or how iOS Safari and a real GPU behave. Those stay with the phone checklist and real players, which is what `avoid-human-testing` asks for: keep them to the smallest list possible. Anything above that proves "works" rather than "feels good".

## Suggested order

1. G (speed, tiers, `verify`): quick, makes everything else easier to run.
2. B (monkey) and C (save robustness): cheap, generic across all 20 games, likely to find real bugs straight away.
3. A (autoplay) starting with the 11 games that have bots.
4. D (portal SDK fake), then F (coverage), then H, E.
