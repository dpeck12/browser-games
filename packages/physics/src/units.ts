/**
 * Unit conventions for every physics game in this repo.
 *
 * Box2D (planck) works best with objects 0.1–10 metres in size, so the
 * simulation runs in metres and rendering converts to pixels.
 *
 * The physics world uses the same y-down axis as PixiJS (gravity is +y), so
 * positions and angles map straight across with no flipping: a positive angle
 * rotates clockwise in both.
 */
export const PIXELS_PER_METRE = 50;

export function toPixels(metres: number): number {
  return metres * PIXELS_PER_METRE;
}

export function toMetres(pixels: number): number {
  return pixels / PIXELS_PER_METRE;
}

/** Standard gravity in the y-down world, metres per second squared. */
export const GRAVITY = { x: 0, y: 10 } as const;
