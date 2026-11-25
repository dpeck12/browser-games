import { Container } from "pixi.js";
import type { Game } from "./game";

/**
 * A screen in the game: title, level select, gameplay, results.
 * Subclasses add display objects to `this.root`.
 */
export abstract class Scene {
  readonly root = new Container();

  constructor(protected readonly game: Game) {}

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
