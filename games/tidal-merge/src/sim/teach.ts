import type { TeachStep } from "@bg/core";
import { toPixels } from "@bg/physics";
import { DROP_Y, JAR_W, RADII } from "./jar";

/** Top of the jar in design px (play.ts JAR_TOP). */
export const TEACH_JAR_TOP = 56;
/** TeachOverlay puts the caption this far above the hand's start point, and its text is about 34 px tall. */
const CAPTION_OFFSET = 110;
const CAPTION_HALF_H = 17;
const GAP = 10;

/**
 * The first-drop demo: a short horizontal sweep across the middle of the jar, in the empty space under the
 * dropper. Aiming only reads the pointer's x, so the demo is true to the real control, and the hand and its
 * caption never cover the dropper (the caption sits just below the dropper's row).
 */
export function teachDragStep(jarX: number, currentTier: number): TeachStep {
  const W = toPixels(JAR_W);
  const dropperBottom = TEACH_JAR_TOP + toPixels(DROP_Y) + toPixels(RADII[currentTier]!);
  const y = dropperBottom + GAP + CAPTION_HALF_H + CAPTION_OFFSET;
  return { kind: "drag", from: { x: jarX + W * 0.3, y }, to: { x: jarX + W * 0.7, y }, label: "Drag to aim, release to drop" };
}
