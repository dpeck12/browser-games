import { Application, Container, Graphics } from "pixi.js";
import { Input } from "./input";
import { DESIGN_HEIGHT, DESIGN_WIDTH, expandFit, fitScale } from "./scale";
import { SceneManager } from "./scene";
import { SafeStorage, type SaveBackend } from "./storage";
import { installTestHook } from "./test-hook";
import { readInsets, requestFullViewport } from "./safe-area";

export interface GameOptions {
  /** Short id used to namespace save data, e.g. "ragdoll-duel". */
  id: string;
  /** Element the canvas is added to. */
  parent: HTMLElement;
  background?: string;
  designWidth?: number;
  designHeight?: number;
  actionKeys?: readonly string[];
  /**
   * "expand": on screens wider than the design, show more world sideways
   * instead of bars (scenes must lay out to `viewWidth`). "letterbox": always
   * show exactly the design area. Default "letterbox".
   */
  fit?: "expand" | "letterbox";
  /**
   * "landscape": on touch devices held upright, show a "turn your device"
   * message and set `blocked`. Default "any".
   */
  orientation?: "landscape" | "any";
  /**
   * Opt-in: a design size that follows the screen shape. Called with the canvas size (CSS px) on every layout, before the
   * stage is fitted; the returned size replaces `designWidth` and `designHeight` (the options' values are then only the
   * starting size). A game that uses it re-lays its scene out from `Scene.resize()` when the size changed.
   * Games that do not pass it keep one fixed design size, as before.
   */
  designFor?: (screenWidth: number, screenHeight: number) => { width: number; height: number };
}

/**
 * Bootstraps PixiJS with the conventions every game here shares:
 * a scaled design stage, unified input, safe save data and a scene manager.
 * Games build scenes on top of this.
 */
export class Game {
  readonly app = new Application();
  /** Everything in design coordinates goes in here. */
  readonly stage = new Container();
  readonly scenes = new SceneManager(this.stage);
  /** Save data. Replace the backend with `useSaveBackend` before any scene reads it. */
  storage: SafeStorage;
  /** Short id from the options, e.g. "ragdoll-duel". */
  get id(): string {
    return this.options.id;
  }
  /** The design size. Fixed unless the game passes `designFor`, which can change it when the screen shape changes. */
  get designWidth(): number {
    return this.dw;
  }
  get designHeight(): number {
    return this.dh;
  }
  private dw: number;
  private dh: number;
  /** Visible width in design units. Equals designWidth unless fit is "expand". */
  viewWidth: number;
  input!: Input;
  /** Set to true while an ad plays; scenes are not updated. */
  paused = false;
  /** True while the device is in the wrong orientation; scenes should pause play. */
  blocked = false;
  private readonly mask = new Graphics();
  private rotateNotice: HTMLElement | null = null;
  /** The element the canvas fills: the parent minus the safe-area insets, so no button can sit under a notch. */
  private host: HTMLElement | null = null;
  private readonly onWindowResize = (): void => this.applyInsets();

  constructor(private readonly options: GameOptions) {
    this.storage = new SafeStorage(options.id);
    this.dw = options.designWidth ?? DESIGN_WIDTH;
    this.dh = options.designHeight ?? DESIGN_HEIGHT;
    this.viewWidth = this.dw;
  }

  async start(): Promise<void> {
    const { parent } = this.options;
    requestFullViewport();
    // The canvas lives in a host element inset by the safe area. Our resize listener is added before Pixi's
    // (in app.init), so the host is already the right size when Pixi reads it.
    if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
    const host = document.createElement("div");
    host.style.cssText = "position:absolute;overflow:hidden";
    parent.appendChild(host);
    this.host = host;
    this.applyInsets();
    window.addEventListener("resize", this.onWindowResize);
    window.addEventListener("orientationchange", this.onWindowResize);
    await this.app.init({
      resizeTo: host,
      background: this.options.background ?? "#101820",
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    host.appendChild(this.app.canvas);
    this.app.stage.addChild(this.stage);
    // Clip to the visible area so nothing draws into any letterbox bars.
    this.stage.addChild(this.mask);
    this.stage.mask = this.mask;
    this.input = new Input(this.app.canvas, this.options.actionKeys);
    if (this.options.orientation === "landscape") this.rotateNotice = createRotateNotice(parent);

    this.app.renderer.on("resize", () => this.layout());
    this.layout();
    installTestHook(this);

    this.app.ticker.add((ticker) => {
      const dt = Math.min(ticker.deltaMS / 1000, 0.1);
      this.input.update(dt);
      if (!this.paused) this.scenes.update(dt);
      this.input.endFrame();
    });
  }

  /**
   * Store saves somewhere other than localStorage, e.g. a portal's own save
   * module (CrazyGames requires this). Call after `portal.init()` and before
   * the first scene loads, since anything already read stays as it was.
   * `undefined` keeps the default.
   */
  useSaveBackend(backend: SaveBackend | null | undefined): void {
    if (backend === undefined) return;
    this.storage.useBackend(backend);
  }

  /** Convert canvas pixel coordinates (e.g. `input.pointer`) to design coordinates. */
  toDesign(x: number, y: number): { x: number; y: number } {
    return {
      x: (x - this.stage.position.x) / this.stage.scale.x,
      y: (y - this.stage.position.y) / this.stage.scale.y,
    };
  }

  /** Sizes the host to the parent minus the safe-area insets. The area outside it shows the page, in the game's background colour. */
  private applyInsets(): void {
    const host = this.host;
    if (!host) return;
    const { top, right, bottom, left } = readInsets();
    host.style.left = `${left}px`;
    host.style.right = `${right}px`;
    host.style.top = `${top}px`;
    host.style.bottom = `${bottom}px`;
    this.options.parent.style.background = this.options.background ?? "#101820";
  }

  private layout(): void {
    const { width, height } = this.app.screen;
    if (this.options.designFor) {
      const d = this.options.designFor(width, height);
      this.dw = d.width;
      this.dh = d.height;
    }
    const fit =
      this.options.fit === "expand"
        ? expandFit(width, height, this.designWidth, this.designHeight)
        : { ...fitScale(width, height, this.designWidth, this.designHeight), viewWidth: this.designWidth };
    this.viewWidth = fit.viewWidth;
    this.stage.scale.set(fit.scale);
    this.stage.position.set(fit.offsetX, fit.offsetY);
    this.mask.clear().rect(0, 0, this.viewWidth, this.designHeight).fill("#ffffff");

    if (this.rotateNotice) {
      const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      this.blocked = touch && height > width;
      this.rotateNotice.style.display = this.blocked ? "flex" : "none";
    }
    this.scenes.resize();
  }
}

function createRotateNotice(parent: HTMLElement): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("role", "status");
  el.style.cssText =
    "position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:center;" +
    "gap:16px;background:#0f2f52;color:#fff;font:700 22px system-ui,sans-serif;text-align:center;padding:24px;z-index:10";
  el.innerHTML =
    '<div style="width:44px;height:72px;border:4px solid #fff;border-radius:10px;transform:rotate(90deg)"></div>' +
    "<div>Turn your device sideways to play</div>";
  if (getComputedStyle(parent).position === "static") parent.style.position = "relative";
  parent.appendChild(el);
  return el;
}
