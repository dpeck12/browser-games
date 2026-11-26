import type { TeachStep } from "@bg/core";
import { ARENA_WIDTH, PPM } from "./render";
import { GROUND_Y, type LevelSpec } from "./sim/world";

export interface TeachRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Save id of the ghost-hand demo (stored as `taught:first-topple`). */
export const TEACH_ID = "first-topple";

/**
 * Only the first level of a save that has never cleared anything gets the demo. Anyone with progress has
 * already learned the controls, so they are marked taught instead.
 */
export function shouldTeach(levelIndex: number, progress: { unlocked: number; stars: Record<string, number> }): boolean {
  return levelIndex === 0 && progress.unlocked === 0 && Object.keys(progress.stars).length === 0;
}

/**
 * Where the demo drops its charge, in world metres: on the target-facing-away side of the tower, i.e. against the
 * structure's edge nearest the cottage, a little above the middle, so the blast pushes it toward the target.
 * Derived from the level's blocks, never hard-coded.
 */
export function teachChargeSpot(level: LevelSpec): { x: number; y: number } {
  const lefts = level.blocks.map((b) => b.x - b.w / 2);
  const rights = level.blocks.map((b) => b.x + b.w / 2);
  const tops = level.blocks.map((b) => b.y - b.h / 2);
  const left = Math.min(...lefts);
  const right = Math.max(...rights);
  const top = Math.min(...tops);
  const targetRight = level.target.x0 >= (left + right) / 2;
  const height = GROUND_Y - top;
  return { x: targetRight ? left : right, y: GROUND_Y - height * 0.45 };
}

/** The two demo steps in design coordinates: drag a charge from the tray onto the tower, then tap Detonate. */
export function teachSteps(level: LevelSpec, viewWidth: number, tray: TeachRect, detonate: TeachRect): TeachStep[] {
  const spot = teachChargeSpot(level);
  const arenaX = (viewWidth - ARENA_WIDTH) / 2;
  return [
    {
      kind: "drag",
      from: { x: tray.x + 40, y: tray.y + tray.h / 2 + 6 },
      to: { x: arenaX + spot.x * PPM, y: spot.y * PPM },
      label: "Drag a charge onto the tower",
    },
    { kind: "tap", at: { x: detonate.x + detonate.w / 2, y: detonate.y + detonate.h / 2 }, label: "Then tap Detonate" },
  ];
}
