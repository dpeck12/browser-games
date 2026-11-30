import type { TeachStep } from "@bg/core";

/** The touch gas zone (right half of the stage, below the HUD), in design coordinates. Shared by the zone tint and the teach demo. */
export function gasZone(viewWidth: number, designHeight: number): { x: number; y: number; w: number; h: number } {
  return { x: viewWidth / 2 + 4, y: 160, w: viewWidth / 2 - 4, h: designHeight - 240 };
}

/** The first-run demo: a press in the middle of the gas zone ("hold" has no step kind, so a tap shows where). */
export function firstRunSteps(viewWidth: number, designHeight: number): TeachStep[] {
  const z = gasZone(viewWidth, designHeight);
  return [{ kind: "tap", at: { x: z.x + z.w / 2, y: z.y + z.h / 2 }, label: "Hold to drive" }];
}

/** The demo only shows while the run is waiting for its first press, with the portal ready (no ad, no pause). */
export function teachVisible(mode: string, sdkReady: boolean, active: boolean): boolean {
  return active && sdkReady && mode === "ready";
}
