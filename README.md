# browser-games

Small browser games on one shared TypeScript codebase, built for web game portals (Poki, CrazyGames, itch.io and others). One person can build, test and package all of them from this repo.

**Status at a glance (25 Nov 2026):** typecheck, the full test suite (43 files) and `npm run build` all pass. Every game is a playable prototype; none has been hand-tuned on a real phone yet. For what is live where, and what to do next, read [docs/ROADMAP.md](docs/ROADMAP.md).

## Play online

These five games are published and load in the browser (links checked 26 Nov 2026). All are free ($0 or donate) on [itch.io](https://dpeck12.itch.io).

| Game | Play | Also on |
|---|---|---|
| Ringhop | [dpeck12.itch.io/ringhop](https://dpeck12.itch.io/ringhop) | |
| Beam Blend | [dpeck12.itch.io/beam-blend](https://dpeck12.itch.io/beam-blend) | |
| Merge Dock | [dpeck12.itch.io/merge-dock](https://dpeck12.itch.io/merge-dock) | [Game Jolt](https://gamejolt.com/games/merge-dock/1122751) |
| Ring Keep | [dpeck12.itch.io/ring-keep](https://dpeck12.itch.io/ring-keep) | |
| Pebble Colony | [dpeck12.itch.io/pebble-colony](https://dpeck12.itch.io/pebble-colony) | |

The other games are built but not published yet.

## The games

Titles are placeholders; check each name is free before release.

### First set: Poki

| Working title | Folder | Kind of game |
|---|---|---|
| Floppy Knights | [games/ragdoll-duel](games/ragdoll-duel) | Ragdoll physics duels vs a hand-written AI |
| Scrapyard Climb | [games/stunt-builder](games/stunt-builder) | Build-a-car physics stunt driving |
| Gust | [games/one-touch](games/one-touch) | One-touch physics platformer (submitted to Poki 24 Nov) |
| Isle Rivals | [games/territory](games/territory) | Territory-conquest strategy vs adaptive AI |
| Topple Crew | [games/demolition](games/demolition) | Physics demolition puzzles |

### Second set: CrazyGames, itch.io and other portals

| Working title | Folder | Kind of game |
|---|---|---|
| Ringhop | [games/orbit-arcade](games/orbit-arcade) | One-screen arcade score attack |
| Beam Blend | [games/light-puzzle](games/light-puzzle) | Light-routing puzzle |
| Merge Dock | [games/merge-dock](games/merge-dock) | Merge puzzle with orders and a tide |
| Ring Keep | [games/ring-defense](games/ring-defense) | Tower defence on a rotating ring |
| Pebble Colony | [games/idle-colony](games/idle-colony) | Idle colony builder |

Folder names are older than the titles (for example Ringhop is `orbit-arcade`). The folder is what `npm run dev:<folder>` uses.

### Third set: itch.io only (plan: [docs/plan-itch-third-set.md](docs/plan-itch-third-set.md))

| Working title | Folder | Kind of game |
|---|---|---|
| Perfect Drop | [games/perfect-drop](games/perfect-drop) | One-tap timing block stacker |
| Wet Paint | [games/wet-paint](games/wet-paint) | Paint-every-tile puzzle, solver-checked levels |
| Moonlit Fang | [games/moonlit-fang](games/moonlit-fang) | One-button rooftop auto-runner |
| Sprout Empire | [games/sprout-empire](games/sprout-empire) | Cozy idle farm with prestige |
| Abyss Serpent | [games/abyss-serpent](games/abyss-serpent) | Grid roguelike snake |

### 3D experiment

| Working title | Folder | Kind of game |
|---|---|---|
| Wobble Wheels | [games/wobble-wheels](games/wobble-wheels) | 3D side-view stunt buggy. The only game on Three.js and cannon-es; it uses `@bg/portal` but not `@bg/core`. Spec: [docs/spec-3d-stunt.md](docs/spec-3d-stunt.md) |

Per-game design notes live in [docs/games/](docs/games/) (first and second sets only so far).

## Quick start

Requires Node (the current LTS is the safe choice) and npm.

```sh
npm install
npm run dev:one-touch      # dev server for any game: npm run dev:<folder>
npm run typecheck          # tsc over every package and game, plus the Node-side config
npm test                   # vitest, every package and game (about 50 s)
npm run build              # production build of every game into games/<folder>/dist
```

There is no CI: the GitHub Actions workflows were removed on 26 Nov 2026 to stay within the free minutes. Run these locally before you push or release: `npm run typecheck`, `npm test`, `npm run build`, `node scripts/check-portal-bundles.mjs`, `node scripts/design/check-portfolio.mjs`, `node scripts/design/check-source.mjs`, `npm run perf:bundle -- --fail` and `npm run test:display`.

Display tests ([docs/display-testing.md](docs/display-testing.md)) open every built game in a real browser at phone, tablet, desktop and portal-iframe sizes and check layout, tap targets, rotation and load time:

```sh
npm run build:display      # default (non-portal) build of every game into games/<folder>/dist-display
npm run test:display       # Playwright, Chromium (about 9 minutes with a GPU); GAMES=<folder> and DEVICES=phone narrow it
```

Useful extras:

- Add `?autopilot` to a game's dev URL to watch its bot play (games that have a bot).
- Some tests print balance reports when an env var is set, for example `MAP_REPORT=1 npx vitest run games/ring-defense/src/map.test.ts` or `LEVEL_REPORT=1` for Beam Blend. Details are in each game's doc.
- `ITCH_API_KEY=... node scripts/itch-stats.mjs` prints lifetime views, downloads and purchases for the itch.io account (read-only). Set `ITCH_LOG=<file>` to append a dated CSV row per game.
- `node scripts/portal-stats.mjs` collects every platform into one CSV (`stats-log.csv`, local). itch.io (with `ITCH_API_KEY`) and Game Jolt (public API) are automatic. Newgrounds, CrazyGames, GamePix, Y8, Playgama, Kongregate and Poki only show stats behind a login, so read the dashboard and record it with `--set platform=y8 game="Merge Dock" plays=40 status="In review"` or `--import file.json`. The report lists the last manual reading per platform. Platform and game IDs live in `scripts/portal-stats.config.json`. Tests: `node --test scripts/portal-stats.test.mjs`. Add `--dry-run` to skip writing the log.

### Portal builds

Each game builds for one portal at a time. `VITE_PORTAL` is set from the game's `.env.<portal>` file, so a bundle contains only its own portal driver and SDK address.

```sh
npm run build:poki -w games/one-touch
npm run build:itch -w games/orbit-arcade
# also: build:crazygames, build:gamedistribution, build:y8, build:gamemonetize, build:gamepix
```

Which games have which portal scripts:

| Games | Portal scripts |
|---|---|
| First set | `build:poki` |
| Second set | `build:crazygames`, `build:gamedistribution`, `build:itch`, `build:y8`, `build:gamemonetize`, `build:gamepix` |
| Wobble Wheels | all seven |
| Third set | `build:itch` only |

**One command packages a game:** `npm run package -- <game> <portal>` (for example `npm run package -- merge-dock gamepix`; `npm run package -- --list` shows each game's portals). It builds in the portal's mode, checks the build (no test hook, relative paths, `index.html` at the top) and writes `release/<game>-<portal>-<commit>.zip` with forward-slash paths. The commit in the name is HEAD, so it refuses when `games/<game>`, `packages/` or the shared build config have uncommitted changes (commit first; `--allow-dirty` gives a `-dirty` zip that is not for upload). For Merge Dock, update `docs/merge-dock-versions.md` after the upload. By hand, it is the same thing: zip the **contents** of `dist/` (with `index.html` at the top) into `release/` (git-ignored) with forward-slash paths; see the Windows notes below. Pre-upload checklists: [Poki](docs/poki-checklist.md), [CrazyGames](docs/crazygames-checklist.md), [GameDistribution](docs/gamedistribution-checklist.md), [GameMonetize](docs/gamemonetize-checklist.md), [itch.io](docs/itch-checklist.md).

> **About the `.env.<portal>` files.** They are tracked in git: each holds only `VITE_PORTAL` and public portal game IDs, never secrets. A game with no `.env.<portal>` file falls back to the local stub driver, so a missing file gives a build that looks fine but has no portal code. Plain `.env` and `.env.local` stay git-ignored; put anything secret there.

### Local checks (no CI)

Run from PowerShell.

- `npm run verify -- --tier=0` (fast: typecheck, Biome lint, conventions, tests for changed files), `--tier=1` (before commit: full tests, design checks), `--tier=2` (before an upload: portal bundles, layout specs), `--tier=3` (adds frame rates and bundle size). Add `--keep-going` to run past a failure. A summary lands in `test-results/summary.md`.
- `npm run lint`: Biome (correctness rules, no formatter). `npm run lint:conventions`: no `Math.random` in sim code, no portal SDK outside `@bg/portal`, no raw hex.
- `npm run coverage`: line coverage per game and package, with a to-do list of files under 70%, in `test-results/coverage/coverage.md`.
- Pre-push hook (simple-git-hooks, installed by `npm install`): runs tier 0 and `npm audit --audit-level=high`. Skip once with `SKIP_SIMPLE_GIT_HOOKS=1 git push` or `git push --no-verify`. The hook runs under Git Bash; `scripts/verify.mjs` starts every step from an upper-case-drive path (`C:\...`), so Vitest no longer loads twice there (see Windows notes). Push from PowerShell all the same.
- `npm run assets`: every file a game ships in `public/` must match a licence rule in `docs/asset-manifest.json` (author, licence, where it was checked), and fonts need their OFL text beside them; part of tier 0. `-- --sizes` prints sizes per game and kind and the biggest files; `-- --write` regenerates `docs/asset-licences.md`.
- `npm run test:scripts`: Node tests for the scripts (`scripts/*.test.mjs`): zip writer, `package`, `new-game`, `assets`, dashboards. Part of tier 1.
- Long browser specs (need `npm run build:display` first; narrow with `GAMES=a,b`): `npm run test:monkey` (seeded random input, 60 s a game, `MONKEY_SEED=n` replays), `test:saves` (bad or missing storage), `test:autoplay` (a bot plays the real build to a game over and retries), `test:soak` (10 minutes, heap, DOM nodes and frame time). Property tests (fast-check) sit beside the sims as `*.property.test.ts` and run with the normal suite. Plan and status: [docs/testing-strategy.md](docs/testing-strategy.md).

### Meta layer (reasons to come back)

`packages/core/src/meta.ts` gives any game a daily challenge (date seed), a day streak with earned grace days, a daily reward, a collection, achievements driven by counters, a short result history and a share-result string. It is pure logic (no Pixi), saves through `SafeStorage` in one versioned record, survives blocked or garbage storage, and takes an injectable clock. Games opt in per feature.

```ts
import { Meta } from "@bg/core";
const meta = new Meta({ gameId: "my-game", storage: game.storage, achievements: [{ id: "ten", title: "Ten wins", stat: "wins", target: 10 }] });
const { seed, done } = meta.daily();           // same seed for everyone today
meta.submitDaily(score);                       // counts as playing today, goes in the history
meta.bump("wins");                             // returns achievements it unlocked
meta.streak();                                 // { count, best, grace, status: "at-risk" | "protected" | ... }
meta.share({ title: "My Game", score });       // plain text to copy
```

Rules: no fake timers, no expiry on anything earned, only the streak count resets, and a streak is protected by grace days earned by playing (one per 7 days, max 2). Reference integration: `games/perfect-drop/src/meta.ts`. Tests: `packages/core/src/meta.test.ts`.

### Windows notes

- Run tests from PowerShell or a `C:/...` path. Git Bash's `/c/...` path makes Vitest load twice and every suite fails with "Cannot read properties of undefined (reading 'config')". This, not a broken toolchain, was the cause of the earlier "tests can't run" note. The real cause (found 29 Nov 2026): Git Bash starts Node with a lower-case drive letter (`c:\...`), and Vitest then sees `c:\` and `C:\` as two different paths. `npm run verify` now normalises this for everything it starts, so the pre-push hook works from Git Bash; a bare `npx vitest` typed in Git Bash still needs `cd C:/Users/...` first.
- If a build fails with `EPERM ... dist\assets`, a process (a shell or `vite preview`) was started inside that `dist` folder and is locking it. Close it and rebuild.
- Zips with forward-slash paths only. PowerShell 5.1's `Compress-Archive` writes `assets\file.js`, which some servers unpack wrongly.

## Repo layout

```
packages/
  core/      Game bootstrap (PixiJS), scenes, input, fixed timestep, seeded RNG, safe save data, audio, juice, analytics
  portal/    One interface over portal SDKs (Poki, CrazyGames, GameDistribution, itch.io, Y8, GameMonetize, GamePix, local stub) with QA rules enforced
  physics/   planck (Box2D) world wrapper, units, debug renderer
  ai/        Tiny neural-net inference and an Opponent with difficulty dials (runs on device)
games/       One Vite app per game (see tables above)
scripts/     Small Node tools (itch.io stats)
training/    Offline Python training for AI opponents (not started)
docs/        Plans, research, architecture, portal checklists, per-game notes, ROADMAP
release/     Packaged zips for upload (git-ignored)
```

Shared config at the root: `tsconfig.base.json`, `tsconfig.json` (games and packages), `tsconfig.node.json`, `vitest.config.ts`, `vite.shared.ts` (the Vite config every game extends). Read [docs/architecture.md](docs/architecture.md) before changing a package.

### Inside a typical game

```
games/<folder>/
  index.html         Page shell (title, viewport, and on some games a Terms & Privacy footer)
  vite.config.ts     Extends vite.shared.ts
  package.json       Scripts and the @bg/* dependencies
  .env.<portal>      VITE_PORTAL and public portal IDs (tracked; public IDs only)
  public/sfx/        Sound effects (.ogg)
  src/main.ts        Boots the Game and the portal
  src/play.ts        The play scene (input, rendering, flow)
  src/render.ts, ui.ts   Drawing and menus
  src/sim/           Pure, deterministic simulation: no PixiJS, no Math.random. This is what the tests and bots run
  src/progress.ts    Save-data shape for the game
```

The rule that keeps the games testable: **rules live in `src/sim/` and take a seed; rendering only reads them.** Tests then play thousands of runs headlessly.

## Adding a game

0. **Fastest start:** `npm run new-game -- <folder> "Game Title"` (folder like `tap-tempo`). It writes a small, complete game (seeded sim with tests, title, pause with Resume and Home, game over and retry, mute, save, portal wiring, autoplay hook, themed from a brief) that typechecks and passes the shared e2e specs, adds the brief and the `dev:<folder>` script, and creates the design doc from the template (a stub: the doc must be written and pass `npm run check:design-docs` before real game code, per CLAUDE.md). It prints the next steps and refuses to overwrite anything.
1. Or copy the closest existing game folder (an arcade game: `orbit-arcade`; a puzzle: `light-puzzle`; an idle game: `idle-colony`) and rename it in `package.json`, `index.html` and the root `dev:<folder>` script.
2. Run `npm install` so the workspace links it.
3. Write the simulation in `src/sim/` first, with tests: the core loop, plus a difficulty or pacing band that a bot or persona has to land in.
4. Add `.env.<portal>` files and the `build:*` scripts for the portals you target.
5. Add `docs/games/<folder>.md` and a row to the tables above, in [docs/ROADMAP.md](docs/ROADMAP.md) and in the relevant plan.
6. Before anything is uploaded: typecheck, tests, the portal build, a browser play check, and a real-phone check.

## Ground rules

- **Self-contained builds.** No CDN scripts, web fonts or remote assets. The portal SDK is the only external script, and each build contains only its own portal's driver.
- **Phone first.** Every game is fully playable with one finger, and in 16:9 on desktop.
- **No running costs.** AI is trained offline and shipped inside the game. No servers, no API calls.
- **Portal rules in code.** Games talk to `@bg/portal`, which stops double gameplay events and pauses/mutes for ads.
- **Original work.** No clones of existing games, their names, characters or art. Sound files must be your own, synthesised, or licence-free (CC0); note the source in the game's doc.
- **No secrets in the repo.** The itch.io API key and similar live in the environment, never in files.

## Where to read next

| If you want to... | Read |
|---|---|
| See current status and what to do next | [docs/ROADMAP.md](docs/ROADMAP.md) |
| Browse every doc | [docs/README.md](docs/README.md) |
| Understand the shared code and design decisions | [docs/architecture.md](docs/architecture.md) |
| Submit a game to a portal | the checklists linked under Portal builds |
