# browser-games

Small browser games on one shared TypeScript and PixiJS codebase, built for web game portals. One person can build, test and package every game from this repo.

**Play:** [dpeck12.itch.io](https://dpeck12.itch.io) (Merge Dock, Beam Blend, Ring Keep and more).

## What is in here

| Folder | Contents |
|---|---|
| `games/` | One Vite app per game: Blast Chain, Dead Air, Topple Crew, Hearthwick, Hold Still, The Last Ferry, Letterfall, Beam Blend, Merge Dock, Gust, Ring Keep |
| `packages/core` | Game bootstrap, scenes, input, fixed timestep, seeded RNG, safe save data, audio, analytics |
| `packages/portal` | One interface over portal SDKs (Poki, CrazyGames, GameDistribution, itch.io, Y8, GameMonetize, GamePix, local stub) |
| `packages/physics` | planck (Box2D) wrapper and debug renderer |
| `packages/ai` | Tiny on-device neural-net inference and an opponent with difficulty dials |
| `scripts/` | Build, packaging, asset-licence and design-doc checks |
| `e2e/`, `e2e-portal/` | Playwright specs: layout, saves, monkey input, portal behaviour |
| `docs/` | Architecture, code practices, design docs for each game, asset licences |

## Design rules

- **Rules live in `src/sim/` and take a seed; rendering only reads them.** The simulation has no PixiJS and no `Math.random`, so tests and bots play thousands of runs headlessly.
- **Self-contained builds.** No CDN scripts, web fonts or remote assets. Each portal build contains only its own driver.
- **Phone first.** Every game is playable with one finger, and in 16:9 on desktop.
- **Original work.** Sounds and fonts are CC0 or OFL, listed in [docs/asset-licences.md](docs/asset-licences.md).

## Quick start

Requires Node (current LTS) and npm.

```sh
npm install
npm run dev:merge-dock     # dev server for any game: npm run dev:<folder>
npm run typecheck
npm test                   # vitest, every package and game
npm run build              # production build of every game into games/<folder>/dist
```

Portal builds read `games/<folder>/.env.<portal>`, which hold only `VITE_PORTAL` and public portal game IDs:

```sh
npm run build:itch -w games/merge-dock
npm run package -- merge-dock itch     # build, check and zip for upload
```

More: [docs/architecture.md](docs/architecture.md), [docs/code-best-practices.md](docs/code-best-practices.md), [docs/testing-strategy.md](docs/testing-strategy.md).

## Licence

Code is MIT, see [LICENSE](LICENSE). Audio, fonts and word lists keep their own licences, listed in [docs/asset-licences.md](docs/asset-licences.md) and next to the files.
