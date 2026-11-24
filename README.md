# browser-games

Ten small browser games built on one shared codebase, aimed at web game portals: five for Poki, five for CrazyGames, GameDistribution and itch.io.

| # | Working title | Folder | Kind of game | Status |
|---|---|---|---|---|
| 1 | Floppy Knights | [games/ragdoll-duel](games/ragdoll-duel) | Ragdoll physics duels vs trained AI | Playable prototype |
| 2 | Scrapyard Climb | [games/stunt-builder](games/stunt-builder) | Build-a-car physics stunt driving | Playable prototype |
| 3 | Gust | [games/one-touch](games/one-touch) | One-touch physics platformer | Playable prototype |
| 4 | Isle Rivals | [games/territory](games/territory) | Territory-conquest strategy vs adaptive AI | Playable prototype |
| 5 | Topple Crew | [games/demolition](games/demolition) | Physics demolition puzzles | Playable prototype |

### Second set: CrazyGames, GameDistribution, itch.io

| # | Working title | Folder | Kind of game | Status |
|---|---|---|---|---|
| 1 | Ringhop | [games/orbit-arcade](games/orbit-arcade) | One-screen arcade score attack | Prototype playable (not hand-tuned) |
| 2 | Beam Blend | [games/light-puzzle](games/light-puzzle) | Light-routing puzzle | Prototype playable |
| 3 | Merge Dock | [games/merge-dock](games/merge-dock) | Merge puzzle with orders and a tide | Playable prototype |
| 4 | Ring Keep | [games/ring-defense](games/ring-defense) | Tower defence on a rotating ring | Playable prototype |
| 5 | Pebble Colony | [games/idle-colony](games/idle-colony) | Idle colony builder | Prototype playable |

Titles are placeholders; check each name is free before release.

Start with [docs/README.md](docs/README.md) for the Poki plan, and [docs/second-set.md](docs/second-set.md) for the second set.

## Layout

```
packages/
  core/      Game bootstrap (PixiJS), scenes, input, fixed timestep, seeded RNG, safe save data
  portal/    One interface for portal SDKs (Poki, CrazyGames, GameDistribution, itch.io, local stub) with QA rules enforced
  physics/   planck (Box2D) world wrapper, units, debug renderer
  ai/        Tiny neural-net inference + Opponent with difficulty dials (runs on device)
games/       One Vite app per game
training/    Offline Python training for AI opponents (no runtime cost)
docs/        Plans, research, architecture, portal checklists
```

## Commands

Requires Node and npm.

```sh
npm install
npm run dev:one-touch        # or dev:<folder> for any game in games/
npm test                     # unit tests for shared packages
npm run typecheck
npm run build                # build every game
npm run build:poki -w games/one-touch   # Poki build (loads the Poki SDK)
npm run build:crazygames -w games/orbit-arcade         # also build:gamedistribution, build:itch
```

On Windows:

- Run tests from PowerShell or a `C:/...` path. Git Bash's `/c/...` path makes Vitest load twice and every suite fails with "Cannot read properties of undefined (reading 'config')".
- If a build fails with `EPERM ... dist\assets`, some process (a shell or `vite preview`) was started inside that `dist` folder and is locking it. Close it and rebuild.
- Package uploads with forward-slash paths. PowerShell 5.1's `Compress-Archive` writes `assets\file.js`, which some servers unpack wrongly. Packaged zips go in `release/` (git-ignored).

## Ground rules

- **Self-contained builds.** No CDN scripts, web fonts or remote assets. The portal SDK is the only external script, and each build contains only its own portal's driver.
- **Phone first.** Every game is fully playable with one finger, and in 16:9 on desktop.
- **No running costs.** AI is trained offline and shipped inside the game. No servers, no API calls.
- **Portal rules in code.** Games talk to `@bg/portal`, which stops double gameplay events and pauses/mutes for ads.
- **Original work.** No clones of existing games, their names, characters or art.
