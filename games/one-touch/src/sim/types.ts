/**
 * Level data for Gust. Units are design pixels (the stage is 1280x720) and
 * seconds. The level scrolls left to right; x is distance from the start.
 */

/** A wall with one gap the kite must fly through. The gap can bob up and down. */
export interface Wall {
  kind: "wall";
  x: number;
  w: number;
  /** Centre of the gap. */
  gapY: number;
  /** Height of the gap. */
  gapH: number;
  /** Vertical movement of the gap centre (0 = still). */
  amp?: number;
  /** Seconds per full up-and-down cycle. */
  period?: number;
  /** Phase offset in radians. */
  phase?: number;
}

/** A zone of wind. Negative force pushes up, positive pushes down. Not deadly. */
export interface Gust {
  kind: "gust";
  x: number;
  w: number;
  top: number;
  bottom: number;
  /** Vertical acceleration in px/s². */
  force: number;
}

/** A bar spinning around its centre. Touching any part of it is a crash. */
export interface Bar {
  kind: "bar";
  x: number;
  y: number;
  halfLength: number;
  /** Radians per second; negative spins anticlockwise. */
  speed: number;
  phase?: number;
}

export type Hazard = Wall | Gust | Bar;

export interface Level {
  id: string;
  name: string;
  /** Forward speed in px/s. */
  speed: number;
  /** Distance to the finish line. */
  length: number;
  hazards: Hazard[];
  startY?: number;
}
