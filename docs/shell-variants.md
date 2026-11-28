# Shell variants

Ticket #252 (parent #240). Written 2026-11-28. Code: `packages/core/src/shell/`, a Pixi-free entry imported as `@bg/core/shell`.

A **shell** is the outer flow of a game: what the player meets before, between and after play. Until now all 20 games shared one flow (title with Play, play screen with HUD and goal bar, result panel). This page lists the five shells, what each keeps, which game uses which, and what is built.

## The shared parts every shell must keep

Portals check these, so no shell may drop them. `missingFeatures` in `spec.ts` and a test enforce it.

| Part | Why |
|---|---|
| Pause with Resume and a way home | GamePix rejected a pause menu with only Resume (#231, PR4) |
| Mute | Portal rule, and the player's saved choice |
| RunBreaks for ads | No direct ad calls (ticket on RunBreaks routing) |
| The portal SDK hooks | Pause on ad, portal mute |
| A save that survives blocked or corrupt storage | `SafeStorage` and the save robustness tests |

## The five shells

| Shell | Renderer | Orientations | Screens | Best for | Status |
|---|---|---|---|---|---|
| Classic | Pixi | landscape | title, play, pause, result | arcade, physics, action | Exists (all 20 games) |
| Hub or map | Pixi | landscape | title, map, play, pause, result | match-3, level puzzles, restoration or collection meta | Progress model built (`hub.ts`); the drawn map is built with the first game that uses it |
| Instant start | Pixi | landscape, portrait | play, pause, result | endless, one-button arcade | Described only; no code yet (see "Not built") |
| Session and daily | Pixi | landscape | title, play, pause, result, history | timed rounds, daily puzzle, score race | Title text model built (`session.ts`); the drawn title is built with the first game that uses it |
| Text-first | DOM | landscape, portrait, any | title, scene, pause, result, journal | narrative, trivia, card, word with keyboard | Controller and DOM binding built (`text-shell.ts`, `dom.ts`) |

## Which game uses which

From `GAME_SHELLS` in `spec.ts`, checked by `validateChoices` (the shell must support the game's declared orientation, and every choice needs a reason). Games not listed use Classic.

| Game (working title) | Shell | Declared orientation | Reason |
|---|---|---|---|
| Hearthwick (#241) | Hub or map | landscape | The village map is the meta: the player returns to it after every level |
| Cinderdeck (#242) | Classic | landscape | A run is a straight path of fights; a vault screen is added by the game |
| The Last Ferry (#243) | Text-first | any | Scene text and choice buttons; needs reflow, text scaling, a screen reader |
| Letterfall (#244) | Session and daily | landscape | The daily board and the streak lead the title; rounds are short |
| The Brass Oracle (#245) | Text-first | any | Question text, four answer buttons and a clock; the same pieces as Last Ferry |

One thing is open: a competing trivia doc, `dead-air.md`, exists, and the board housekeeping session is deciding between it and The Brass Oracle. Both would use the text-first shell, so this table does not change either way, except for the name.

## What is built, and how it is tested

All in `packages/core/src/shell/`, covered by `shell.test.ts` (38 tests, run with `npx vitest run packages/core/src/shell` from PowerShell).

| Module | What it does | Tested |
|---|---|---|
| `spec.ts` | The registry above as data, `missingFeatures`, `validateChoices`, `GAME_SHELLS` | Yes: at least 3 non-classic shells, every shell keeps every shared part, the five games are consistent, "any" orientation is DOM-only |
| `reveal.ts` | Typewriter text at a set rate, skip, pause, code-point safe | Yes: rate, fractions across frames, skip, pause, emoji, instant |
| `countdown.ts` | A pausable countdown that expires once, can be turned off | Yes: warn stage, one expiry, pause, disabled, stop |
| `text-shell.ts` | One scene of text with choices and an optional timer: complete-text-first, one choice then lock, destructive confirm, timeout takes the default choice, keys 1 to 9, pause | Yes: 11 tests. A test caught a bug where the frame that finished the text also spent time on the new clock |
| `session.ts` | Title lines for the streak and the daily from a two-method view of `Meta` | Yes: new, at-risk, protected, played today, broken, daily done |
| `hub.ts` | Map nodes as locked, open or done; group progress; the next node; a 0 to 1 fraction for colour or lighting | Yes: order, stars, groups, bad values, finished, open-all, empty |
| `dom.ts` | Draws a `TextShell` snapshot as a page: `button` choices, an `aria-live` region filled once, a `progress` timer with a text label, a pinned choice area, a text scale variable, safe-area padding, pause on a hidden tab | **No unit test** (the test environment has no DOM). It is typechecked. It is proven by the display test of the first game that uses it |

`session.ts` takes a structural `MetaView`, so it does not import `meta.ts` and does not break if #249 renames other methods. It does depend on `Meta.streak()` returning `count`, `grace` and `status`, and `Meta.daily()` returning `done` and `best`, as the file stands on 2026-11-28.

## Not built, and why

- **The Pixi shells' drawn screens** (the map, the session title). They need a game to draw for, and the first game that uses each will build it. The logic they read is built and tested.
- **The instant-start shell.** It is the simplest (skip the title, restart on loss), but no planned game needs it, so building it now would be unused code. It is in the registry so a game can pick it, and `validateChoices` accepts it.
- **A shared DOM pause overlay.** `dom.ts` pauses on a hidden tab, and `TextShell` has `pause` and `resume`, but the visible Resume and Home overlay is the game's. The Pixi `PauseMenu` (#231) cannot be used in a DOM game; a DOM version should be added when the first text-first game is built, and the pause check in `e2e/pause.spec.ts` must accept it.
- **Per-game portrait testing.** The ticket asks to test portrait against landscape per game. That belongs to each game's display test; only the text-first shell declares "any".

## How a game picks a shell

1. Choose a kind from `SHELLS` and add the game to `GAME_SHELLS` with an orientation the shell supports and a reason. `validateChoices` fails the test run if the orientation is unsupported or the reason is missing.
2. Import from `@bg/core/shell` (DOM and logic) or `@bg/core` (Pixi parts).
3. Keep the shared parts in the table above. The shell registry guarantees the shell provides them; the game must still wire them.
4. Declare the orientation to the portal as the registry says. "any" must be accepted by the portal submission check (the ticket "PR5: declared orientation must match the game"); this is not yet confirmed.
