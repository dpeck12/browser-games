import {
  TUNING,
  angleDiff,
  build,
  initialState,
  canUpgrade,
  upgrade,
  startWave,
  stepBattle,
  type BattleState,
  type MapDef,
  type TowerKind,
} from "./battle";

/** Order the bot buys towers in, for slots 1..5 (slot 0 starts with a cannon). */
export const BOT_BUILD_ORDER: readonly TowerKind[] = ["frost", "cannon", "mortar", "mortar", "pulse"];

/**
 * The ring turn this step that points the most towers at the most enemies.
 * Tries every 5 degrees of rotation; nearer enemies count for more.
 */
export function botTurn(s: BattleState, dt: number): number {
  if (s.enemies.length === 0) return 0;
  const step = (5 * Math.PI) / 180;
  let bestD = 0;
  let bestScore = -1;
  for (let k = -36; k < 36; k++) {
    const d = k * step;
    let score = 0;
    for (let i = 0; i < TUNING.slots; i++) {
      const kind = s.towers[i];
      if (!kind) continue;
      const facing = s.ring + d + (i * Math.PI * 2) / TUNING.slots;
      const arc = TUNING.towers[kind].arc;
      for (const e of s.enemies) {
        if (Math.abs(angleDiff(e.angle, facing)) <= arc) score += 1 + (TUNING.spawnRadius - e.r) / 100;
      }
    }
    // Prefer small turns on ties.
    if (score > bestScore + 1e-9 || (Math.abs(score - bestScore) < 1e-9 && Math.abs(d) < Math.abs(bestD))) {
      bestScore = score;
      bestD = d;
    }
  }
  const max = TUNING.keySpin * dt;
  return Math.max(-max, Math.min(max, bestD));
}

/** Buy towers in BOT_BUILD_ORDER while the next one is affordable, then spend the rest on upgrades. */
export function botBuild(s: BattleState, order: readonly TowerKind[] = BOT_BUILD_ORDER, upgrades = true): void {
  for (let i = 1; i < TUNING.slots; i++) {
    if (s.towers[i] !== null) continue;
    const kind = order[i - 1]!;
    if (!build(s, i, kind)) break;
  }
  // Upgrade the lowest-level tower first, as long as it is affordable.
  while (upgrades) {
    let pick = -1;
    for (let i = 0; i < TUNING.slots; i++) {
      if (!canUpgrade(s, i)) continue;
      if (pick < 0 || s.levels[i]! < s.levels[pick]!) pick = i;
    }
    if (pick < 0 || !upgrade(s, pick)) break;
  }
}

export interface RunResult {
  won: boolean;
  /** Waves cleared. */
  wavesCleared: number;
  keep: number;
  goldSpent: number;
  steps: number;
}

/** Plays a whole map headless. "bot" builds and spins; "idle" does nothing at all. */
export function runMap(map: MapDef, policy: "bot" | "idle", dt = 1 / 60): RunResult {
  const s = initialState();
  let steps = 0;
  const cap = 60 * 60 * 30;
  while (s.phase !== "won" && s.phase !== "lost" && steps < cap) {
    if (s.phase === "build") {
      if (policy === "bot") botBuild(s);
      startWave(map, s);
    }
    stepBattle(map, s, policy === "bot" ? botTurn(s, dt) : 0, dt);
    steps++;
  }
  return { won: s.phase === "won", wavesCleared: s.wave, keep: s.keep, goldSpent: s.goldSpent, steps };
}

/** Keep hit points lost in each wave a bot run played, in wave order (the last entry is the wave that ended the run). */
export function waveProfile(map: MapDef, maxWaves = 40, skill: "expert" | "novice" = "expert", dt = 1 / 60): { keepLost: number[]; won: boolean } {
  const s = initialState();
  const keepLost: number[] = [];
  let keepAtStart = s.keep;
  let playing = false;
  let steps = 0;
  let turn = 0;
  const cap = 60 * 60 * 60;
  while (s.phase !== "won" && s.phase !== "lost" && steps < cap) {
    if (s.phase === "build") {
      if (playing) keepLost.push(keepAtStart - s.keep);
      if (keepLost.length >= maxWaves) break;
      botBuild(s, BOT_BUILD_ORDER, skill === "expert");
      keepAtStart = s.keep;
      playing = true;
      startWave(map, s);
    }
    // A novice looks at the board twice a second and turns the ring at half speed.
    if (skill === "expert") turn = botTurn(s, dt);
    else if (steps % 30 === 0) turn = botTurn(s, dt) * 0.5;
    stepBattle(map, s, turn, dt);
    steps++;
  }
  if (playing && (s.phase === "won" || s.phase === "lost")) keepLost.push(keepAtStart - s.keep);
  return { keepLost, won: s.phase === "won" };
}
