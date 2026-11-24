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

  constructor(private readonly stage: Container) {}

  get active(): Scene | null {
    return this.current;
  }

  async switchTo(next: Scene): Promise<void> {
    if (this.current) {
      this.current.exit();
      this.stage.removeChild(this.current.root);
      this.current.root.destroy({ children: true });
    }
    this.current = next;
    this.stage.addChild(next.root);
    await next.enter();
    next.resize();
  }

  resize(): void {
    this.current?.resize();
  }

  update(dt: number): void {
    this.current?.update(dt);
  }
}
