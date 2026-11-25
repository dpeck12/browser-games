import { parseLevel, type LevelText } from "./sim/parse";
import type { Level } from "./sim/types";

// Hand-made levels, easiest first. Map format: see sim/parse.ts.
// `par` is the solver's minimum move count; levels.test.ts fails if it drifts.
const TEXT: LevelText[] = [
  {
    id: "first-light",
    name: "First Light",
    par: 1,
    tip: "Tap the mirror to turn it",
    map: String.raw`
      .  .  .  .  .
      R> .  /  .  .
      .  .  Lr .  .`,
  },
  {
    id: "two-turns",
    name: "Two Turns",
    par: 2,
    map: String.raw`
      R> .  .  /  .
      .  .  .  .  .
      Lr .  .  \  .`,
  },
  {
    id: "detour",
    name: "Detour",
    par: 3,
    map: String.raw`
      .  .  .  .  Lr .
      R> /  .  #  .  .
      .  .  .  .  .  .
      .  /  .  .  \  .`,
  },
  {
    id: "pair",
    name: "Pair",
    par: 2,
    tip: "Light every lantern in its own colour",
    map: String.raw`
      R> .  /  .  .  .  .
      .  .  .  .  .  .  .
      .  .  Lr .  Lb .  .
      .  .  .  .  .  .  .
      .  .  .  .  /  .  B<`,
  },
  {
    id: "crossing",
    name: "Crossing",
    par: 2,
    tip: "Beams pass straight through each other",
    map: String.raw`
      .  Lg .  Lr .  .  .
      .  .  .  .  .  .  .
      R> .  .  \  .  .  .
      .  .  .  .  .  .  .
      .  /  .  .  .  .  G<`,
  },
  {
    id: "bolted",
    name: "Bolted",
    par: 2,
    tip: "Bolted mirrors can't turn",
    map: String.raw`
      R> .  .  .  .  \! .  .
      .  .  Lr .  .  .  .  .
      .  .  .  .  #  .  .  .
      .  #  /  .  .  \  .  .
      .  .  .  .  .  .  .  .`,
  },
  {
    id: "ricochet",
    name: "Ricochet",
    par: 3,
    map: String.raw`
      .  .  .  .  #  .  .  .
      B> .  /  .  .  \  .  Lb
      .  .  .  .  .  .  .  .
      .  .  \  .  .  /  .  .
      R> .  /  .  .  .  .  .
      .  .  Lr .  .  .  .  .`,
  },
  {
    id: "loose-end",
    name: "Loose End",
    par: 1,
    tip: "Drag a loose tile onto an empty square",
    map: String.raw`
      .  .  .  .  .  .
      R> .  .  .  .  .
      .  .  .  .  .  .
      .  .  .  Lr .  \+`,
  },
  {
    id: "staircase",
    name: "Staircase",
    par: 2,
    map: String.raw`
      R> .  .  .  #  .  .
      .  .  #  .  .  .  .
      .  .  #  .  .  .  .
      \+ .  .  .  .  .  .
      \+ .  .  .  .  .  Lr`,
  },
  {
    id: "gallery",
    name: "Gallery",
    par: 2,
    map: String.raw`
      R> .  .  .  .  .  \! .
      .  .  .  .  .  .  .  .
      .  .  #  .  .  .  .  .
      Lr .  .  .  .  .  .  .
      .  .  .  .  .  .  .  .
      .  .  \+ .  .  .  #  .`,
  },
  {
    id: "split",
    name: "Split",
    par: 1,
    tip: "Splitters send light two ways at once",
    map: String.raw`
      .  .  .  Lr .  .  .
      .  .  .  .  .  .  .
      R> .  .  s\ .  .  Lr
      .  .  .  .  .  .  .
      .  .  .  .  .  .  .`,
  },
  {
    id: "fork",
    name: "Fork",
    par: 3,
    map: String.raw`
      .  .  .  .  .  .
      R> .  s/ .  .  /
      .  .  .  .  .  .
      Lr .  \  .  .  .
      .  .  .  .  .  Lr`,
  },
  {
    id: "spare-split",
    name: "Spare Splitter",
    par: 2,
    map: String.raw`
      R> .  .  .  .  .  Lr
      .  .  .  .  .  .  .
      .  .  .  .  .  .  .
      .  .  .  .  .  .  .
      Lr .  \  .  .  .  s\+`,
  },
  {
    id: "purple",
    name: "Purple",
    par: 2,
    tip: "Red and blue make purple",
    map: String.raw`
      R> .  .  .  /  .  .
      .  .  .  .  .  .  .
      .  .  .  .  Lm .  .
      .  .  \+ .  .  .  .
      B> .  .  .  \  .  .`,
  },
  {
    id: "wrong-shade",
    name: "Wrong Shade",
    par: 2,
    map: String.raw`
      .  .  Lr .  .  .  .
      .  .  .  .  .  .  .
      R> .  s\ .  .  Lm .
      .  .  .  .  .  .  .
      .  .  .  .  .  /  B<
      .  .  .  .  .  .  \+`,
  },
  {
    id: "yellow",
    name: "Yellow",
    par: 2,
    tip: "Red and green make yellow",
    map: String.raw`
      R> .  .  .  .  .  .
      .  .  .  .  .  .  .
      .  .  \+ .  .  .  .
      .  .  .  #  .  Ly .
      .  .  .  .  .  .  .
      G> .  .  .  .  \  .`,
  },
  {
    id: "white",
    name: "White",
    par: 3,
    tip: "All three colours make white",
    map: String.raw`
      R> .  .  /  .  .  Bv
      .  .  .  .  .  .  .
      .  .  .  .  .  .  .
      .  .  .  Lw .  .  \
      .  .  .  .  .  .  .
      .  .  .  .  .  .  .
      G> .  .  \  .  .  .`,
  },
  {
    id: "two-whites",
    name: "Two Whites",
    par: 3,
    map: String.raw`
      .  s\+ .  .  .  .  .  .
      .  .  .  .  .  .  .  Lw
      W> .  .  .  .  .  .  \
      .  .  #  .  .  .  .  .
      .  .  .  .  .  .  .  .
      Lw .  .  .  \  .  .  .`,
  },
  {
    id: "crossfire",
    name: "Crossfire",
    par: 3,
    map: String.raw`
      .  .  .  .  .  .  .  .
      R> .  .  s/ .  .  .  Lr
      .  .  .  .  .  .  .  .
      .  .  .  Lm .  .  .  .
      B> .  .  .  .  s\ .  Lb
      \+ .  .  .  .  .  .  .`,
  },
  {
    id: "beam-blend",
    name: "Beam Blend",
    par: 4,
    map: String.raw`
      .  .  #  .  .  .  .  .  .
      R> .  .  .  s/ .  .  Ly .
      .  .  .  .  .  .  .  .  .
      .  .  \  .  Lw .  #  .  .
      .  .  .  .  .  .  .  .  .
      G> .  .  .  .  .  .  \  .
      .  .  B^ .  .  .  #  .  s/+`,
  },
  // Levels 21-40: found by sim/gen.ts (seeded search, solver-proved par 6-9, at most 40k solver states).
  {
    id: "l21-805",
    name: "Switchyard",
    par: 6,
    map: String.raw`
      . . Rv . \ . . Lr
      . . . . . \+ . .
      . . / . / Lr . s/
      # . . . . . . .
      . . . . . . . .
      . . . # / . . .`,
  },
  {
    id: "l22-1276",
    name: "Long Way Round",
    par: 6,
    map: String.raw`
      . . . . . Rv . .
      . . . / . . . .
      . . . . . . . .
      . \ . / . \ # .
      s/ . Lr . \+ . . #
      Lr . . . . . . .`,
  },
  {
    id: "l23-345",
    name: "Cat's Cradle",
    par: 6,
    map: String.raw`
      . . . . Rv . . .
      . . . . . . . .
      # . # . . . . /+
      Lr . s\ . \ \ . Lr
      . . . . . . / .
      . . . . . \ . .`,
  },
  {
    id: "l24-278",
    name: "Tinted Glass",
    par: 6,
    map: String.raw`
      \ . / . . # . .
      . . . \ . \ . R<
      . . . . / . . .
      Lg /+ . . . / . /
      . . . . . . # .
      . . . . G^ Lr . \ `,
  },
  {
    id: "l25-130",
    name: "Stained Pane",
    par: 6,
    map: String.raw`
      . Rv . / . . . .
      . . . . . . # .
      # / . \ /+ Lr . .
      . \ . . \ . Lg .
      . . / . . . . .
      . G^ . . \ . \ .`,
  },
  {
    id: "l26-569",
    name: "Dusk",
    par: 6,
    map: String.raw`
      . . . \ . \ # .
      / # . . . . . \+
      G> . . / . / . Lg
      . . . . . \ . Lr
      . . . . . . . .
      . . R^ . . / . \ `,
  },
  {
    id: "l27-805",
    name: "Lattice",
    par: 6,
    tip: "Tinted glass lets only its own colour through",
    map: String.raw`
      . . Yv . \ . . Lr
      . . . . . \+ . Fr
      . . / . / Ly . s/
      # . . . . . . .
      . . . . . . . .
      . . . # / . . .`,
  },
  {
    id: "l28-922",
    name: "Weave",
    par: 6,
    map: String.raw`
      . . Lr Fr s\ . . .
      . . . . . . / .
      . . . # . . . .
      . Ly . . \ \ . \
      . . . . /+ . . .
      . . . . . Y^ . #`,
  },
  {
    id: "l29-1216",
    name: "Hall of Mirrors",
    par: 6,
    map: String.raw`
      . . Ly . . . . .
      . . . . . /+ . .
      . . / . . / . .
      Y> . / . . . . /
      # # . . . . . .
      . . . . . s\ Fr Lr`,
  },
  {
    id: "l30-1361",
    name: "Gridlock",
    par: 7,
    map: String.raw`
      . \ \ . . / . .
      . . . . . . . .
      G> . \ Lg . \ . .
      R> . . / /+ \ . Lr
      # . . . # . . .
      . . . / . . . .`,
  },
  {
    id: "l31-671",
    name: "Bolt Hole",
    par: 7,
    map: String.raw`
      \ . Lg . / . . /
      . . . . . . . .
      . . / /+ Lr . / .
      . . . . . \ . /
      G> . \ . . . # .
      . . . # . R^ . .`,
  },
  {
    id: "l32-857",
    name: "Lock and Key",
    par: 7,
    map: String.raw`
      \ . . . . Gv . #
      . # . . . . . .
      Lg . . / . \ . .
      . . \ . . \ \ Lr
      . . . . . . . .
      . . R^ /+ . / . /`,
  },
  {
    id: "l33-217",
    name: "Prism Row",
    par: 7,
    map: String.raw`
      . Rv . . / . / .
      . . . # . . . .
      # / . . \ /+ Lr .
      . Lg . /! . . . .
      \ . . . . . . .
      . / . \ . . G^ #`,
  },
  {
    id: "l34-917",
    name: "Amber Gate",
    par: 7,
    map: String.raw`
      # . Rv . Gv . . .
      . . . . . . . /+
      . . . # \ . . /
      \ Lr \! . / Lg # .
      . . . . . . . .
      . . . . \ / . \ `,
  },
  {
    id: "l35-255",
    name: "Rose Window",
    par: 7,
    map: String.raw`
      / . Lr Gv . \ . /
      . # Fr . . . . .
      . . . \ . / . Lg
      . . s\ . Ly . . Y<
      . . . . . . \+ .
      . # / . . \ . .`,
  },
  {
    id: "l36-1140",
    name: "Kaleidoscope",
    par: 8,
    map: String.raw`
      # . Gv . . . . \
      . . . / . . . .
      . # / . . \ . .
      Ly Lr Fr s\ . . / Lg
      . . . . \+ . . .
      / . . \ . . Y^ .`,
  },
  {
    id: "l37-604",
    name: "Spectrum",
    par: 8,
    map: String.raw`
      / . . s/ . Fr Lr .
      . . . . . . \+ .
      / . / Ly . . . .
      # . . \ . / . Lg
      . . . . . . . .
      \ # Y^ G^ . / . .`,
  },
  {
    id: "l38-602",
    name: "Refraction",
    par: 9,
    map: String.raw`
      . \ . . / . . .
      . . . # . . . .
      . . . Ly / . . Y<
      Lg Fr . \ . / # s/+
      . Lr . . / . . .
      / . . \ . G^ . .`,
  },
  {
    id: "l39-1411",
    name: "Afterglow",
    par: 8,
    map: String.raw`
      . . / . . Gv Rv .
      . . . . . . . .
      . Lr / . . \ . .
      Lg . # / . . \ .
      . . . . / . . .
      \+ / . \ . . . #`,
  },
  {
    id: "l40-602",
    name: "Grand Finale",
    par: 9,
    map: String.raw`
      . \ . . / . . .
      . . . . . . . \
      Lg / . Lr / . . R<
      . # . . / . . .
      . . . \+ . . # .
      / . \ . G^ . . .`,
  },
];

export const LEVELS: Level[] = TEXT.map(parseLevel);
