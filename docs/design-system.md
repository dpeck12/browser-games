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
| `overlay` | Pause and game-over dimmer | Derived: `bg` darkened, alpha 0.75. One rule, not ten tints |
| `text` | Body text and titles | Near-white on dark `bg`, near-black on light `bg`, tinted slightly toward the seed hue |
| `textMuted` | Hints, footer, secondary labels | `text` mixed 35% toward `bg` (must still pass contrast) |
| `primary` | The one main call to action (Play), progress, the player | Chosen from the brief, hue at least 40 degrees from `bg` |
| `onPrimary` | Label on a `primary` button | Whichever of `bg` or `text` passes contrast |
| `accent` | Titles, score, highlights, rewards | Hue 120 to 180 degrees from `primary` |
| `secondary` | Second button and secondary actions | `primary` hue shifted 30 to 60 degrees |
| `positive` | Success, gain, health | Fixed green family, lightness matched to the theme |
| `danger` | Hazards, losing, damage | Fixed red family, lightness matched to the theme |
| `entity1`..`entity4` | The game's own objects (units, tiles, pieces) | Up to four hues spread evenly around the seed, equal chroma and lightness so none dominates |

Notes:
- **Mode** (`dark` or `light`) is a brief choice and flips the lightness rules. Today the portfolio is 8 of 15 dark navy or violet; the brief should make that a deliberate choice.
- `positive` and `danger` keep recognisable hues in every theme so meaning never depends on the seed, and the checks below also keep them distinguishable for colour-blind players (never rely on red versus green alone; pair with an icon or shape).
- The colour space for the derivation is **OKLCH** (lightness, chroma, hue), because equal steps look equal. That is what makes "8 points lighter" and "hue 40 degrees away" meaningful and repeatable by a script or an agent.

## 3. From brief to seed

The brief is four short answers per game:

1. **Subject and setting** (for example "rooftops at night", "harbour at dawn", "toy construction site").
2. **Mood** (one or two words from a fixed list: calm, tense, playful, cosy, eerie, heroic, mechanical).
3. **Mode** (dark or light).
4. **Energy** (low, medium, high), which sets how saturated `primary` and `accent` are.

A lookup maps subject and mood to a **seed hue** and a **chroma band** (for example eerie plus night gives a blue-violet hue with low chroma `bg`, calm plus sea gives teal). The lookup is a table in the repo, so an agent applies the same mapping every time. The table is the part that needs the most design judgement and is the first thing to draft with you.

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

1. **Seed table** (subject and mood to hue and chroma): draft with Dan.
2. **Typography:** an allowed set of free-licence fonts per mood, bundled and checked against the 5 s load budget.
3. **Shape language:** corner radius, outline weight, shadow and highlight rules per mood, so generated art matches the UI.
4. **UI components:** shared `Button`, text style, panel and HUD in `packages/core`, reading from the theme.
5. **Design brief template and agent workflow:** one page that an agent fills in and turns into theme, covers and art, plus a checklist for reviewing generated art (consistent style, not generic, matches theme).
6. **Check script** (`scripts/`): contrast, role separation and portfolio distinctness from section 4.
7. **Pilot** on the daily puzzle ([#97](https://github.com/dpeck12/browser-games/issues/97)), and restyle the five template games as a test of the rules.
