import type { TeachStep } from "@bg/core";

/** The first action is a tap anywhere on the arena (the whole screen is the swing target; a hold braces). */
export function teachSteps(viewWidth: number, designHeight: number): TeachStep[] {
  return [{ kind: "tap", at: { x: Math.round(viewWidth / 2), y: Math.round(designHeight * 0.66) }, label: "Tap to swing, hold to brace" }];
}

/** The demo shows during the banner and the fight only, never paused, over an ad, or on a result screen. */
export function teachShowing(mode: string): boolean {
  return mode === "banner" || mode === "fighting";
}
