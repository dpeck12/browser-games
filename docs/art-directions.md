# Art directions

Ticket #253 (parent #240). Written 2026-11-28. Code: `packages/core/src/art-directions.ts` (entry `@bg/core/art-directions`), 20 tests in `art-directions.test.ts`.

**Status: a draft for Dan to approve.** Art taste is a person's call. The directions, the font pairings and the assignment below are a proposal built from [feel-profiles.md](feel-profiles.md) and the design briefs. Nothing is applied to any game yet, and no game should be restyled until Dan signs off (see "What is left").

## The problem

[design-system.md](design-system.md) derives colour, type and shape from a game's brief (setting, mood, mode, energy). That gives 7 moods and one shared body font, so games with the same mood look alike, and [feel-profiles.md](feel-profiles.md) lists the clashes (three pale-blue light games, five dark-purple games, two peach hill-climbers, two dark-green games). An **art direction** sits on top of the brief and fixes the *rendering style*: outline, texture, lighting, pixel grid, hand-drawn wobble and the font pairing. Two calm games can then look different from each other.

Fixed for every direction (design-system.md): buttons are at least 88 design units tall, nothing the player must read is below 31 units, and the 60 KB font budget per game still applies.

## The six directions

| Direction | Look | Modes | Tempos it suits | Display font | Outline / lip / hard shadow | Texture, lighting |
|---|---|---|---|---|---|---|
| Paper cut-out | Flat layered shapes, soft offset shadow, fine grain | light | calm, steady, medium | Baloo 2 (in project) | 0 / 0 / 6 | grain, flat |
| Dark neon | Thin bright lines and glow on near-black; shapes are outlines | dark | calm, steady, frantic | Chakra Petch (in project) | 3 / 0 / 0 | scanline, glow |
| Ink sketch | Wobbling hand-drawn outline, hatched shading, pale wash | light, dark | calm, steady, tense | Patrick Hand (new) | 4 / 0 / 0, wobble 3 | hatch, flat |
| Pixel | Everything on a 4-unit grid, no curves, small palette | dark, light | medium, tense, frantic | Press Start 2P (new) | 4 / 4 / 4, radius 0 | none, flat |
| Soft toy | Chunky rounded saturated shapes, bottom lip, gloss highlight | light | calm, steady, medium, frantic | Fredoka (in project) | 5 / 8 / 0 | none, lit |
| Poster | Big flat shapes, two accents plus black, hard shadow, tall type | dark, light | steady, medium, tense, frantic | Oswald (in project) | 4 / 0 / 8 | halftone, flat |

Body font is Nunito 600 for all, as now. The ink sketch direction also has a serif for long reading text (Lora), used by The Last Ferry. Each direction's rules, radii and a sample palette are in `ART_DIRECTIONS`.

**Fonts new to the project:** Patrick Hand, Press Start 2P and Lora. All are expected to be OFL-1.1 from `@fontsource`, like the current set, but **that is not yet verified**: when they are fetched (`scripts/design/fetch-fonts.mjs`), the licence file must be copied next to the font and the size measured against the 60 KB budget. Until then they are flagged `inProject: false` in the code.

## The assignment (draft, by feel profile)

20 games remain after #246 retires Tidal Merge, Sprout Empire, Wobble Wheels, Moonlit Fang and Ringhop. Tempo and mode come from the feel profiles and `scripts/design/briefs.mjs`. Each direction has 3 or 4 games.

| Direction | Games | Why |
|---|---|---|
| Classic (current look) | Merge Dock | The focus game keeps its look until Dan says otherwise |
| Paper cut-out | Hearthwick, Topple Crew, Isle Rivals | Calm or medium, light. Isle Rivals' paper islands also fix its pale-blue clash with Merge Dock |
| Dark neon | Gust, Blast Chain, Beam Blend, Perfect Drop | Dark, calm to steady, line-and-light games. Perfect Drop leaves the dark-purple cluster |
| Ink sketch | The Last Ferry, Pebble Colony, Block Spin | Calm, quiet. Chalk-on-slate for the two dark ones, ink on fog for The Last Ferry. Block Spin leaves the dark-purple cluster |
| Pixel | Abyss Serpent, Ring Keep, Floppy Knights | A snake on a grid, a tower defence, a wobbly duel. Ring Keep leaves its dark-green clash with Hold Still |
| Soft toy | Scrapyard Climb, Wet Paint, Letterfall | Playful and light. Letterfall's own doc already asks for wooden-block tiles |
| Poster | Hold Still, Cinderdeck, Dead Air (or The Brass Oracle) | Tense or steady, dark, few big shapes. Only one of the two trivia games ships |

What this resolves from the feel-profile clash list: the three pale-blue light games (Isle Rivals changes), the dark-purple cluster (Perfect Drop and Block Spin change), the two dark-green games (Ring Keep changes). Not resolved here: the music tempo bunching and the missing sound descriptions (those are not art).

## What the tests check

`art-directions.test.ts` (run `npx vitest run packages/core/src/art-directions` from PowerShell):

- 4 to 6 directions, as the ticket asks.
- Each direction's sample ink on its ground is at least 7 to 1 contrast, and its accent at least 3 to 1 (WCAG ratio).
- No two directions share both a ground and an accent: at least one differs by 15 or more (CIE76 colour difference).
- Each direction has its own rendering signature (texture, lighting, pixel grid, wobble, outline) and its own display font.
- Fonts are OFL-1.1, and the three new ones are exactly the ones listed above.
- The pixel grid divides 88, so tap targets stay on the grid; render values are in range.
- The assignment: every game that stays has a direction and no retired game does; modes and tempos fit; every choice has a reason; each direction has 3 or 4 games; only Merge Dock is classic; the trivia alternative is not counted twice; each existing game's light or dark matches its brief in `briefs.mjs`.

## What is left (needs Dan, or a go-ahead)

1. **Dan approves, changes or rejects the six directions and the assignment.** This is the taste decision. Per-game restyling waits for it.
2. **Fetch and verify the three new fonts** (licence file and size), then add them to `scripts/design/derive-theme.mjs`'s font table. That file is shared design-system code, so it needs the design-system lane's go-ahead.
3. **Rendering helpers**: the drawing code for each direction (wobbly outlines, hatching, pixel snapping, glow, halftone, grain) in `packages/core`, behind the existing `GameTheme`. Not built, because it should follow the approved set and be built for the first game that uses each.
4. **Phone-size check**: render each direction at 852 x 393 and 640 x 360 and confirm the 31-unit text rule and thumbnail difference (`scripts/design/check-portfolio.mjs` and the display test). Needs a rendered preview, so it follows step 3.
5. **Per-game tickets** to restyle each game once approved, starting with the new games, which have no old look to lose.

The new games' palettes in their design docs are proposals that already match their direction: Hearthwick (paper), The Last Ferry (sketch), Letterfall (toy), Cinderdeck and Dead Air or The Brass Oracle (poster).
