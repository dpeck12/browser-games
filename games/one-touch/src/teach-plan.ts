import type { TeachStep } from "@bg/core";
import type { Progress } from "./progress";

/**
 * The first-minute demo for Gust. The real first action is HOLD (press to start flying, keep holding to rise),
 * and TeachStep only has tap and drag, so the ghost hand taps where the player can press and the label says hold.
 * Any press on the ready screen starts the flight, so the spot only has to be clear of the buttons and the hint.
 */
export function teachSteps(viewWidth: number, designHeight: number): TeachStep[] {
  return [{ kind: "tap", at: { x: viewWidth / 2, y: designHeight * 0.62 }, label: "Hold to rise" }];
}

/** True for a brand-new save: nothing has been attempted on any level yet. */
export function isFirstRun(p: Progress): boolean {
  return p.unlocked === 0 && Object.keys(p.attempts).length === 0 && Object.keys(p.clearedOnAttempt).length === 0;
}

/** The demo may show only on the ready screen of level 1, once the SDK is ready, and only on a first run. */
export function teachWanted(s: { mode: string; sdkReady: boolean; levelIndex: number; progress: Progress }): boolean {
  return s.mode === "ready" && s.sdkReady && s.levelIndex === 0 && isFirstRun(s.progress);
}
