/**
 * Types for the display-test hook `window.__bg`. Kept free of imports and of
 * `import.meta`, so the Node-side Playwright tests can import them.
 * Implementation: test-hook.ts.
 *
 * Rectangles are in page CSS pixels, so tests can click their centre.
 */

/**
 * Set `container.label = BUTTON_LABEL` on a button's root container so display
 * tests can find it and measure its tap target. Harmless in production.
 */
export const BUTTON_LABEL = "button";

export interface BgRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BgInteractive extends BgRect {
  /** Text drawn inside or on the element, e.g. "Play"; "" when it is an icon. */
  label: string;
  /** Hit area size in design pixels (what the game was laid out in). */
  designWidth: number;
  designHeight: number;
}

export interface BgText extends BgRect {
  text: string;
  /** Font size as drawn on screen, in CSS pixels. */
  screenFontSize: number;
}

export interface BgApi {
  gameId: string;
  /** False for a game that does not use core's Game and so ignores the safe-area insets (Wobble Wheels). Default true. */
  insetAware?: boolean;
  /** Class name of the active scene, e.g. "TitleScene". Minified in builds, so use sceneSerial to detect changes. */
  scene: string | null;
  /** Counts scene switches. Changes whenever the screen changes, even if class names are minified to the same thing. */
  sceneSerial: number;
  /** True while the "turn your device" notice is up. */
  blocked: boolean;
  view: {
    designWidth: number;
    designHeight: number;
    viewWidth: number;
    scale: number;
    /** Where the design area sits on the page. */
    area: BgRect;
    canvas: BgRect;
  };
  /** Visible interactive elements: Pixi-interactive nodes and containers labelled BUTTON_LABEL. */
  interactives(): BgInteractive[];
  /** Visible text objects with their on-screen font size. */
  texts(): BgText[];
  /**
   * Render-loop ticks since load. Tests sample it twice to prove the loop is not frozen. Optional: a game with its own
   * hook that does not count frames is checked with page-level heuristics only.
   */
  frames?: number;
  /**
   * Optional bot contract (issue #202). A game that has a sim bot can implement `step()` to return where to press next, in
   * page CSS pixels (a tap, or a drag to toX, toY), or `null` when nothing is needed now. e2e/autoplay.spec.ts uses it when present and falls back to the
   * generic monkey bot otherwise.
   */
  autoplay?: { step(): { x: number; y: number; toX?: number; toY?: number; hold?: number } | null };
  /** Stops the render loop so the current frame stays on screen (stable screenshots). */
  freeze(): void;
  /** Resumes the render loop after `freeze()`. */
  unfreeze(): void;
}

declare global {
  interface Window {
    __bg?: BgApi;
  }
}
