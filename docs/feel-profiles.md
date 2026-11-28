# Feel profiles

One feel brief per game, so no two games feel alike. Written 28 Nov 2026 for #248 (epic #240). Covers the 20 games in `games/` and the five new games that replace five of them (design docs only, no code yet).

**Companion docs:** [portfolio-matrix.md](portfolio-matrix.md) (genre, input, loop, session, meta, depth), [design-system.md](design-system.md), the per-game docs in [design-docs/](design-docs/README.md).

## How to read this

- **Feel** is what the game does to the player's body and pulse: how they touch it, how fast it asks for decisions, what it looks and sounds like. It is separate from genre. Two puzzle games can feel opposite; two different genres can feel the same.
- **Sources.** Palette is `colors.bg` and `colors.primary` from each game's `src/theme.ts` (real values, 28 Nov). Music is the preset in `packages/core/src/music-presets.ts` (key, mode, bpm). Juice is which shared helpers the game's `play.ts` actually uses (`Shake`, `Particles`, `HitStop`, `Tween`). Input, pacing and session come from each game's design doc, section 0 and 1.4. Anything marked "proposal" is from an intent doc and is not built.
- **What is not known.** I have not played the games for this brief. Tempo and pressure labels are my reading of the design docs, not measured. Juice is "which helpers are used", not "how strong". Loudness and real session lengths are unknown for most games (the docs say so). Confirm each label by self-play before using it to cut or change a game.
- **Merge Dock** uses recorded sound and music (`games/merge-dock/src/sound.ts`, `music.ogg`) because Playgama rejects synthesised audio. Every other game synthesises its effects and music in code.

## Feel profile: the fields

| Field | Values |
|---|---|
| Tempo | calm, steady, medium, frantic |
| Pressure | untimed, soft (escalates or has a threat, no clock), timed (a clock decides) |
| Session shape | instant (a run under a minute, restart at once), session (5 to 15 minutes, a few rounds), long-form (returns over days, saved progress) |
| Input rhythm | what the thumb does and how often: one tap, hold and release, drag, swipe, tap-and-wait |
| Palette family | the background and accent, and whether the game is light or dark |
| Sound character | music bpm and mode, plus the effect timbre where the doc states one |

## Targets for the set

From #248: the set should cover the range. Counts below use my labels in the tables, and count the portfolio **after** the five replacements land (#246 retires the old five).

| Target | Wanted | Today (20 games) | After replacements (20 games) | Verdict |
|---|---|---|---|---|
| Calm and untimed | at least 4 | 8 (Beam Blend, Blast Chain, Wet Paint, Topple Crew, Block Spin, Pebble Colony, Sprout Empire, Tidal Merge) | 8 (Beam Blend, Blast Chain, Wet Paint, Topple Crew, Block Spin, Pebble Colony, plus new Hearthwick and Last Ferry; Tidal Merge and Sprout Empire go) | Met, with margin |
| Frantic | at least 4 | 3 (Hold Still, Floppy Knights, Moonlit Fang) | 3 to 4 (Hold Still, Floppy Knights, Letterfall; Isle Rivals counts if it is judged frantic) | **At risk.** Moonlit Fang leaves and only Letterfall comes in. Decide Isle Rivals or add one |
| Session-based (5 to 15 min) | at least 3 | most of the puzzle games | adds Hearthwick, Cinderdeck, Last Ferry, Dead Air | Met |
| Long-form (returns over days) | at least 3 | 2 (Pebble Colony, Sprout Empire) | 2 (Pebble Colony, plus Last Ferry's eight endings; Cinderdeck's run unlocks are session-length) | **Short by one.** Ring Keep or Hold Still's shop could be pushed that way |

## Portfolio at a glance

New games are marked **(new)** and are proposals. "Replaces" is from each new doc's Related line. Dead Air and The Brass Oracle are two docs for the same ticket (#245), see the note after the table.

| Game (folder) | Tempo | Pressure | Session | Music (bpm, mode) | Background, accent | Light or dark |
|---|---|---|---|---|---|---|
| Floppy Knights (`ragdoll-duel`) | frantic | timed (30 s round) | instant | 118, mixolydian | #291e45, #0fd3c3 | dark |
| Scrapyard Climb (`stunt-builder`) | medium | soft | session | 108, minor pentatonic | #ffd5b4, #0465af | light |
| Gust (`one-touch`) | steady | soft | instant | 88, major pentatonic | #081822, #ec92e5 | dark |
| Isle Rivals (`territory`) | medium to frantic | timed (240 s) | session | 96, mixolydian | #b1e8fe, #7d45a2 | light |
| Topple Crew (`demolition`) | calm | untimed | session | 100, major | #bfe4ff, #7a6001 | light |
| Ringhop (`orbit-arcade`) | medium | soft | instant | 78, lydian | #131c40, #f4a437 | dark |
| Beam Blend (`light-puzzle`) | calm | untimed | session | 66, major | #1d111e, #9cc685 | dark |
| Merge Dock (`merge-dock`) | medium | timed (tide) | session | 104, recorded track | #c0eefa, #a83634 | light |
| Ring Keep (`ring-defense`) | medium | soft (waves) | session | 112, phrygian | #00270d, #ff9b52 | dark |
| Pebble Colony (`idle-colony`) | calm | untimed | long-form | 60, mixolydian | #22110d, #07d0d8 | dark |
| Blast Chain (`blast-chain`) | calm | untimed | session (daily) | 76, dorian | #371939, #86bafe | dark |
| Block Spin (`block-spin`) | calm to steady | soft (board fills) | session | 92, major | #201308, #95b6fe | dark |
| Hold Still (`hold-still`) | frantic | timed (120 s) | instant to session | 124, phrygian | #021200, #d8b501 | dark |
| Tidal Merge (`tidal-merge`) | steady | soft (tide) | session | 84, lydian | #00242c, #9cb4fe | dark |
| Perfect Drop (`perfect-drop`) | steady, escalating | soft | instant | 102, major pentatonic | #2c1d43, #8bcf23 | dark |
| Wet Paint (`wet-paint`) | calm | untimed | session | 72, dorian | #fecee8, #02736e | light |
| Moonlit Fang (`moonlit-fang`) | medium to frantic | timed (60 s) | instant | 96, minor | #210314, #e9ab2b | dark |
| Sprout Empire (`sprout-empire`) | calm | untimed | long-form | 80, major | #d4edce, #7d5e07 | light |
| Abyss Serpent (`abyss-serpent`) | tense, medium | soft | instant | 70, harmonic minor | #001017, #fe9975 | dark |
| Wobble Wheels (`wobble-wheels`) | medium | soft | session | 120, major | #fed6af, #04764c | light |
| Hearthwick (new, replaces Tidal Merge) | calm | untimed (move limit) | session | about 70, soft plucked piano | proposal: snow #e8eef2, red #c8553d | light |
| Cinderdeck (new, replaces Sprout Empire) | tense | untimed (turn-based, telegraphed attacks) | session (about 15 min run) | about 90, low strings and muted drum | proposal: ash #16130f, teal #39b5a8 | dark |
| The Last Ferry (new, replaces Wobble Wheels) | calm moving to uneasy | untimed (3 optional timed choices) | session, replayable | about 60, drone with water texture | proposal: fog #dfe6e3, red #b8402f | light |
| Letterfall (new, replaces Moonlit Fang) | frantic | timed (90 s) | session (daily) | about 128, marimba and clap | proposal: sunny #ffe9a8, coral #e8505b | light |
| Dead Air (new, replaces Ringhop) | steady | timed (12 s a question) | session | about 100, brushed drums, vibraphone | proposal: violet #1c1230, amber #ffb347 | dark |

**Duplicate #245 doc.** Two intent docs exist for ticket #245, both "replaces Ringhop": [dead-air.md](design-docs/dead-air.md) (commit 8231cd4, the later one) and [brass-oracle.md](design-docs/brass-oracle.md) (commit 1225604, the earlier one). I used **Dead Air** as the #245 game in the table above and the counts, because it is the newer commit and its own table positions it against all four sister games. The Brass Oracle is profiled separately at the end so nothing is lost if Dan picks it instead. Board housekeeping owns the decision. Do not count both.

## Per-game feel briefs (existing games)

Each row: what the finger does, how fast the game asks for decisions, what is on screen, what is in the ears, and the one thing that makes it feel unlike the others.

| Game | Input | Pacing | Juice (helpers used) | Sound | Palette | What makes it feel different |
|---|---|---|---|---|---|---|
| Floppy Knights | Tap to swing, hold to brace. Two states, constant | 30 s rounds, a knockdown every few seconds | Backdrop, Tween (no Shake or Particles in `play.ts`) | 118 bpm mixolydian, a bouncy fight loop | Dark purple, teal | The only physics-comedy duel; the character wobbles, the player does not steer |
| Scrapyard Climb | Hold right half for gas, left half for brake | Long continuous drive, steady throttle management | Shake, Particles | 108 bpm minor pentatonic, grinding | Light peach, blue | Mechanical, junkyard; progress is parts bought between runs |
| Gust | Hold to rise, release to fall | Fixed speed, 14 to 21 s levels, retry in a second | Shake, Particles, Tween | 88 bpm major pentatonic, airy | Dark navy, pink | One input and one variable (height); flow state, no fail pressure beyond a crash |
| Isle Rivals | Drag troops along bridges | 4 minute match, bursts of drags | Shake, Particles | 96 bpm mixolydian | Light blue, purple | Real-time strategy in small doses; the rival has a personality |
| Topple Crew | Place 2 to 3 charges, then one tap to blow | Think, then 3 seconds of spectacle | Shake, Particles, Tween | 100 bpm major, cheerful | Light sky blue, mustard | Planning then payoff; the big noise is the reward |
| Ringhop | Tap to hop out, hold to drop in | 21 to 58 s runs, rapid reaction | Shake, HitStop, Particles | 78 bpm lydian, spacey | Deep navy, orange | Spatial dodging around a planet; the only ring-lane game. Being replaced |
| Beam Blend | Turn mirrors, drag tiles | Slow, thinking, no clock | Shake, Particles, Tween | 66 bpm major, the slowest music in the set after Pebble Colony | Dark plum, green | Quiet puzzle; colour mixing is the visual event |
| Merge Dock | Drag crates together | A ship tide ticks while you merge | FixedStep, Tween | Recorded music at 104, recorded effects | Light cyan, red | The only game with recorded audio; harbour daylight; a visible clock (the tide) |
| Ring Keep | Spin a ring with one finger | Between-wave planning, then waves | Shake, HitStop, Particles | 112 bpm phrygian, martial | Dark green, orange | Single-finger tower defence; drilling rhythm of waves |
| Pebble Colony | Tap a rock, buy machines | Slow burn, numbers rise, returns | Shake, Particles, Tween | 60 bpm mixolydian, ambient | Dark brown, cyan | Idle; you can leave it |
| Blast Chain | Tap a cell to drop a spark | Think, one tap, watch the chain | Shake, Particles | 76 bpm dorian, subdued | Dark plum, light blue | A daily puzzle to solve once; the chain reaction is the payoff |
| Block Spin | Drag a piece onto an 8 by 8 board | Self-paced, board turns every 3rd piece | Shake, Particles | 92 bpm major | Very dark brown, blue | Block puzzle that rotates the board; calm until it gets cramped |
| Hold Still | Drag to dodge, stop to shoot | 120 s runs, constant pressure | Shake, Particles | 124 bpm phrygian, the fastest music in the set | Near-black green, gold | The only game where standing still is the weapon; tense, high-contrast |
| Tidal Merge | Tap a column to drop a piece | Self-paced, rising tide | Shake, Particles | 84 bpm lydian | Dark teal, light blue | Suika-style merge with a rising-water pressure. Being replaced |
| Perfect Drop | One tap | Rhythmic timing, speeds up to block 51 | Shake, Particles | 102 bpm major pentatonic | Dark purple, lime | Pure timing; rhythm is the feel |
| Wet Paint | Move one tile at a time | Slow, route planning | Shake, Particles | 72 bpm dorian | Light pink, teal | Light, whimsical logic; no pressure at all |
| Moonlit Fang | Tap to hop up, hold to drop | 60 s dawn countdown | Shake, Particles, Backdrop | 96 bpm minor, night | Very dark magenta, amber | Night chase on rooftop lanes. Being replaced |
| Sprout Empire | Tap ripe plots | Slow idle, a festival after about 17 minutes | Shake, Particles | 80 bpm major, pastoral | Pale green, brown | Farm idle with a festival reset. Being replaced |
| Abyss Serpent | Swipe to steer a snake | Short, tense runs of 5 to 51 s | none of the shared helpers in `play.ts` | 70 bpm harmonic minor, ominous | Near-black blue, coral | Dark roguelite snake; relic kept on death |
| Wobble Wheels | Hold to drive, release in the air | Short 11 to 17 s courses | Own sfx and `MusicBed` in `main.ts` | 120 bpm major | Light peach, green | 3D side-view buggy (three.js), the only 3D game. Being replaced |

## Where two games feel alike (and what to change)

These are the clashes found in the data above. Each is a proposal for a per-game ticket, not a decision. Confirm by playing both games side by side first.

1. **Three pale-blue light games.** Merge Dock (#c0eefa), Isle Rivals (#b1e8fe) and Topple Crew (#bfe4ff) have almost the same background. Change one: the natural choice is Isle Rivals, which can go to a warmer map colour. Merge Dock is the focus game and keeps its look.
2. **Two peach hill-climb drivers.** Scrapyard Climb (#ffd5b4) and Wobble Wheels (#fed6af) are near-identical in colour and both are hold-to-drive hill games. Wobble Wheels is being replaced by The Last Ferry (#246), which resolves it. Until then leave Scrapyard Climb alone.
3. **Five dark-purple arcade games.** Floppy Knights (#291e45), Perfect Drop (#2c1d43), Blast Chain (#371939), Beam Blend (#1d111e) and Moonlit Fang (#210314) are all dark purples. Moonlit Fang is replaced by bright Letterfall. For the rest, give Perfect Drop a clearly different accent family (it already has lime) and shift one of Blast Chain or Beam Blend to a non-purple dark.
4. **Two dark-green strategy and action games.** Ring Keep (#00270d) and Hold Still (#021200) both sit on near-black green. Hold Still is frantic and Ring Keep is martial, so the feel differs, but the screens look alike. Shift Ring Keep's background toward a warmer dark.
5. **Music tempos bunch at 96 to 104 bpm.** Isle Rivals 96, Moonlit Fang 96, Topple Crew 100, Perfect Drop 102, Merge Dock 104, Scrapyard Climb 108. Six games sit within 12 bpm. Spread them: slow one or two (Topple Crew toward 80, Perfect Drop toward a steady metronome 110 or a deliberately slow 90) so the calm games feel calm.
6. **Sounds.** No game states its sound timbre in a comparable way. Add one line per game ("what are the three sounds you hear most") so synthesised effects do not converge on the same blips. This is the weakest part of this brief: I could not hear them.

Retiring (#246): Tidal Merge, Sprout Empire, Wobble Wheels, Moonlit Fang, Ringhop. No feel changes are worth making to them now.

## Per-game briefs (new games, proposals)

Each of the five new docs has a feel profile line and a palette proposal. They are copied here so the set can be compared in one place. The new games were designed to fill gaps: calm and light (Hearthwick), tense and dark (Cinderdeck), uneasy and fog-light (The Last Ferry), frantic and bright (Letterfall), steady and conversational (Dead Air).

| Game | Input | Pacing and pressure | Juice | Sound | Palette | What makes it feel different |
|---|---|---|---|---|---|---|
| Hearthwick (match-3) | Tap tile then tap neighbour, or drag over 30 units | Self-paced, a move limit, no clock; about 90 s a level; swap 0.18 s, cascade beat 0.12 s | `Shake`, `HitStop` planned from `juice.ts`; windows glow amber over 1.5 s as buildings are lit | About 70 bpm, soft plucked and felted piano; wooden and woolly effects | Snow background, slate text, chimney-red accent; saturation of the village equals levels cleared out of 36 | Progress is colour: the grey village turns warm as you play |
| Cinderdeck (card roguelite) | Tap a card to raise it, tap a target to play, or drag a card up | Turn-based, 3 energy, intents always shown; 45 to 75 s a fight; about 15 min a run | Number rise 0.6 s, card fly 0.25 s, enemy action 0.5 s | About 90 bpm, low strings and a muted drum; metal, wood and flame effects | Ash background, ember text, enemy-intent red, player teal; light follows HP | Tension without a clock; the opposite of Hearthwick |
| The Last Ferry (narrative) | Tap a choice (at least 88 units tall) or press 1 to 3; double tap only for destructive choices | Text reveal 40 characters a second; three optional 8 s timed choices; 10 to 15 min a crossing | Text reveal and a fog-equals-oil idea (the DOM layer, no engine) | About 60 bpm, a low drone with water texture; water, rope and bell effects | Fog background, ink text, lamp red, river teal; fog density follows oil | The only text-first game; mostly reading |
| Letterfall (word) | Swipe through neighbouring tiles; tap mode and typing mode also exist | 90 s clock, last 15 s score x1.5 and the music speeds up 10% | Tiles drop with a bounce and stack with a thud; the grid tilts 1 degree late | About 128 bpm, bouncy marimba and a clap; wooden clicks and a bell for long words | Sunny table yellow, tile cream, ink, coral, teal | The most frantic and brightest of the new set |
| Dead Air (trivia, #245) | Tap a pad A to D or a stake button; keys 1 to 4 and 1 to 3 | 12 s a question, a 4 s stake window; Quick 10 about 2 min | The waveform is the clock and the lighting; studio lights dim up to 40% | About 100 bpm, brushed drums, warm bass and vibraphone, thinner when the waveform is low; radio hiss, tick and tape clunk | Studio violet, cream text, lamp amber, correct mint | A host who talks back; an instant-start shell with no menu |
| The Brass Oracle (trivia, #245 alternative) | Tap one of 4 answer buttons; keys 1 to 4 or A to D; lifelines F and S | 15 s a question, three strikes in Streak mode; Quick round 2 to 3 min | Dial and cogs; strike icons are cogs | About 100 bpm, music box and muted double bass; brass clicks and gears | Night plum, brass, verdigris, ivory | A fairground fortune-teller host. Same slot as Dead Air; the two feel almost the same on tempo, so only one should ship |

Hearthwick's full palette also has a lamp amber (#f4b860) and slate text (#2b3440). The new games' palettes must pass `scripts/design/check-portfolio.mjs` ("no two games look alike") before they are final.

## Follow-ups (not done here)

Per #248 these still need doing, and need Dan or the owning sessions because they edit existing files:
- Add a "Feel profile" section to `docs/design-docs/_template.md` and score it in `docs/design-doc-criteria.md`.
- Turn the clashes above into per-game tickets and add a feel line to the six docs whose 1.4 or 4.x sections do not name a sound character.
- Re-check the frantic and long-form counts once Isle Rivals' label is decided and Dead Air versus The Brass Oracle is picked.
