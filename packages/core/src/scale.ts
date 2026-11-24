/**
 * Fit a fixed design resolution into any screen.
 *
 * Games are designed at 16:9 (1280x720 by default, a clean multiple of Poki's
 * 640x360 guidance). `fitScale` returns the uniform scale and offset that
 * letterboxes the design area into the available size.
 */
export interface Fit {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export const DESIGN_WIDTH = 1280;
export const DESIGN_HEIGHT = 720;

export interface ViewFit extends Fit {
  /** Width of the visible area in design units (>= designWidth on wide screens). */
  viewWidth: number;
}

/**
 * Like `fitScale`, but on screens wider than the design aspect the visible
 * area grows sideways instead of showing bars, up to `maxAspect`. This is how
 * games fill wide phone screens in landscape (Poki: "cover the full screen").
 * Narrower screens (tablets) still fit the full design width.
 */
export function expandFit(
  screenWidth: number,
  screenHeight: number,
  designWidth = DESIGN_WIDTH,
  designHeight = DESIGN_HEIGHT,
  maxAspect = 21 / 9,
): ViewFit {
  if (screenWidth / screenHeight <= designWidth / designHeight) {
    return { ...fitScale(screenWidth, screenHeight, designWidth, designHeight), viewWidth: designWidth };
  }
  const scale = screenHeight / designHeight;
  const viewWidth = Math.min(screenWidth / scale, designHeight * maxAspect);
  return { scale, offsetX: (screenWidth - viewWidth * scale) / 2, offsetY: 0, viewWidth };
}

export function fitScale(
  screenWidth: number,
  screenHeight: number,
  designWidth = DESIGN_WIDTH,
  designHeight = DESIGN_HEIGHT,
): Fit {
  const scale = Math.min(screenWidth / designWidth, screenHeight / designHeight);
  return {
    scale,
    offsetX: (screenWidth - designWidth * scale) / 2,
    offsetY: (screenHeight - designHeight * scale) / 2,
  };
}
