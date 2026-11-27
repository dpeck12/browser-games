# Visual quality rubric (the gate for how a game looks)

Written for: whoever (or whichever agent) finishes a game and has to say whether it looks good enough to ship. Part of the design system (#102, #224). It replaces the thin 0 to 2 line 12 in [game-quality-framework.md](game-quality-framework.md), which had no way to fail a flat game that passed every number.

The numeric checks (`check-portfolio.mjs`, `check-source.mjs`, the layout tests) say a game is **legal and readable**. This rubric says whether it **looks made**. A game must pass both.

## How to run it

1. Build the game, then `node scripts/design/critique-shots.mjs <folder>` (PowerShell, repo root). It screenshots the **title, play and end** screens at three sizes: desktop 1280 x 720, phone landscape 852 x 393 and thumbnail 315 x 250. Output goes to `test-results/critique/<folder>/`: the PNGs, `contact-sheet.png` and `critique.md`.
2. **Look at `contact-sheet.png` and the PNGs** (open them; do not score from the numbers). Fill in the four scores in `critique.md`, each with a dash and one line of evidence naming the screenshot.
3. `node scripts/design/critique-shots.mjs --check test-results/critique/<folder>/critique.md`. It fails on a missing score, thin evidence, a total under 8, or any dimension at 0.
4. Fix what the "Fixes" list says and run again. Keep the passing `critique.md` with the game's design doc.

If the run does not reach the end screen by itself the script says so; capture that screen by hand and score from it.

## The four dimensions (0 to 3 each, total 12, pass at 8 with no 0)

Anchors are what you must be able to point at, not feelings.

### hierarchy: can the eye find the one thing that matters?

| Score | Anchor |
|---|---|
| 0 | Title, buttons, player and hazards all have the same weight; you cannot say where to look first |
| 1 | The main call to action or the player is findable but competes with at least one other element of similar size or brightness |
| 2 | One clear focal point per screen (title screen: title then Play; play screen: the player, then what hurts or rewards it; end screen: result then retry), with a visible second level |
| 3 | As 2, **and** it holds at the phone size: the focal point is still the first thing seen at 852 x 393 and the main button is the biggest or brightest control |

### depth: does it look lit, or flat fills only?

| Score | Anchor |
|---|---|
| 0 | Flat fills on a flat background; nothing has a shadow, highlight, glow or layer behind it |
| 1 | Some depth on UI (button lip, panel) but the play field is flat |
| 2 | Play objects have the mood's depth (see `depthOf` in `@bg/core`) **and** there is a backdrop with at least two layers behind the play field |
| 3 | As 2, and the depth helps the read: objects stand out from the scenery, scenery is quieter than play objects, and the effect still looks right at 315 x 250 |

### cohesion: does it look like one game, made on purpose?

| Score | Anchor |
|---|---|
| 0 | Mixed styles: a flat UI over detailed art, system-font text in places, or colours outside the theme |
| 1 | Colours and fonts come from the theme, but shapes, outline widths or icon styles differ between screens |
| 2 | One style across title, play and end: same outline, corner rounding, font and icon set; motion matches the mood |
| 3 | As 2, **and** it would look wrong in another game's theme (it uses this game's materials and shape language, not a generic template) |

### thumbnail: does it read at 315 x 250?

| Score | Anchor |
|---|---|
| 0 | At 315 x 250 you cannot tell what the game is or find a subject; or it is one colour bucket |
| 1 | You can tell it has a subject but not what the game is, or it looks like another of our covers |
| 2 | Subject, mood and a title or distinctive shape are readable; different from the other covers at a glance |
| 3 | As 2, and you would click it among four competitors: strong silhouette, contrast between subject and background, and nothing important cut off |

The script's colour-bucket numbers are only a hint for 0 and 1 on this dimension and for flatness in `depth`.

## Rules for the critique

- Score what is on screen, not what the code does. A glow that is drawn but invisible scores nothing.
- A 3 needs the evidence line to name the thing that earns it. If you cannot, it is a 2.
- The critic must not be the agent that drew the art when a second agent is available; otherwise say so in the file. (An agent marking its own work will find it good.)
- Re-score after any change that touches the look. A critique older than the last visual change does not count.
- A fail blocks shipping a **new** game; for an existing game it opens a board item with the fixes list.

## Where it sits

`docs/new-game-checklist.md` step "review" runs this after the art review checklist in [art-rules.md](art-rules.md). The design doc for each game ([design-doc-criteria.md](design-doc-criteria.md)) links to its latest passing critique.
