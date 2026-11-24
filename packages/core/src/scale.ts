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
