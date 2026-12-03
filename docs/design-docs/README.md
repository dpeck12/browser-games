# Game design docs

One design doc per game, mandatory. Standard and scoring: [../design-doc-criteria.md](../design-doc-criteria.md). Template: [_template.md](_template.md). Check: `node scripts/check-design-docs.mjs`.

All 20 docs below are **as-built**: written on 2026-11-27 from the code (commit e9c712f), after the games existed. They score the document, not the game, and were self-scored by the agent that wrote each one, so treat the numbers as a first pass. The standard says a reviewer re-scores five random lines per doc; that has not been done yet.

| Game | Folder | Doc | Score |
|---|---|---|---|
| Floppy Knights | ragdoll-duel | [ragdoll-duel.md](ragdoll-duel.md) | 42/54 (78%) |
| Scrapyard Climb | stunt-builder | [stunt-builder.md](stunt-builder.md) | 41/54 (76%) |
| Gust | one-touch | [one-touch.md](one-touch.md) | 43/54 (80%) |
| Isle Rivals | territory | [territory.md](territory.md) | 42/54 (78%) |
| Topple Crew | demolition | [demolition.md](demolition.md) | 41/54 (76%) |
| Ringhop | orbit-arcade | [orbit-arcade.md](orbit-arcade.md) | 44/54 (81%) |
| Beam Blend | light-puzzle | [light-puzzle.md](light-puzzle.md) | 44/54 (81%) |
| Merge Dock | merge-dock | [merge-dock.md](merge-dock.md) | 46/54 (85%) |
| Ring Keep | ring-defense | [ring-defense.md](ring-defense.md) | 46/54 (85%) |
| Pebble Colony (archived 3 Dec 2026, in `retired/`) | idle-colony | [idle-colony.md](idle-colony.md) | 46/54 (85%) |
| Blast Chain | blast-chain | [blast-chain.md](blast-chain.md) | 47/54 (87%) |
| Block Spin | block-spin | [block-spin.md](block-spin.md) | 44/54 (81%) |
| Hold Still | hold-still | [hold-still.md](hold-still.md) | 43/54 (80%) |
| Tidal Merge | tidal-merge | [tidal-merge.md](tidal-merge.md) | 41/54 (76%) |
| Perfect Drop | perfect-drop | [perfect-drop.md](perfect-drop.md) | 43/54 (80%) |
| Wet Paint | wet-paint | [wet-paint.md](wet-paint.md) | 44/54 (81%) |
| Moonlit Fang | moonlit-fang | [moonlit-fang.md](moonlit-fang.md) | 41/52 (79%) |
| Sprout Empire | sprout-empire | [sprout-empire.md](sprout-empire.md) | 44/54 (81%) |
| Abyss Serpent | abyss-serpent | [abyss-serpent.md](abyss-serpent.md) | 42/52 (81%) |
| Wobble Wheels | wobble-wheels | [wobble-wheels.md](wobble-wheels.md) | 43/54 (80%) |

## Planned games (epic #240, design docs before code)

Written 28 Nov 2026 for games that do not exist yet. They are not scored by `check-design-docs.mjs` until a `games/<folder>` exists, so no score is listed; each must pass the checker before its game code starts, and game code waits for #249 (shared meta system).

| Game | Ticket | Replaces | Doc |
|---|---|---|---|
| Hearthwick (match-3, restoration meta) | #241 | Tidal Merge | [hearthwick.md](hearthwick.md) |
| Cinderdeck (card roguelite, ARCHIVED 3 Dec 2026, code in retired/cinderdeck) | #242 | Sprout Empire | [cinderdeck.md](cinderdeck.md) |
| The Last Ferry (narrative) | #243 | Wobble Wheels | [last-ferry.md](last-ferry.md) |
| Letterfall (word) | #244 | Moonlit Fang | [letterfall.md](letterfall.md) |
| Dead Air (trivia) | #245 | Ringhop | [dead-air.md](dead-air.md) |
| The Brass Oracle (trivia) | #245 | Ringhop | [brass-oracle.md](brass-oracle.md) |

#245 has two competing docs (Dead Air and The Brass Oracle). Dan picks one; neither is deleted.

## Findings across the games (from writing the docs)

These are game problems the docs surfaced, not document problems. Each doc lists its own under 6.4 and "Gaps to close". They are leads to turn into board items, not yet verified fixes.

**Shared gaps**
- No reduced-motion option in most games (Perfect Drop, Moonlit Fang and Sprout Empire handle it only in part).
- `?playtest=1` (`attachPlaytest`) is not wired in Topple Crew, Gust, Blast Chain, Block Spin, Hold Still, Tidal Merge, Perfect Drop or Wet Paint, so G1 evidence cannot be logged for them.
- HUD text under the 31 px minimum in several games (24 to 30 px).
- Load time is unmeasured for Hold Still, Tidal Merge, Blast Chain and Block Spin.

**Likely bugs or soft-locks**
- Wobble Wheels: holding the throttle from frame 0 sinks the buggy through the terrain with no recovery.
- Perfect Drop: a quick double tap drops the next block at the edge and ends the run.
- Wet Paint: Retry resets the undo count, so a stuck player can restart and still earn 3 stars.
- Ringhop: a run is not saved until the game-over screen is built, so closing the tab on the Continue offer loses it.
- Topple Crew: `main.ts` never calls `useSaveBackend`. Its audio is fully synthesised, which Playgama rejects.
- Isle Rivals: touch players cannot change the send percentage, but the HUD shows "(1/2/3)".

**Design weaknesses**
- Gameplay does not reward the intended skill: Moonlit Fang (moons only on the safe lane), Abyss Serpent (relics hurt the score), Sprout Empire (tapping changes the first festival time by 4%), Tidal Merge (the tide moves only on drops, so waiting is free), Beam Blend and Blast Chain (free undo or reset makes par findable by trial), Wobble Wheels (the time star is free).
- Perfect Drop's hook is thin: a perfect drop gives +1 and no width back.

**Status logs that are wrong** (the code wins): Ring Keep and Pebble Colony have music; covers exist in `release/itch-covers/` for all of group A and D games and the logs say none; Topple Crew imports `planck` directly, not via `@bg/physics`; Gust passes `onPortalMute`; Wobble Wheels' "Pause" button is labelled "Menu" and leaves the run.
