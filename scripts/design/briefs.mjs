// Design briefs for every game in games/ (setting, mood, mode, energy, optional materials override).
// The theme for each game is derived from its brief by derive-theme.mjs and written to
// games/<folder>/src/theme.ts by apply-briefs.mjs. Change a brief, re-run apply-briefs, and the look follows.
export const BRIEFS = {
  "abyss-serpent": { title: "Abyss Serpent", brief: { setting: "sea", mood: "tense", mode: "dark", energy: "high" } },
  "blast-chain": { title: "Blast Chain", brief: { setting: "neon", mood: "playful", mode: "dark", energy: "high", actionShift: 60 } },
  "block-spin": { title: "Block Spin", brief: { setting: "workshop", mood: "calm", mode: "dark", energy: "medium", actionShift: 15 } },
  "dead-air": { title: "Dead Air", brief: { setting: "fire", mood: "heroic", mode: "dark", energy: "medium", hueShift: 5, actionShift: -135, materials: ["wood", "gold", "glow", "brick"] } },
  "demolition": { title: "Topple Crew", brief: { setting: "sky", mood: "playful", mode: "light", energy: "medium", materials: ["wood", "brick", "grass", "fire"] } },
  "hold-still": { title: "Hold Still", brief: { setting: "swamp", mood: "tense", mode: "dark", energy: "high", actionShift: 15 } },
  "hearthwick": { title: "Hearthwick", brief: { setting: "ice", mood: "cosy", mode: "light", energy: "low", hueShift: 30, actionShift: 150 } },
  "idle-colony": { title: "Pebble Colony", brief: { setting: "fire", mood: "calm", mode: "dark", energy: "medium", materials: ["stone", "fire", "glow", "gold"] } },
  "last-ferry": { title: "The Last Ferry", brief: { setting: "sea", mood: "calm", mode: "light", energy: "medium", hueShift: -30, actionShift: -150 } },
  "letterfall": { title: "Letterfall", brief: { setting: "abstract", mood: "playful", mode: "light", energy: "high", hueShift: 150, actionShift: -120 } },
  "light-puzzle": { title: "Beam Blend", brief: { setting: "neon", mood: "calm", mode: "dark", energy: "low", actionShift: -60 } },
  "merge-dock": { title: "Merge Dock", brief: { setting: "sea", mood: "cosy", mode: "light", energy: "medium", actionShift: -15 } },
  "moonlit-fang": { title: "Moonlit Fang", brief: { setting: "ruins", mood: "eerie", mode: "dark", energy: "medium", hueShift: 45, actionShift: -15 } },
  "one-touch": { title: "Gust", brief: { setting: "sky", mood: "calm", mode: "dark", energy: "medium", actionShift: -120 } },
  "orbit-arcade": { title: "Ringhop", brief: { setting: "space", mood: "heroic", mode: "dark", energy: "medium" } },
  "perfect-drop": { title: "Perfect Drop", brief: { setting: "abstract", mood: "playful", mode: "dark", energy: "high" } },
  "ragdoll-duel": { title: "Floppy Knights", brief: { setting: "ruins", mood: "playful", mode: "dark", energy: "medium", actionShift: 90 } },
  "ring-defense": { title: "Ring Keep", brief: { setting: "forest", mood: "heroic", mode: "dark", energy: "medium" } },
  "sprout-empire": { title: "Sprout Empire", brief: { setting: "forest", mood: "cosy", mode: "light", energy: "low", actionShift: 30 } },
  "stunt-builder": { title: "Scrapyard Climb", brief: { setting: "workshop", mood: "playful", mode: "light", energy: "high" } },
  "tidal-merge": { title: "Tidal Merge", brief: { setting: "ice", mood: "heroic", mode: "dark", energy: "medium", actionShift: -120 } },
  "territory": { title: "Isle Rivals", brief: { setting: "sea", mood: "heroic", mode: "light", energy: "medium", actionShift: -90 } },
  "wet-paint": { title: "Wet Paint", brief: { setting: "candy", mood: "playful", mode: "light", energy: "medium" } },
  "wobble-wheels": { title: "Wobble Wheels", brief: { setting: "cosy", mood: "playful", mode: "light", energy: "high", hueShift: 15 } },
};
