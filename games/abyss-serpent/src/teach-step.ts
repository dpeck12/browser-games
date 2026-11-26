import type { TeachStep } from "@bg/core";
import type { Dir } from "./sim/serpent";

/** Where the ghost finger starts and how far it travels (design px). Well clear of the mute button and the HUD text. */
export const TEACH_CENTER = { x: 640, y: 410 };
export const TEACH_LENGTH = 150;

const VEC: Record<Dir, { x: number; y: number }> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

/**
 * The swipe to demonstrate at the start of the first run: a turn at right angles to the way the serpent is
 * heading, towards the first food (down when the food is level with the head, so it is never a no-op turn).
 */
export function teachDir(head: { x: number; y: number }, dir: Dir, food: { x: number; y: number }): Dir {
  if (dir === "up" || dir === "down") return food.x < head.x ? "left" : "right";
  return food.y < head.y ? "up" : "down";
}

export function teachSteps(head: { x: number; y: number }, dir: Dir, food: { x: number; y: number }): TeachStep[] {
  const d = teachDir(head, dir, food);
  const v = VEC[d];
  const from = { x: TEACH_CENTER.x - (v.x * TEACH_LENGTH) / 2, y: TEACH_CENTER.y - (v.y * TEACH_LENGTH) / 2 };
  const to = { x: from.x + v.x * TEACH_LENGTH, y: from.y + v.y * TEACH_LENGTH };
  return [{ kind: "drag", from, to, label: "Swipe to turn" }];
}
