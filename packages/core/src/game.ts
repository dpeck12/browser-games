import { Application, Container, Graphics } from "pixi.js";
import { Input } from "./input";
import { DESIGN_HEIGHT, DESIGN_WIDTH, fitScale } from "./scale";
import { SceneManager } from "./scene";
import { SafeStorage } from "./storage";

export interface GameOptions {
  /** Short id used to namespace save data, e.g. "ragdoll-duel". */
  id: string;
  /** Element the canvas is added to. */
  parent: HTMLElement;
  background?: string;
  designWidth?: number;
  designHeight?: number;
  actionKeys?: readonly string[];
}

/**
 * Bootstraps PixiJS with the conventions every game here shares:
 * a letterboxed 16:9 design stage, unified input, safe save data and a
 * scene manager. Games build scenes on top of this.
 */
export class Game {
  readonly app = new Application();
  /** Everything in design coordinates goes in here. */
  readonly stage = new Container();
  readonly scenes = new SceneManager(this.stage);
  readonly storage: SafeStorage;
  readonly designWidth: number;
  readonly designHeight: number;
  input!: Input;
  /** Set to true while an ad plays or the game is paused; scenes should freeze. */
  paused = false;

  constructor(private readonly options: GameOptions) {
    this.storage = new SafeStorage(options.id);
    this.designWidth = options.designWidth ?? DESIGN_WIDTH;
    this.designHeight = options.designHeight ?? DESIGN_HEIGHT;
  }

  async start(): Promise<void> {
    const { parent } = this.options;
    await this.app.init({
      resizeTo: parent,
      background: this.options.background ?? "#101820",
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    parent.appendChild(this.app.canvas);
    this.app.stage.addChild(this.stage);
    // Clip to the design area so nothing draws into the letterbox bars.
    const mask = new Graphics().rect(0, 0, this.designWidth, this.designHeight).fill("#ffffff");
    this.stage.addChild(mask);
    this.stage.mask = mask;
    this.input = new Input(this.app.canvas, this.options.actionKeys);

    this.app.renderer.on("resize", () => this.layout());
    this.layout();

    this.app.ticker.add((ticker) => {
      const dt = Math.min(ticker.deltaMS / 1000, 0.1);
      this.input.update(dt);
      if (!this.paused) this.scenes.update(dt);
      this.input.endFrame();
    });
  }

  /** Convert canvas pixel coordinates (e.g. `input.pointer`) to design coordinates. */
  toDesign(x: number, y: number): { x: number; y: number } {
    return {
      x: (x - this.stage.position.x) / this.stage.scale.x,
      y: (y - this.stage.position.y) / this.stage.scale.y,
    };
  }

  private layout(): void {
    const { width, height } = this.app.screen;
    const fit = fitScale(width, height, this.designWidth, this.designHeight);
    this.stage.scale.set(fit.scale);
    this.stage.position.set(fit.offsetX, fit.offsetY);
  }
}
