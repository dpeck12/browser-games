import { FALL_PER_CELL } from "./presenter";
import { CELLS, yOf, type Step } from "./sim/board";

/**
 * Squash and stretch for tiles that fall and land (ticket #315). `squashAt` is a pure curve: a tile in the air is a touch tall,
 * the moment it lands it is flat and wide, then it springs past normal and settles (about 0.25 s). LandFx remembers when each
 * cell's tile lands; the scene asks for the squash of a cell every frame. With reduced motion the scene never asks.
 */
export const LAND_S = 0.28;
const FLIGHT_STRETCH = 1.07;

/** Vertical scale `since` seconds after landing: below 1 flat, above 1 tall, 1 at rest. `since` below 0 is still in flight. */
export function squashAt(since: number): number {
  if (since < 0) return FLIGHT_STRETCH;
  if (since >= LAND_S) return 1;
  const k = since / LAND_S;
  return 1 - 0.2 * Math.exp(-k * 4) * Math.cos(k * Math.PI * 2.2);
}

/** Seconds a step's fall phase takes (the longest drop, like presenter.ts): the time from the "fall" event to the landing. */
export function fallSeconds(step: Pick<Step, "moves" | "spawns">): number {
  let max = 0;
  for (const m of step.moves) max = Math.max(max, yOf(m.to) - yOf(m.from));
  for (const s of step.spawns) max = Math.max(max, yOf(s.to) - s.fromRow);
  return max * FALL_PER_CELL;
}

export class LandFx {
  private readonly landAt = new Float64Array(CELLS).fill(-1e9);

  /** A step's fall started at `now`: every cell that receives a tile lands when the fall ends. */
  fall(step: Pick<Step, "moves" | "spawns">, now: number): void {
    const at = now + fallSeconds(step);
    for (const m of step.moves) this.landAt[m.to] = at;
    for (const s of step.spawns) this.landAt[s.to] = at;
  }

  /** Squash of the tile in `cell` at time `now`. */
  squash(cell: number, now: number): number {
    return squashAt(now - (this.landAt[cell] ?? -1e9));
  }

  clear(): void {
    this.landAt.fill(-1e9);
  }
}
