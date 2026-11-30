# Code best practices

Written for: anyone (person or agent) writing or reviewing code in this repo. Started 30 Nov 2026 under #296. The measured state of the code against these rules is in [code-audit-2026-11-30.md](code-audit-2026-11-30.md); re-measure with `node scripts/audit/code-audit.mjs`.

## How to use this

- Each rule has an id (T1, A2 ...) so reviews, commits and the audit can point at it.
- **Check** says what enforces it today. `tsc` = `npm run typecheck`, `biome` = `npm run lint`, `conv` = `npm run lint:conventions`, `audit` = `scripts/audit/code-audit.mjs` (reports, does not fail), `review` = a person or agent reading the diff.
- **Ratchet, not rewrite.** Existing code that breaks a rule is listed in the audit. Do not fix it as a drive-by in an unrelated change. Do not make any count worse: new and changed code meets the rule, and the file you are editing should not get further over a limit than it was.
- A rule can be broken with a one-line comment saying why (`// why: ...`). No comment, no exception.
- Where a rule and a portal requirement conflict, the portal requirement wins (see `docs/portal-submission-checklist.md`).

## 1. TypeScript (T)

| Id | Rule | Check |
|---|---|---|
| T1 | `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `verbatimModuleSyntax` stay on in `tsconfig.base.json`. Never add `@ts-ignore`, `@ts-nocheck` or `any`. If a type is unknown, use `unknown` and narrow it. | tsc, biome |
| T2 | Avoid `!`. Prefer a guard (`if (!x) return`), `?? fallback`, or a loop that does not index. If an invariant makes `!` correct, say so in a comment on the first use in the file. Never use `!` on data that came from a save, a portal SDK, the network or `JSON.parse`. | audit, review |
| T3 | Avoid `as X` casts. Allowed: `as const`, `as unknown` at a boundary, and casts right after a runtime check. Parsing external data (saves, SDK payloads, JSON) goes through a validating function that returns the typed value, not a cast. | audit, review |
| T4 | Exported functions state their return type. Exported types describe the public shape; keep internals unexported. | audit |
| T5 | Use `import type` for type-only imports (Biome `useImportType`). | biome |
| T6 | No unused imports, variables or parameters. Delete dead code; git remembers it. Prefix a deliberately unused parameter with `_`. | biome |
| T7 | Use discriminated unions with a `kind`/`type` field for states and commands, and an exhaustive `switch` (`default: { const _exhaustive: never = x; }`, so adding a case breaks the build) instead of string flags and booleans that can disagree. | review |
| T8 | Name numbers. A constant such as `GRAVITY`, `SPAWN_MS` or `TILE_PX` with a unit in the name or comment, not `0.8` or `1600` in the middle of a function. Tuning values live in one data file per game so balance can change without reading logic. | review |

## 2. Architecture and layering (A)

| Id | Rule | Check |
|---|---|---|
| A1 | A game is split: `src/sim/` (rules, no PixiJS, no DOM, no clock, no `Math.random`), `src/play.ts` (scene: input, wiring, HUD), `src/render.ts` (drawing), `src/main.ts` (boot). Sim never imports from play, render, ui or main. | conv (random), audit (imports) |
| A2 | Sim functions are pure: state in, state out (or a method on a state object), time passed in as `dt`, randomness passed in as an `Rng`. This is what lets bots, property tests and replays work. | review |
| A3 | Games depend on packages only through the package name (`@bg/core`), never through a relative path into `packages/`, and never on another game. Shared code used by two games moves to a package after the second use, not before. | audit |
| A4 | Portal SDK names, URLs and calls exist only in `packages/portal`. Games talk to the `Portal` interface. | conv |
| A5 | One scene class per screen, extending `Scene`. A scene owns its display objects under `this.root` and releases everything else (listeners, timers, audio loops, tweens) in `exit()`. | review |
| A6 | Size limits: a file over 600 lines, a function over 80 lines or complexity over 25 is a split candidate. `update()` should read as a list of steps (`readInput`, `stepSim`, `applyEvents`, `updateHud`), each its own function or class. Data tables (levels, story text) are exempt from the file limit but live in `data/`. | audit |
| A7 | Functions take at most 5 parameters. Past that, pass an options object. Pure drawing primitives (x, y, w, h, colour, alpha, ...) are exempt. | audit |
| A8 | Constants and config the build needs (portal id, layout mode) come from `VITE_*` env at build time through `vite.shared.ts`, not from `location` or query strings in shipped code, except the documented test and debug flags. | review |

## 3. Determinism and time (D)

| Id | Rule | Check |
|---|---|---|
| D1 | Gameplay randomness uses `Rng` from `@bg/core`, seeded. `Math.random` is allowed only to pick a fresh seed in `play.ts`/`meta.ts`, and for cosmetic jitter in render/audio code. | conv (sim), review |
| D2 | The simulation steps at a fixed rate (`FixedStep`, 60 Hz). Never scale game rules by frame time. | review |
| D3 | Sim code never calls `Date.now()` or `performance.now()`. Wall-clock features (daily puzzle, offline earnings) take the time as an argument so tests can inject it. | review |
| D4 | A bug report or failing test must be reproducible from a seed and a list of inputs. Log the seed on a run's start (in the playtest log) so it is. | review |

## 4. Saves and storage (S)

| Id | Rule | Check |
|---|---|---|
| S1 | Saves go through `SafeStorage` (`game.storage`), never `localStorage` directly. It already survives blocked storage, bad JSON and the wrong basic type. | audit |
| S2 | After `portal.init()`, `main.ts` calls `game.useSaveBackend(portal.saveBackend())` before the first scene. Every game that can ship to a portal does this. | audit |
| S3 | A save is one object with a version number (`v`). Every older version keeps loading; a test holds a sample of each. | review |
| S4 | A loader validates every field it uses (type, finite number, range, known ids) and falls back per field. `SafeStorage.get` only checks the top-level kind; the loader does the rest. Never trust a nested field. | review, saves e2e |
| S5 | Never save inside the frame loop. Save on state changes that matter (level done, purchase) and on `visibilitychange` hidden. | review |

## 5. Resources and lifecycle (R)

| Id | Rule | Check |
|---|---|---|
| R1 | Every `addEventListener` on `window`, `document` or an element that outlives the scene has a matching `removeEventListener` in `exit()`. | audit |
| R2 | No `setInterval` in game code. Use the frame loop or a cancelled-on-exit `setTimeout`, and keep the handle so it can be cleared. A timer that hands back its own stop function is fine (`packages/core/src/music.ts`). | audit |
| R3 | Do not allocate in the per-frame path: no new arrays, closures or `Graphics` per frame when a reused one will do. Redraw a `Graphics` only when its state changed. Pool particles. | review, perf specs |
| R4 | Call `destroy()` on anything you created and removed (textures, `Graphics`, `Text`, filters). `SceneManager` destroys `root` with children; objects added elsewhere are yours. | review, soak spec |
| R5 | Audio starts only after a user gesture, stops on pause, ad and tab-hidden, and never throws if the context is blocked. Use `GameAudio`. | review, hook spec |
| R6 | Budgets: initial download under 5 MB, 60 fps on a mid-range phone and never below 30, fewer than about 150 awake physics bodies, AI decision under 1 ms. A new file over 300 KB needs a reason. | perf specs, `npm run assets` |

## 6. Errors and logging (E)

| Id | Rule | Check |
|---|---|---|
| E1 | A `catch` either handles the error or says in a comment why ignoring it is safe. No empty catch without a comment. | audit |
| E2 | Failures at a boundary (portal SDK, ads, storage, audio, fetch) never stop play. Fall back and carry on; log once with `console.warn`. | portal tests, review |
| E3 | No `console.log`, `debug` or `info` in shipped game code. `console.warn` and `console.error` are for real problems. Scripts may print, and a dev-only sink the game must opt into (`consoleSink`, the local portal) may log. | audit |
| E4 | Throw only for programmer errors (broken invariant at start-up). A player's input, a save file or an SDK can never cause a throw that reaches the frame loop. | review, monkey spec |
| E5 | Real-player errors and first-minute events go through `Analytics`; do not invent a second channel. | review |

## 7. Testing (Q)

| Id | Rule | Check |
|---|---|---|
| Q1 | Every file in `sim/` and every data module with logic has a test that imports it. A bug fix lands with the test that failed before it. | audit |
| Q2 | Tests are deterministic: seeded `Rng`, injected clock, no real timers, no network, no order dependence. A test that needs a time limit uses `interruptAfterTimeLimit` or a smaller case, not a bigger timeout. | review |
| Q3 | Balance claims have a test: a bot or persona must be able to finish the game, and difficulty must be ordered (hard beats easy). Use the game's `sim/bots.ts`. | review |
| Q4 | Sims with solvers, generators or economies get property tests (`fast-check`): invariants hold for random play. | review |
| Q5 | Saves: a test per supported old version plus garbage, empty and wrong-type input. | review |
| Q6 | Scenes (`play.ts`, `render.ts`) are tested in a browser, not Vitest: smoke, layout, autoplay and monkey specs in `e2e/`. A new game is added to the e2e matrix before it ships. | e2e |
| Q7 | Test names say the behaviour ("a refused placement changes nothing"), not the function. | review |
| Q8 | The pre-push hook (`verify --tier=0` on a clean checkout of HEAD, then `audit:gate`) passes. Run `--tier=1` before merging a game change and `--tier=2` before a portal upload. | pre-push hook |

## 8. Security and privacy (P)

| Id | Rule | Check |
|---|---|---|
| P1 | No `eval`, `new Function`, or `innerHTML` with anything that did not come from our own constants. Build DOM with `textContent` and `createElement`. | audit |
| P2 | No network request except the portal SDK through `packages/portal`. Portals reject builds that call out. | portal-bundles check |
| P3 | No secrets in git, in code or in `.env.<portal>` (public ids only). | review |
| P4 | Third-party dependencies: runtime dependencies stay minimal and pinned by the lockfile. `npm run audit:gate` (no high-severity advisory) passes before a push, and `npm audit --omit=dev` stays at zero. | pre-push hook |
| P5 | No personal data in analytics or logs. Player ids stay local. | review |

## 9. Scripts and tooling (X)

| Id | Rule | Check |
|---|---|---|
| X1 | A script has a header comment saying what it does and how to run it, exits non-zero on failure and zero on success, and has no side effects outside the repo and `test-results/`. | review |
| X2 | Logic in a script goes in a `*-lib.mjs` with a `*.test.mjs`, so the CLI file stays thin. | review |
| X3 | Scripts that change something outside the repo (uploads, accounts, GitHub) are dry-run by default and need a flag to act. | review |
| X4 | Windows first: use `node:path` and `fileURLToPath`, never hard-coded `/` or drive letters. Run Vitest and builds from PowerShell. | review |

## 10. Process (G)

| Id | Rule | Check |
|---|---|---|
| G1 | One ticket, one claim, one worktree (`scripts/session.mjs`). Commit messages reference the issue. | session script |
| G2 | A game has a design doc that passes `check-design-docs` before game code, and the doc is updated in the same commit as a design change. | script |
| G3 | Comments explain why, not what. A comment that restates the next line is deleted. A decision that took evidence (a number, a failed alternative) is recorded in the file or in `docs/`. | review |
| G4 | Lint is clean. Warnings are fixed, not left to accumulate; once the backlog is zero the gate runs `biome lint --error-on-warnings`. | biome |

## Enforcement plan

What is automatic, what is reported and what is not yet checked.

| Level | Rules | How |
|---|---|---|
| Fails the push today | T1 (tsc strictness; `any` is a Biome warning, so it does not fail), A1 and D1 (no `Math.random` in sim), A4 (no SDK outside `@bg/portal`), raw hex colours, changed tests, asset licences, high-severity `npm audit` | `verify --tier=0` and `audit:gate` |
| Warns but does not fail | T5, T6 and other Biome rules (29 warnings today) | `npm run lint` |
| Reported by `audit` | T2, T3, T4, A1 (imports), A3, A6, A7, R1, R2, E1, E3, P1, S1, S2, Q1 | run the script; numbers go in the audit doc |
| Review only | the rest | reviewer reads the diff against this page |

To turn a reported rule into a failing one, add it to `scripts/check-conventions.mjs` with a baseline file of current offenders, so only new offenders fail (see the audit's "Recommended next steps").
