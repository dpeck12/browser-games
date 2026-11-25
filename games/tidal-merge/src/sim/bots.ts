import { Rng } from "@bg/core";
import { JAR_W, RADII, STEP, canDrop, drop, newJar, step, type Jar } from "./jar";

/** A bot picks an x to drop at, or null to wait. */
export type Bot = (j: Jar) => number | null;

/** Drops at a random x. The player who is just tapping. */
export function randomBot(seed: number): Bot {
  const rng = new Rng(seed ^ 0x5bd1e995);
  return () => rng.range(0.5, JAR_W - 0.5);
}

/** Always drops in the middle. */
export const stackBot: Bot = () => JAR_W / 2;

/**
 * Drops beside the lowest piece that matches the current piece's tier (so the two touch and merge), otherwise
 * into the emptiest part of the jar. The player who is thinking.
 */
export const aimBot: Bot = (j) => {
  // The lowest piece of the current tier (largest y): drop BESIDE it, on the side with more room, so the new piece lands on the floor touching it.
  let best: { x: number; y: number; r: number } | null = null;
  for (const p of j.pieces.values()) {
    if (p.tier !== j.current) continue;
    const pos = p.body.getPosition();
    if (!best || pos.y > best.y) best = { x: pos.x, y: pos.y, r: RADII[p.tier]! };
  }
  if (best) {
    const side = best.x > JAR_W / 2 ? -1 : 1;
    return best.x + side * (best.r + RADII[j.current]! - 0.05);
  }
  // Otherwise the column with the least stuff: find the emptiest quarter of the jar.
  const load = [0, 0, 0, 0];
  for (const p of j.pieces.values()) {
    const pos = p.body.getPosition();
    load[Math.min(3, Math.floor((pos.x / JAR_W) * 4))]! += RADII[p.tier]! ** 2;
  }
  const i = load.indexOf(Math.min(...load));
  return ((i + 0.5) / 4) * JAR_W;
};

/** Plays a whole game. Stops at `maxDrops`, which is the cap for tests that do not need the end. */
export function play(seed: number, bot: Bot, maxDrops = 400): Jar {
  const j = newJar(seed);
  let steps = 0;
  while (!j.over && j.drops < maxDrops && steps < 60 * 60 * 10) {
    if (canDrop(j)) {
      const x = bot(j);
      if (x !== null) drop(j, x);
    }
    step(j);
    j.events.length = 0;
    j.merged.length = 0;
    steps++;
  }
  return j;
}

export const median = (a: number[]): number => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
export { STEP };
