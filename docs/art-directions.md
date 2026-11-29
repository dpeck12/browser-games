# Art directions

Ticket #253 (parent #240). Written 2026-11-28. Code: `packages/core/src/art-directions.ts` (entry `@bg/core/art-directions`), 20 tests in `art-directions.test.ts`.

**Status: approved by Dan on 29 Nov 2026, as drafted** (six directions, font pairings and the assignment below). Built from [feel-profiles.md](feel-profiles.md) and the design briefs. Nothing is applied to any game yet; see "What is left".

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

**Fonts new to the project, checked 29 Nov 2026** by downloading each `@fontsource` package and reading its own LICENSE file. All three are SIL Open Font License 1.1, so they can be bundled.

| Font | Licence (from the package) | Latin file | Used for |
|---|---|---|---|
| Patrick Hand 400 | OFL-1.1, Patrick Wagesreiter | 23.4 KB | Ink sketch display |
| Press Start 2P 400 | OFL-1.1, The Press Start 2P Project Authors | 12.2 KB | Pixel display |
| Lora 500 | OFL-1.1, The Lora Project Authors | 21.4 KB | Ink sketch long reading text |

The licence text must be copied next to each font in the game, as the current set does. **Budget finding:** The Last Ferry as designed would load Patrick Hand, Nunito and Lora, about 61.5 KB, just over the 60 KB per-game budget. It should drop Nunito and use Lora for body text (about 44.8 KB). Pixel games are 28.8 KB (Press Start 2P and Nunito) and other sketch games 39.9 KB. They are still flagged `inProject: false` in the code until a game ships them.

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

## What is left

Approved on 29 Nov. These steps remain:

1. **Add the three fonts to `scripts/design/derive-theme.mjs`'s font table.** Verified above. That file is shared design-system code, so it needs the design-system lane's go-ahead.
2. **Rendering helpers**: the drawing code for each direction (wobbly outlines, hatching, pixel snapping, glow, halftone, grain) in `packages/core`, behind the existing `GameTheme`. Built for the first game that uses each, not ahead of it.
3. **Phone-size check**: render each direction at 852 x 393 and 640 x 360 and confirm the 31-unit text rule and thumbnail difference (`scripts/design/check-portfolio.mjs` and the display test). Needs a rendered preview, so it follows step 2.
4. **Per-game restyle tickets**, one per direction, listed on #253. The new games go first, since they have no old look to lose. Merge Dock stays classic.

The new games' palettes in their design docs are proposals that already match their direction: Hearthwick (paper), The Last Ferry (sketch), Letterfall (toy), Cinderdeck and Dead Air or The Brass Oracle (poster).

## Progress: Dark neon and Ink sketch (#267, #268, 29 Nov 2026)

Both directions are applied. A brief with `art: "neon"` or `art: "sketch"` (and `bodyFont: "lora"` for The Last Ferry) makes `scripts/design/derive-theme.mjs` take the direction's display font and shape tokens and nudge the palette: neon is a near-black ground (OKLCH lightness 0.15, chroma 0.055) with bright lines (primary lightness 0.82), sketch is a pale wash with ink on light (primary 0.84, ink label) and chalk on a slate ground (lightness 0.27) on dark. `apply-briefs.mjs` writes `art` and `mood` into the generated `theme.ts`.

Drawing code: `packages/core/src/art-ink-neon.ts` (Pixi) and `ink-math.ts` (Pixi-free, entry `@bg/core/ink-math`, used by the canvas art of The Last Ferry). Neon draws a shape as a dim tint, a faint wide halo (two rings, no blur) and a bright thin line (`neonRect`, `neonCircle`, `neonPoly`, `neonLine`, `neonGrid`, `scanlines`). Sketch draws a pale wash, a wobbling outline stroked twice with seeded jitter (the wobble never changes from frame to frame unless the caller changes the seed) and diagonal hatching (`inkRect`, `inkCircle`, `inkPoly`, `inkLine`, `hatchRect`). `artRect`, `artCircle`, `artPoly` and `artLine` pick the direction from `theme.art` and fall back to a plain fill. `Button` and `drawPanel` use them through `drawInkNeonSurface`, so every themed button and panel follows the direction.

| Game | Direction | Display and body font | Font KB | Background and primary |
|---|---|---|---|---|
| Gust (one-touch) | Dark neon | Chakra Petch, Nunito | 25 | `#010922`, teal `#09e3c8` |
| Blast Chain | Dark neon | Chakra Petch, Nunito | 25 | `#001001`, pink `#ff9af6` |
| Beam Blend (light-puzzle) | Dark neon | Chakra Petch, Nunito | 25 | `#0a0621`, pale blue `#9dc7fe` |
| Perfect Drop | Dark neon | Chakra Petch, Nunito | 25 | `#170216`, lime `#93de04` (leaves the dark-purple cluster) |
| The Last Ferry | Ink sketch (ink on paper) | Patrick Hand, Lora (Nunito dropped) | 44.8 | `#d2efee`, pale blue wash `#a8cff7` |
| Pebble Colony (idle-colony) | Ink sketch (chalk on slate) | Patrick Hand, Nunito | 39.4 | `#302412`, sage `#9dc494` |
| Block Spin | Ink sketch (chalk on slate) | Patrick Hand, Nunito | 39.4 | `#132a34`, pink chalk `#e5a2ac` (leaves the dark-purple cluster) |

Found while building it: a hue spread alone cannot keep seven dark games apart (the portfolio check wants a different background or a different main button, and near-black backgrounds are all close), so the neon backgrounds carry a visible tint (chroma 0.055) and every brief's hue and action shift was searched against the whole portfolio. The no-two-games-alike check passes for all 26 briefs.
