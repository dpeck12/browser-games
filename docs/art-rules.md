# Art rules for characters and scenery, and the agent art workflow

Written for: whoever (or whichever agent) draws game objects, characters or backdrops in code. Part of the design system (#102, #137). Read `design-system.md` first; this adds what it did not cover. These are decisions, not suggestions. They come from the weakest results of the restyle: Moonlit Fang's roofs, Wobble Wheels' small buggy, and dark themes whose outlines disappeared.

Everything is drawn from shapes in code (Pixi `Graphics`, or CSS for Wobble Wheels). There are no image assets, so the rules are about shapes, colour and size.

## Colour

1. Every colour comes from the theme: `colors.*`, `materials.*` (through `materialOf`), `entities`, or a `darken`, `mix` or `withAlpha` of those. No raw hex (`node scripts/design/check-source.mjs` fails on it; run it locally).
2. A character or object uses **at most three fills plus its outline**: a body colour, one accent, and one detail (eyes, window, wheel hub). The body is one of the game's four `entities`, so it stays separate from the other objects.
3. **Enemies, hazards and rewards are told apart by hue first, shape second.** Two things the player must not confuse may not both be blue or both be warm. Check the two nearest colours with `distance` (0.07 minimum, the portfolio rule).
4. The player and the things that help the player sit on the lightest part of the palette; things that hurt are the most saturated or use `colors.danger`.

## Outlines (the dark-theme decision)

- On a **light** theme an object's outline is its fill darkened by half.
- On a **dark** theme a dark outline vanishes into the background (`ink` is nearly the background colour), so objects get a **rim light** instead: the fill mixed 40% toward the text colour. Use `outlineColour(theme, fill)` from `@bg/core`; it does both.
- Outline width is `theme.shape.outline` for objects larger than 60 design px and 60% of it for smaller ones. A theme with outline 0 draws no outline at all.
- UI text keeps `colors.ink` strokes, as before.

## Size and silhouette

1. **The silhouette has to read at 48 design px**, which is about 22 px on a phone. Draw the character at that size first and add detail only where it still shows. No feature under 4 design px.
2. Characters and pieces are **at least 64 design px** across on the play screen when the player has to read them (the player, enemies, pieces), 40 for incidental things (pickups, particles).
3. One strong shape per thing: a circle, a rounded square, a triangle. Compose characters from 3 to 6 primitives. Round corners with `objectRadius(theme, w, h)` so they match the theme's shape language.
4. A face is two dots and at most one line. Expression comes from the dots moving, not from more shapes.
5. Wheels, hands and feet are circles of the same radius throughout one game.

## Scenery

1. **Three layers, no more.** Far: the background colour, plus at most one band of `mix(bg, surface, 0.5)` (on a dark theme `mix(bg, surface, 0.6)` lifted 5% toward `text`: the plain mix is invisible on subtle palettes). Middle: `surface` (dark themes: lifted 9% toward `text`). Near: the game's materials. `Backdrop` in `@bg/core` generates all three. Each layer is one flat colour per shape; no gradients except a plain sky.
2. **Repetition builds scenery, not detail.** A roofline, a row of trees or a wave is one shape repeated with seeded variation (`Rng`, so the picture is the same every run). Vary height and spacing by up to 30%; do not vary colour.
3. **Roofs** (the Moonlit Fang failure): a gable is a triangle with height 0.45 to 0.6 of its width, overhanging the wall by 8% on each side, and a chimney or window is a plain rectangle in `surface` darkened 20%. Draw the wall first, then the roof, then the one detail. Three buildings of different widths beat one building with ten details.
3. Scenery is **darker and lower in contrast than anything the player touches** (mix 30 to 50% toward `bg`), so it never competes with play objects.
4. Nothing in the scenery moves faster than the play objects or flashes.

## Scale on the screen

The play field is 1280 x 720 design units. On a phone in landscape (852 x 393) one design unit is about 0.47 px, so a character is read at about half size. Wobble Wheels' small buggy was drawn for a laptop; **check every character at the iPhone 15 landscape screenshot** (`npm run test:display:shots`, then `test-results/shots/<game>/iphone-15-landscape.png`) before calling it done.

## The design brief an agent fills in first

Copy this into the task and fill every line before drawing anything:

```
Game and theme file: games/<folder>/src/theme.ts (mode: dark | light)
Thing to draw:        <player | enemy kind | piece | building | backdrop>
Its job on screen:    <what the player must understand at a glance>
Its size on screen:   <design px, and the size it is read at on a phone>
Colours:              body = <entity or material>, accent = <...>, detail = <...>
Silhouette:           <circle | rounded square | triangle | composed of: ...>
Neighbours:           <the two objects it could be confused with, and how it differs by hue>
Motion:               <idle, move, hit, die: one line each>
```

## Review checklist for agent-made art

An agent does not hand art back until every box is ticked, with the evidence named.

- [ ] No raw hex colours (`node scripts/design/check-source.mjs` passes).
- [ ] At most three fills plus outline per object.
- [ ] Outline from `outlineColour` (objects) or `ink` (UI text); none where the theme's outline is 0.
- [ ] Silhouette readable in the 852 x 393 screenshot (looked at, not assumed).
- [ ] Nothing smaller than 64 design px that the player must read, no feature under 4.
- [ ] Not confusable with its neighbours: the two nearest colours are 0.07 or more apart.
- [ ] Not generic: it uses the game's materials and shape language, so it would look wrong in another game's theme.
- [ ] Scenery darker and quieter than play objects.
- [ ] The layout test still passes for the game on four devices (`npx playwright test e2e/layout.spec.ts --grep <game>`).

## What applying the rules found (27 Nov 2026)

Applied to Moonlit Fang first (`Backdrop` ruins scenery, lit bats, moons and fang). Findings: the far and middle colour rule was too faint on dark themes (fixed above); scenery has to rise above the play objects' top edge to be seen at all; the play columns themselves are the weakest shape. Wobble Wheels' buggy is not yet done. See design-system.md section 8.
