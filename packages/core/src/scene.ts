import { Container } from "pixi.js";
import type { Game } from "./game";

/** A tappable area in design pixels. `label` is the text on it, or a name like "pause" for an icon. */
export interface TapTarget {
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

/** One bot press in design pixels: a tap at (x, y), or a drag from there to (toX, toY). See Scene.autoplayStep. */
export interface AutoplayStep {
  x: number;
  y: number;
  toX?: number;
  toY?: number;
  /** Milliseconds to hold before letting go. */
  hold?: number;
}

/**
 * A screen in the game: title, level select, gameplay, results.
 * Subclasses add display objects to `this.root`.
 */
export abstract class Scene {
  readonly root = new Container();

  constructor(protected readonly game: Game) {}

  /**
   * The hit areas that respond to a tap right now, in design pixels, for
   * display tests (see test-hook.ts). Return only what is live in the current
   * mode. Games that hit-test by hand implement this from the same rectangles
   * they hit-test against, so the test measures the real tap area.
   */
  tapTargets(): TapTarget[] {
    return [];
  }

  /**
   * Optional bot hook for the autoplay test (e2e/autoplay.spec.ts): the next press a bot would make, in design pixels,
   * or null when nothing is needed. Only the test hook calls it. A game with a sim bot implements it by asking the bot.
   */
  autoplayStep(): AutoplayStep | null {
    return null;
  }

  /** Called when the scene becomes active. */
  enter(): void | Promise<void> {}
  /** Called every frame with real elapsed seconds. */
  abstract update(dt: number): void;
  /** Called when the visible area changes (see `game.viewWidth`), and once after enter. */
  resize(): void {}
  /** Called before the scene is removed. */
  exit(): void {}
}

export class SceneManager {
  private current: Scene | null = null;
  /** False while the current scene is still inside `enter`, so it is not updated half-built. */
  private ready = false;
  /** Bumped by every switch, so an older switch can tell it was replaced while awaiting. */
  private switchId = 0;

  constructor(private readonly stage: Container) {}

  get active(): Scene | null {
    return this.current;
  }

  /** How many scene switches have happened. Tests use it to tell a screen changed. */
  get switchCount(): number {
    return this.switchId;
  }

  async switchTo(next: Scene): Promise<void> {
    const id = ++this.switchId;
    this.ready = false;
    if (this.current) {
      this.current.exit();
      this.stage.removeChild(this.current.root);
      this.current.root.destroy({ children: true });
    }
    this.current = next;
    this.stage.addChild(next.root);
    await next.enter();
    // A newer switch replaced (and destroyed) this scene while it was entering.
    if (id !== this.switchId) return;
    this.ready = true;
    next.resize();
  }

  resize(): void {
    if (this.ready) this.current?.resize();
  }

  update(dt: number): void {
    if (this.ready) this.current?.update(dt);
  }
}
