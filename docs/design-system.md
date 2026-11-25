# Design system (draft, 25 Nov 2026)

Ticket: [#102](https://github.com/dpeck12/browser-games/issues/102). Evidence: [design-audit.md](design-audit.md).

**Decisions made (Dan, 25 Nov 2026):** each game gets its **own look**, generated from shared rules. **AI and agents create the art using tools**, so every rule below has to be something an agent can follow and a script can check.

**Status:** this file holds the colour roles and the derivation method only. Typography, shape language, UI components and the design brief template come next (see the end).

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

## 4. Automated checks (run per game, fail the build or a lint step)

| Check | Rule | Why |
|---|---|---|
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

## 6. Still to do

1. **Seed table:** first draft done and rendered as mock-ups (section 3). Needs Dan's review of the hue choices. Material table done (section 3b); needs your review of the setting-to-material choices.
2. **Typography:** an allowed set of free-licence fonts per mood, bundled and checked against the 5 s load budget.
3. **Shape language:** corner radius, outline weight, shadow and highlight rules per mood, so generated art matches the UI.
4. **UI components:** shared `Button`, text style, panel and HUD in `packages/core`, reading from the theme.
5. **Design brief template and agent workflow:** one page that an agent fills in and turns into theme, covers and art, plus a checklist for reviewing generated art (consistent style, not generic, matches theme).
6. **Check script** (`scripts/`): contrast, role separation and portfolio distinctness from section 4.
7. **Pilot** on the daily puzzle ([#97](https://github.com/dpeck12/browser-games/issues/97)), and restyle the five template games as a test of the rules.
