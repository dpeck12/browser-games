# Architecture

## Packages

| Package | What it does | Used by |
|---|---|---|
| `@bg/core` | PixiJS bootstrap with a letterboxed 1280x720 stage; scenes; unified mouse/touch/keyboard input with one-touch helpers; fixed-timestep loop; seeded RNG; save data that survives incognito; `GameAudio` (synth effects, `.ogg` samples, mute, ad/portal mute); `juice` (tweens, particles, screen shake); `Analytics` (local event summary) | All |
| `@bg/portal` | `Portal` interface over portal SDKs. `GuardedPortal` enforces QA rules: no double gameplay events, gameplay stopped before ads, game paused and muted during ads, ad failures never block play | All |
| `@bg/physics` | planck (Box2D) world with repo defaults, metre/pixel units, y-down axis matching PixiJS, debug renderer for prototypes | Floppy Knights, Scrapyard Climb, Topple Crew |
| `@bg/ai` | Small neural-net inference in TypeScript, and an `Opponent` with difficulty dials (temperature, reaction delay, mistake rate) and a hand-written fallback policy | Floppy Knights, Isle Rivals |

Wobble Wheels is the exception: it renders with Three.js and cannon-es and uses `@bg/portal` only. Packages are TypeScript source consumed directly by Vite (no separate build step). Games depend on them as npm workspaces.

## Decisions

**PixiJS 8 + TypeScript + Vite.** Same stack as the existing poker game, fast 2D on WebGL with a canvas fallback, small builds.

**planck.js for physics.** A Box2D port in plain JavaScript. Mature joints (revolute for ragdolls, wheel for car suspension), no WebAssembly to load, deterministic for identical inputs, which matters for AI training and level validation. Rapier is the alternative if performance becomes a problem.

**Fixed 60 Hz simulation.** Physics and AI step at a fixed rate, independent of frame rate. The game plays the same on a slow phone, and offline training sees exactly the timing players do.

**Seeded randomness everywhere.** `Rng` instead of `Math.random` for levels, AI and effects that affect gameplay, so runs and bug reports can be replayed.

**AI trained offline, run on device.** Train in Python, export weights to JSON in the `MlpWeights` format, ship them in the build. Zero per-player cost and no network calls (which Poki forbids anyway). Every AI opponent starts as a hand-written policy so games never wait on training.

**Debug-draw first, art later.** Prototypes render physics outlines and simple shapes. Art only after a game passes Poki's player fit test.

**PixiJS's prebuilt bundle, not its source.** `vite.shared.ts` aliases `pixi.js` to `pixi.js/dist/pixi.min.mjs`. Bundling Pixi from source with Vite 8 (Rolldown) split its lazily loaded renderer code into chunks that broke text in production builds only (dev was fine). The prebuilt file has no lazy imports, gives one ~230 KB (gzip) game file, and is used in dev too so what we test is what ships. Revisit when upgrading Vite or Pixi.

**Fill the screen on phones.** `Game` option `fit: "expand"` keeps the 720-unit height and widens the visible area on screens wider than 16:9 (up to 21:9), so wide phones show no side bars; scenes lay out to `game.viewWidth` in `resize()`. `orientation: "landscape"` shows a "turn your device" screen on upright touch devices and sets `game.blocked` so scenes can pause.

**Load the game before the ads.** Start the portal SDK in parallel with the game and enable play when it's ready; waiting for the SDK first delayed the first frame from about 3 s to 13 s on a throttled phone connection, because the SDK pulls in the ad stack.

**One portal interface.** Each game has a build mode per portal (`npm run build:poki`, `build:crazygames`, `build:gamedistribution`, `build:itch` and others), which sets `VITE_PORTAL` from the game's `.env.<portal>` file. Vite turns that into a constant, so each bundle contains only its own portal's driver and SDK address; portals reject builds that reference other portals or outside domains. Differences between portals live in the drivers, not the games:

Y8, GameMonetize and GamePix also have drivers (`packages/portal/src/y8.ts`, `gamemonetize.ts`, `gamepix.ts`, each with tests) and `build:y8`, `build:gamemonetize`, `build:gamepix` scripts; GameMonetize shows banner ads only and its builds are flat (assets at the zip root). The table below covers the four main portals; see each driver file for the rest.

| Portal call | Poki | CrazyGames | GameDistribution | itch.io |
|---|---|---|---|---|
| `playBreak()` (Play tap) | nothing | nothing | mandatory pre-roll | nothing |
| `commercialBreak()` | `commercialBreak` | `requestAd("midgame")` | `showAd("interstitial")` | nothing |
| `rewardedBreak()` | `rewardedBreak` | `requestAd("rewarded")`, true on `adFinished` | `showAd("rewarded")`, true on `SDK_REWARDED_WATCH_COMPLETE` | no ad, always true (`hasAds` false) |
| `saveBackend()` | localStorage | SDK Data module | none: session-only saves in memory (we assume its data rule bans local saves) | localStorage |
| `onPortalMute` hook | none | `settings.muteAudio` | none | none |

Games call `game.useSaveBackend(portal.saveBackend())` after `portal.init()` and before the first scene. GameDistribution needs a game id in `.env.gamedistribution` (`VITE_GD_GAME_ID`, public).

## Performance budgets (phones)

- Initial download: aim under 5 MB. Poki says players start leaving after about 10 seconds of loading.
- Awake physics bodies: aim under ~150 at once.
- AI decision: under 1 ms. A 2x64 network is a few thousand multiply-adds.
- 60 fps on a mid-range phone; never below 30.

## AI training pipeline (planned, not started; the shipped opponents are hand-written)

1. Each AI game exposes its simulation headlessly (no PixiJS), stepping with `FixedStep` and `Rng`.
2. A Node bridge or a Python port of the simulation feeds observations and actions to the trainer.
3. Train with self-play reinforcement learning (PPO) in Python. Export to `MlpWeights` JSON.
4. Ship the weights in the game. Difficulty comes from `Opponent` dials, not separate models.

Details in [../training/README.md](../training/README.md).
