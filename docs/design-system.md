# Design system (26 Nov 2026)

Ticket: [#102](https://github.com/dpeck12/browser-games/issues/102). Evidence: [design-audit.md](design-audit.md).

**Decisions made (Dan, 25 Nov 2026):** each game gets its **own look**, generated from shared rules. **AI and agents create the art using tools**, so every rule below has to be something an agent can follow and a script can check.

**Status (26 Nov 2026):** complete for the 20 games. Colour roles and derivation (sections 1 to 3), typography and shape language (3c, 3d), checks (4 and the checks section), the themed UI in `@bg/core` (`Button`, `drawPanel`, text styles, and the pixi-free `@bg/core/theme-helpers`), art rules for characters and scenery ([art-rules.md](art-rules.md)) and the new-game design brief ([new-game-checklist.md](new-game-checklist.md)) all exist. What is left is in section 6.

## 1. Principle: a look is derived, not picked

A game's look is computed from a short **brief** (a few choices), through fixed rules, into a **theme** (named colour roles plus a few style values). Nobody picks hex values by hand. Two games differ because their briefs differ, and the checks (section 4) stop two briefs from landing on the same look.

```
brief (theme, mood, mode)  ->  theme seed (hue, saturation, lightness mode)  ->  roles  ->  checks
```

## 2. Colour roles

Every game defines the same set of roles, once. Code, covers and agent-made art read colours by role name, never by hex.

| Role | Used for | How it is set |
|---|---|---|
| `bg` | Page and playfield background | Seed colour |
| `surface` | Panels, cards, HUD plates, disabled buttons | `bg` moved 6 to 10 lightness points toward the text colour |
| `overlay` | Pause and game-over dimmer | Derived: dark tint of the seed hue (lightness 0.18 in light mode, 45% of `bg` in dark mode), alpha 0.75. One rule, not ten tints |
| `text` | Body text and titles | Near-white on dark `bg`, near-black on light `bg`, tinted slightly toward the seed hue |
| `textMuted` | Hints, footer, secondary labels | `text` mixed 35% toward `bg` (must still pass contrast) |
| `primary` | The one main call to action (Play), progress, the player | Action hue of the setting, strength from energy (section 3) |
| `onPrimary` | Label on a `primary` button | Whichever of `bg` or `text` passes contrast |
| `accent` | Titles, score, highlights, rewards | `primary` hue plus 160 degrees |
| `secondary` | Second button and secondary actions | A calm tint of the seed hue (not a new hue), label in `text` |
| `positive` | Success, gain, health | Fixed green family, lightness matched to the theme |
| `danger` | Hazards, losing, damage | Fixed red family, lightness matched to the theme |
| `entity1`..`entity4` | The game's own objects (units, tiles, pieces) | Four **materials** (section 3b), coloured by what the object is made of |

Notes:
- **Mode** (`dark` or `light`) is a brief choice and flips the lightness rules. Today the portfolio is 8 of 15 dark navy or violet; the brief should make that a deliberate choice.
- `positive` and `danger` keep recognisable hues in every theme so meaning never depends on the seed, and the checks below also keep them distinguishable for colour-blind players (never rely on red versus green alone; pair with an icon or shape).
- The colour space for the derivation is **OKLCH** (lightness, chroma, hue), because equal steps look equal. That is what makes "8 points lighter" and "hue 40 degrees away" meaningful and repeatable by a script or an agent.

## 3. From brief to seed (draft seed table)

The brief is four short answers per game: **setting**, **mood**, **mode** (dark or light) and **energy** (low, medium, high). The tables below turn them into colours. They live in code in [scripts/design/derive-theme.mjs](../scripts/design/derive-theme.mjs), so an agent or a script applies the same mapping every time. Hue numbers are OKLCH degrees (red 25, orange 55, yellow 95, green 145, teal 190, cyan 215, blue 255, violet 300, pink 350).

### Setting: background hue and action hue

The **seed hue** sets `bg`. The **action hue** sets `primary` (main button, the player). The action hue is chosen by hand, not computed: a computed one (split-complementary) gave off-theme results such as a purple button on a farm game.

| Setting | Covers | Seed hue | Action hue | Reads as |
|---|---|---|---|---|
| space | night sky, stars, orbits | 270 | 70 | indigo with amber |
| sea | sea, harbour, rivers | 225 | 40 | deep blue with coral |
| sky | daytime sky, air, kites | 240 | 90 | blue with sun yellow |
| forest | forest, farm, garden | 150 | 55 | green with terracotta |
| desert | sand, canyon, dust | 75 | 235 | sand with sky blue |
| fire | forge, volcano, lava | 35 | 200 | ember with cyan |
| ice | snow, ice, frost | 215 | 30 | pale blue with warm red |
| candy | toys, sweets, party | 345 | 190 | pink with teal |
| ruins | castles, dusk, ghosts | 295 | 95 | violet with gold |
| neon | city at night, arcade | 325 | 195 | magenta with cyan |
| workshop | machines, building sites, scrapyards | 60 | 250 | tan with blue |
| cosy | kitchens, shops, bakeries | 50 | 160 | warm with green |
| swamp | bog, spooky wood | 140 | 80 | murky green with yellow |
| abstract | puzzles with no setting | from mood | from mood | see mood table |

### Mood: background lightness and chroma

| Mood | `bg` lightness (dark / light) | `bg` chroma | Hue nudge | Abstract seed / action hue |
|---|---|---|---|---|
| calm | 0.20 / 0.93 | 0.03 | 0 | 200 / 20 |
| tense | 0.16 / 0.88 | 0.05 | 0 | 20 / 100 |
| playful | 0.27 / 0.90 | 0.07 | 0 | 300 / 130 |
| cosy | 0.22 / 0.92 | 0.05 | -10 | 55 / 175 |
| eerie | 0.17 / 0.85 | 0.06 | +8 | 285 / 120 |
| heroic | 0.24 / 0.90 | 0.07 | 0 | 255 / 60 |
| mechanical | 0.19 / 0.90 | 0.02 | +5 | 245 / 30 |

### Energy: strength of the action colours

| Energy | `primary` chroma |
|---|---|
| low | 0.10 |
| medium | 0.15 |
| high | 0.20 |

`primary` lightness is fixed at 0.78 in dark mode and 0.50 in light mode (darker, so a white label passes contrast). `accent` sits 160 degrees from `primary`. `secondary` is a neutral tint of the seed hue. Colours outside the sRGB range are pulled in by lowering chroma.

### Test run: eight example briefs

Run with `node scripts/design/derive-theme.mjs`. The briefs are my guesses at what each existing game would be called, not what they are today.

| Brief | `bg` | `primary` | `accent` | `text` |
|---|---|---|---|---|
| Moonlit Fang: ruins, eerie, dark, medium | #150724 | #d6b529 | #b3d4ff | #f4f0fa |
| Abyss Serpent: sea, tense, dark, high | #001017 | #fe9975 | #03edf7 | #e8f4f9 |
| Perfect Drop: abstract, playful, dark, high | #2c1d43 | #8bcf23 | #d0c9ff | #f3f0fb |
| Sprout Empire: forest, cosy, light, low | #d4edce | #8e5224 | #056070 | #0f190c |
| Wet Paint: candy, playful, light, medium | #fecee8 | #02736e | #941862 | #201019 |
| Ringhop: space, heroic, dark, medium | #131c40 | #f4a437 | #95dcff | #eef2fc |
| Topple Crew: workshop, playful, light, medium | #ffd5b4 | #0465af | #873d02 | #201308 |
| Beam Blend: abstract, mechanical, dark, low | #0d151c | #f19f91 | #60eae2 | #ebf3fc |

**Results:**
- **Contrast: every example passes.** Text on `bg` and `surface` is 12 to 17:1, muted text 5 to 10:1, the label on `primary` 5.7 to 9.7:1 and `accent` titles 5.7 to 13:1 (minimum 3:1 for large text).
- **Distinctness: the check works, and it flags a real crowding problem.** Beam Blend collides with Abyss Serpent (`bg` distance 0.034, `primary` 0.037) and nearly with Ringhop. Dark, low-chroma backgrounds sit close together whatever the hue. Honest consequence: a dark navy game is the hardest look to keep distinct, which is exactly what the five template games show today. Options: allow at most a few dark backgrounds per hue family, or make new games light mode or high-chroma unless the brief justifies dark navy.
### Rendered test (title, play and game-over screens)

Run with `node scripts/design/render-preview.mjs` then `node scripts/design/screenshot-preview.mjs`. These are **HTML mock-ups drawn from the theme roles, not the real games**: they show whether the roles work together, not what a finished game looks like. Images in [design-previews/](design-previews/): [Moonlit Fang](design-previews/moonlit-fang.png), [Sprout Empire](design-previews/sprout-empire.png), [Wet Paint](design-previews/wet-paint.png), [Topple Crew](design-previews/topple-crew.png), [Ringhop](design-previews/ringhop.png).

- **What works:** the five themes are clearly different from each other, text is readable everywhere, and the one-primary-button hierarchy is obvious. A light farm theme, a pink candy theme and an indigo space theme feel like different games, which the five template games do not.
- **Two problems found and fixed in the rules:** the game-over dimmer went muddy brown or mauve on light themes (now a dark tint at lightness 0.18), and a derived secondary hue gave ugly buttons, such as sickly green next to gold on Moonlit Fang (now a calm tint of the seed hue).
- **Object colours were the weak part** (evenly spaced hues looked like confetti). Replaced by the material table in section 3b; the images now show it.
- **Not yet checked:** a real game in a derived theme, and a person's view of the hue choices.


### 3b. Object colours: materials

Objects are coloured by what they are made of, not by position on the colour wheel. My first version spread four hues evenly around the wheel, and the render looked like random confetti (olive, brick, lavender with no meaning). Now there is a library of 16 materials, and each setting picks four.

| Material | Hue | Chroma | | Material | Hue | Chroma |
|---|---|---|---|---|---|---|
| wood | 55 | 0.09 | | brick | 35 | 0.12 |
| stone | 80 | 0.02 | | slime | 125 | 0.17 |
| metal | 250 | 0.03 | | crystal | 300 | 0.15 |
| water | 235 | 0.12 | | glow | 195 | 0.15 |
| grass | 140 | 0.13 | | rust | 45 | 0.10 |
| sand | 85 | 0.09 | | bone | 95 | 0.03 |
| fire | 40 | 0.19 | | cloud | 235 | 0.02 |
| ice | 215 | 0.06 | | gold | 90 | 0.15 |

**Default four per setting** (most prominent first; a brief can override with its own list):

| Setting | Materials | | Setting | Materials |
|---|---|---|---|---|
| space | metal, glow, crystal, gold | | ruins | stone, crystal, gold, glow |
| sea | wood, water, metal, gold | | neon | metal, glow, crystal, fire |
| sky | cloud, wood, grass, gold | | workshop | wood, metal, gold, water |
| forest | grass, wood, water, gold | | cosy | wood, grass, gold, fire |
| desert | sand, brick, water, grass | | swamp | slime, wood, stone, gold |
| fire | stone, fire, rust, gold | | candy | crystal, gold, glow, fire |
| ice | ice, stone, fire, water | | abstract | glow, gold, crystal, grass |

**Rules applied at derive time:**
1. The material's hue is pulled 15% toward the theme's seed hue, so materials sit well against the background.
2. Chroma is scaled by energy (low 0.75, medium 1, high 1.2).
3. Lightness is moved until the colour has at least 3:1 contrast against `bg` (the WCAG minimum for graphics).
4. If two of the four are within 0.07 of each other in OKLab, the later one's lightness is moved (smallest step first) until they are apart and still pass 3:1.

**Results:**
- All 28 combinations (14 settings, dark and light, medium energy) pass: 3:1 against `bg` and every pair at least 0.07 apart.
- The first draft of the default sets did **not** pass: stone and bone, wood and rust, wood and stone, metal and stone, ice and metal, and wood and brick were too close to tell apart. The check caught them, and I changed the sets (for example swapping bone for glow in ruins).
- **Known weakness:** on light backgrounds a material that is naturally light (gold, sand) has to be dark to reach 3:1, so gold becomes mustard-olive in Sprout Empire and Topple Crew. If that looks bad, light themes need a deeper-tint background or an outline on objects instead of a flat fill.
- The updated mock-ups label each object with its material.

### 3c. Typography

**Rule:** one display font per mood (titles, buttons, HUD numbers) plus one shared body font. Body text is always Nunito 600. All fonts are **OFL-1.1** (free to bundle and ship), **latin subset, woff2**, and loaded from npm packages (`@fontsource/*`, v5.3.0). Sizes are measured from the real files (25 Nov 2026).

| Mood | Display font (weight 700) | Title case | Letter spacing | Display KB | Total with body KB |
|---|---|---|---|---|---|
| calm | Quicksand | as written | 0 | 14 | 30 |
| tense | Barlow Condensed | UPPER | 0.04em | 21 | 37 |
| playful | Fredoka | as written | 0 | 15 | 31 |
| cosy | Baloo 2 | as written | 0 | 18 | 34 |
| eerie | Cinzel | as written (it draws small caps) | 0.03em | 14 | 30 |
| heroic | Oswald | UPPER | 0.03em | 12 | 28 |
| mechanical | Chakra Petch | UPPER | 0.06em | 9 | 25 |

Body font: Nunito 600, 16 KB.

**Type scale** (design units; the game canvas is 1280 x 720): title 88, heading 52, button 40, body 32, caption 31, legal 31. **Nothing the player must read goes below 31**: that is 14 px on an iPhone 15 in landscape (852x393, scale about 0.47), the size the display test enforces (#27). The legal line is on the page under the canvas, not drawn in it.

**Budget:** at most 60 KB of fonts per game (display plus body). The worst case here is 37 KB, which is about 2.4% of the 1,536 KB gzip build budget. woff2 is already compressed, so gzip adds nothing.

**Limits to know about:**
- **Latin characters only.** Other scripts fall back to the system font. Fine for English games; a localisation would need a wider subset.
- **Load order.** Pixi `Text` draws with whatever font is loaded at that moment. Fonts must be loaded (`document.fonts.load`) before the first screen is drawn, otherwise the first frame uses the fallback font. This is a build task, not tested yet.
- **Licence file.** OFL requires shipping the licence text with the font. Each `@fontsource` package includes it, and the build should copy it next to the fonts.
- Today every game uses the system font, so none of this is in a real game yet.

### 3d. Shape language

Shape comes from the mood, like type. Values are in design units (1280 x 720).

| Mood | Button radius | Panel radius | Outline | Bottom lip | Hard shadow | Object rounding |
|---|---|---|---|---|---|---|
| calm | 44 (pill) | 36 | none | none | none | 0.40 |
| tense | 8 | 10 | 3 | none | 6 | 0.10 |
| playful | 28 | 32 | 5 | 8 | none | 0.30 |
| cosy | 24 | 30 | none | 6 | none | 0.35 |
| eerie | 12 | 14 | 2 | none | none | 0.15 |
| heroic | 16 | 18 | 4 | 6 | 4 | 0.20 |
| mechanical | 4 | 4 | 2 | none | none | 0.05 |

- **Outline:** stroke width on titles, buttons, panels and objects, in a dark ink colour (`text` on light themes, the dark overlay tone on dark themes).
- **Bottom lip:** a darker band under a button (the primary colour mixed 30% toward black), which gives a toy, pressable look.
- **Hard shadow:** an offset black shadow at 45% opacity with no blur (blur needs filters in Pixi and costs frame time).
- **Object rounding:** corner radius as a fraction of an object's shorter side (0 square, 0.5 pill or circle).
- **Fixed for every game:** buttons are at least **88 design units tall** (the project's tap-target rule), secondary buttons may be smaller only if they are not the main action; the pause button is 88 x 88.

### 3e. Rendered test (seven themes with real fonts and shapes)

Run `node scripts/design/fetch-fonts.mjs`, then `render-preview.mjs`, then `screenshot-preview.mjs`. Still **HTML mock-ups, not the real games**, but now using the real font files and the shape rules. Images in [design-previews/](design-previews/): [Moonlit Fang](design-previews/moonlit-fang.png) (eerie), [Sprout Empire](design-previews/sprout-empire.png) (cosy), [Wet Paint](design-previews/wet-paint.png) (playful), [Topple Crew](design-previews/topple-crew.png) (mechanical), [Ringhop](design-previews/ringhop.png) (heroic), [Abyss Serpent](design-previews/abyss-serpent.png) (tense), [Beam Blend](design-previews/beam-blend.png) (calm).

- **The seven look like seven different games.** Compare the pill buttons and soft Quicksand of Beam Blend with the sharp condensed caps of Abyss Serpent, the chunky outlined toy buttons of Wet Paint and the engraved caps of Moonlit Fang. This is the "own look per game" goal, achieved from the mood alone.
- **One bug found and fixed in the preview** (not in the design): font names in double quotes cut off the style attribute, so the first render showed no fonts or shapes. Noted because the first render looked plausible without them, which says colour alone carried much of the look.
- **Weak spots:** the mono-weight display fonts (700 only) have no lighter option for secondary headings; the legal footer at 20 units is tiny on a phone; the play-screen objects are generic rectangles, so shape language is only tested on UI and simple blocks, not on real characters or scenery.

## 4. Automated checks (run per game, fail the build or a lint step)

| Check | Rule | Why |
|---|---|---|
| Font budget | Display plus body fonts at most 60 KB per game; fonts only from the allowed list in 3c | Keeps within the load budget and licence-safe |
| Minimum text size | No player-readable text below 31 design units | Phone readability (14 px at 852x393) |
| Tap target | Every button at least 88 design units tall | The project's tap-target rule; the current shared Button is 84 |
| Text contrast | `text` on `bg` and `surface` at least 4.5:1; `textMuted` at least 4.5:1; `onPrimary` on `primary` at least 4.5:1 (3:1 only for text 24 px and above, bold) | Readability on phones in sunlight; portal reviewers and accessibility |
| Role separation | `primary`, `accent`, `secondary` pairwise colour distance above a minimum; `positive` and `danger` distinguishable under red-green colour-blind simulation | No two roles that look the same |
| Portfolio distinctness | `bg` plus `primary` of a new game must differ from every existing game by a minimum OKLCH distance | Stops the look-alike problem found in the audit |
| Thumbnail test | Render the title screen at 315 x 250 (itch thumbnail size) and compare dominant colours with the other games | Portal pages show tiny covers side by side |
| No raw hex in game code | Games read colours through the theme | Keeps roles authoritative and lets covers and art re-use them |

## 5. Evidence this is needed (from screenshots and code, 25 Nov 2026)

- **Five games look the same on the title screen.** Abyss Serpent, Moonlit Fang, Perfect Drop, Sprout Empire and Wet Paint use the same layout: dark navy or violet background, yellow outlined title, white centred text, green pill `Play` button. Only the title text and a slight background shade differ. This is the copied template.
- **Games that were designed individually look distinct and better:** Wobble Wheels (light sky, pink title, orange button), Topple Crew (daylight scene with props), Floppy Knights (dusk silhouette castles) and Ringhop (stars and orbit rings). These show what a per-game look should reach.
- **Contrast failures exist.** Using colour pairs found in the code (they may not be used together everywhere): white on Merge Dock's green button `#3fbf6a` is **2.37:1**, below even the 3:1 large-text minimum. White on Beam Blend's blue button `#2f7fd0` is **4.14:1**, below 4.5:1 and acceptable only because the label is large and bold. By contrast, the template's dark label on its green button is 12.05:1 and Ringhop's dark label on yellow is 13.14:1.
- **Side bug seen while capturing:** Sprout Empire's `iphone-15-landscape` screenshot shows a lighter purple strip on the right (the page background `#2a1f4a` against a darker game area). It is a background mismatch, not part of the design system, but a theme `bg` role would remove this kind of mismatch.

## 6. Status of the original to-do list (26 Nov 2026)

1. **Seed table:** done, rendered as mock-ups (section 3) and used by 20 games. The hue choices were not reviewed by a person; the portfolio check keeps them apart and readable.
2. **Typography:** done (3c): 7 display fonts plus Nunito, 25 to 37 KB per game, OFL licensed, loaded before the first draw in all 20 games (`loadThemeFonts`).
3. **Shape language:** done (3d), and the character and scenery rules are in [art-rules.md](art-rules.md). Those rules have not yet been applied back to Moonlit Fang's roofs or Wobble Wheels' buggy.
4. **UI components:** done: `Button` (kind, size, icon), text styles, `drawPanel`, `EndPanel`, `MuteButton` read from the theme. Some older games still draw their own compact buttons.
5. **Design brief template and agent workflow:** done: the game-level brief and the steps are in [new-game-checklist.md](new-game-checklist.md); the per-object art brief and the review checklist are in [art-rules.md](art-rules.md).
6. **Check script:** done: `check-portfolio.mjs` and `check-source.mjs` run locally (no CI).
7. **Pilot:** the system was first applied by restyling the 16 existing games, then to the four newer games (Blast Chain, Block Spin, Hold Still, Tidal Merge) after they were built, so no game has yet been designed from its brief before its first line of code. The first new game should be the true end-to-end test.

## 7. Applied to the first 16 games (25 Nov 2026)

All 16 games were restyled onto the system: each has a brief in [scripts/design/briefs.mjs](../scripts/design/briefs.mjs), a generated `src/theme.ts`, bundled fonts in `public/fonts`, and reads colours, fonts and shapes through `@bg/core` (`Button`, `displayStyle`, `bodyStyle`, `drawPanel`, `objectRadius`, `loadThemeFonts`). Wobble Wheels (Three.js with HTML menus) uses a local themed stylesheet instead.

**How to add or change a look:** edit the game's brief, then `node scripts/design/fetch-fonts.mjs`, `node scripts/design/check-portfolio.mjs` (all briefs must stay distinct), `node scripts/design/apply-briefs.mjs <folder>`. `tune-briefs.mjs` suggests the smallest `hueShift` and `actionShift` when two games collide.

**What the portfolio check found:** with 14 settings and 7 moods, 13 of 120 game pairs collided at first (mostly dark navy games). Eight briefs needed a hue shift (`hueShift` 15 to 45, `actionShift` -15 to -120) to separate. Expect more tuning as games are added: at 20 games the dark-navy family is the crowded one.

**Results:** 71 test files and 823 tests pass, typecheck is clean, layout tests pass for all 16 (the #27 text-size known issue for Ring Keep, Merge Dock and Topple Crew is still real: small labels on an iPhone 15 in landscape). JS grew 2.6 to 6.6 KB per game; fonts add 25 to 41 KB per game.

**Deliberate exceptions to "no raw hex":** `#000000` for shadows and translucent backings; Beam Blend's red, green, blue and mix beam colours (they carry game meaning, with pattern and shape cues kept); each `index.html` page background (HTML cannot import the theme).

**Meaning colours:** where colour carries meaning (Isle Rivals ownership, Floppy Knights' knights, Ring Keep's towers and enemies, Merge Dock's cargo, Topple Crew's blocks, Wet Paint's tiles), colours come from the theme and every pair also has a shape or pattern cue.

**What the restyle showed us:**
- Agents consistently needed a screenshot driver beyond the title screen. `scripts/design/tour.mjs` covers title, play and pause for most games; puzzles, shops and win screens still need a throwaway script.
- The shared Playwright server port (4399) silently answers with another process's build when several runs overlap. Give every run a unique `DISPLAY_TEST_PORT`.
- Weakest results: Moonlit Fang's rooftops and Wobble Wheels' small buggy (character and scenery rules, #137); Merge Dock and Topple Crew needed workarounds because some material colours are too close (#136).

**Update 26 Nov 2026:** the four newer games now have briefs and use the theme (#135); the small-label text-size issue is fixed (#27); some screens were still never viewed (listed in #139).

## Design checks (#136), run locally; there is no CI

- `node scripts/design/check-portfolio.mjs`: contrast per theme, the four materials a game uses at least 0.07 apart (overrides included), type scale at least 31, and no two of the 20 games looking alike.
- `node scripts/design/check-source.mjs`: each game's `index.html` background equals its theme background, each `theme.ts` matches its brief (nothing hand-edited, no stale type scale), and raw hex colours in game code may not grow past `scripts/design/hex-baseline.json` (now 0 everywhere except Beam Blend's beam table, 7). Colours belong in the theme; run `--update` only after removing some.
- `apply-briefs.mjs` writes `theme.ts`, copies fonts and sets the `index.html` background.

## The four newer games (#135)

Blast Chain (neon, playful, dark, high, action shift 60), Block Spin (workshop, calm, dark, medium, action shift 15), Hold Still (swamp, tense, dark, high, action shift 15) and Tidal Merge (ice, heroic, dark, medium, action shift -120) have briefs, generated themes and fonts, and use theme colours, themed buttons and the type scale. Scrapyard Climb (folder `stunt-builder`) now has its real title and a workshop setting.

Art rules for characters and scenery, the agent design brief and the review checklist: [art-rules.md](art-rules.md).

## 8. Shared helpers in `@bg/core` (#216, #218, #220, #222, #223, #224)

Added 27 Nov 2026. The look of a game was colours, fonts and shapes; this section adds what was missing to make it look *made*: depth, scenery, motion, HUD pieces, layout and a visual gate. Each is chosen from the game's **mood** (`moodOf(theme)`, worked out from the theme's display font, so no theme needed regenerating) and takes colours only from the theme. Pixi-free tokens import from `@bg/core/tokens`.

| Area | API | What it does |
|---|---|---|
| Depth (#216) | `depthOf`, `drawLitRect`, `drawLitCircle`, `drawGlow`, `drawHighlight`, `drawShadow`, `drawVignette`, `moodGradient` | Per mood: eerie = rim glow, strong vignette, no shadow; playful = top highlight and hard shadow; calm = soft stacked shadow and a sky gradient. Plain shapes with alpha, **no filters, no blur**; the worst case is 8 extra shapes per object (`depthShapeCost`, tested). Gradients need a canvas, so with no DOM (tests) they fall back to the flat colour |
| Backdrops (#218) | `new Backdrop(theme, setting, seed, { only, horizon, w })`, pixi-free `backdropLayers` | Seeded scenery for all 14 settings in three layers (far, middle, near) with parallax `scroll(x)`: skylines, gabled towns, waves, trees, dunes, peaks, hills, clouds, stars, moon. Same seed gives the same picture. The roof rule from art-rules.md (gable height 0.45 to 0.6 of width, 8% overhang) is a unit test |
| Motion (#220) | `motionOf`, `pressTween`, `scorePop`, `enterTween`, `squashScale`, `ScreenTransition`, `materialBurst` | Per-mood easing, durations (fast, base, slow), squash, press scale and pop size. Transitions: fade, slide, wipe, iris (mood picks one). `materialBurst` has recipes for wood, water, stone, metal, fire, slime, glow and gold, coloured from the theme |
| HUD and icons (#222) | `ScorePill`, `Lives`, `ProgressBar`, `Toast`, `drawIcon` (13 icons) | Themed components 64 units tall (fits the 88 high HUD band). Icons are a few polygons and circles in one colour |
| Layout (#223) | `SPACE`, `SAFE`, `titleLayout`, `playLayout`, `endLayout` | Spacing scale 8 / 16 / 24 / 32 / 48 / 64 / 96. Safe zones: 24 edge margin, HUD band, pause button, thumb corners. Templates return rectangles; tests check they stay in the field, buttons are 88 tall and nothing overlaps |
| Visual gate (#224) | [visual-quality-rubric.md](visual-quality-rubric.md), `scripts/design/critique-shots.mjs` | Scores hierarchy, depth, cohesion and thumbnail read from title, play and end screenshots at three sizes. Pass is 8 of 12 with no 0 |

**What a first application taught (Moonlit Fang, #225):**
- Scenery colours from the art rule "far = mix(bg, surface, 0.5)" were **invisible** on a dark theme whose surface is barely lighter than its background (Moonlit Fang: `#210314` vs `#331224`). The backdrop generator now lifts the far and middle bands toward the text colour by 5% and 9% on dark themes. Rule changed in art-rules.md.
- A backdrop's skyline must stand **above** the play objects' top edge, or the play columns hide it; the `horizon` option places it.
- The first screenshot script scored a title screen three times because it could not press Play (button boxes include the origin; the script now clicks the label text, as `tour.mjs` does). A gate that silently scores the wrong screen is worse than none, so the script reports whether it reached the end screen.
- **Stale build trap:** `e2e/serve.mjs` serves `games/<folder>/dist-display` in preference to `dist`. Three capture rounds on Moonlit Fang showed the *old* game because `dist-display` was from earlier in the day, and the script reported success. `critique-shots.mjs` now rebuilds `dist-display` itself. Any ad hoc screenshot run must do the same.
