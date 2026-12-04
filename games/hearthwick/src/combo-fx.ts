import { bodyStyle, displayStyle, type GameTheme } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";
import { PALETTE } from "./palette-theme";

/**
 * The chain banner ("Sweet!  x3", "Cross blast", "Lucky! +2 moves") and the screen flash over the board (design doc 4.2).
 * Text rises and fades over BANNER_S. With reduced motion the text appears without the pop or rise and the flash never draws.
 */
const BANNER_S = 1.1;
const FLASH_S = 0.25;
const POP_S = 0.18;

export class ComboFx {
  readonly root = new Container();
  private readonly flashG = new Graphics();
  private readonly text: Text;
  private readonly sub: Text;
  private age = BANNER_S;
  private flashLeft = 0;
  private flashPeak = 0;
  private slowLeft = 0;
  private cx = 0;
  private cy = 0;
  private rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(
    private readonly theme: GameTheme,
    private readonly reduced: () => boolean,
  ) {
    const T = theme.colors;
    this.text = new Text({ text: "", style: displayStyle(theme, theme.scale.heading, { fill: T.accent, align: "center", stroke: { color: T.bg, width: 10, join: "round" } }) });
    this.sub = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { fill: T.text, align: "center", stroke: { color: T.bg, width: 8, join: "round" } }) });
    this.text.anchor.set(0.5);
    this.sub.anchor.set(0.5);
    this.root.addChild(this.flashG, this.text, this.sub);
    this.root.visible = false;
  }

  /** Board rectangle and the banner's centre, in design units. */
  place(rect: { x: number; y: number; w: number; h: number }): void {
    this.rect = rect;
    this.cx = rect.x + rect.w / 2;
    this.cy = rect.y + rect.h * 0.42;
  }

  /** Show a banner. `sub` is an optional second, smaller line. */
  show(text: string, sub = ""): void {
    if (!text && !sub) return;
    this.text.text = text;
    this.sub.text = sub;
    this.age = 0;
    this.root.visible = true;
  }

  flash(strength: number): void {
    if (strength <= 0 || this.reduced()) return;
    this.flashPeak = strength;
    this.flashLeft = FLASH_S;
    this.root.visible = true;
  }

  /** Ask for `seconds` of half speed. */
  slow(seconds: number): void {
    this.slowLeft = Math.max(this.slowLeft, seconds);
  }

  /** Multiplier for the animation clock this frame: 1, or 0.5 during slow-mo. Call once per frame, with the real frame time. */
  timeScale(dt: number): number {
    if (this.slowLeft <= 0) return 1;
    this.slowLeft -= dt;
    return 0.5;
  }

  update(dt: number): void {
    const g = this.flashG.clear();
    if (this.flashLeft > 0) {
      this.flashLeft -= dt;
      const k = Math.max(0, this.flashLeft / FLASH_S);
      // Warm glow: a pale amber wash over the board and two fainter halos spreading past its frame.
      const pk = this.flashPeak * k;
      for (const [grow, share] of [[60, 0.25], [32, 0.4]] as const) g.roundRect(this.rect.x - grow, this.rect.y - grow, this.rect.w + 2 * grow, this.rect.h + 2 * grow, 30 + grow).fill({ color: parseInt(PALETTE.fire.slice(1, 7), 16), alpha: pk * share });
      g.roundRect(this.rect.x - 12, this.rect.y - 12, this.rect.w + 24, this.rect.h + 24, 30).fill({ color: parseInt(PALETTE.glow.slice(1, 7), 16), alpha: pk * 0.9 });
    }
    if (this.age < BANNER_S) {
      this.age += dt;
      const k = Math.min(1, this.age / BANNER_S);
      const reduced = this.reduced();
      const pop = reduced ? 1 : Math.min(1, this.age / POP_S);
      const rise = reduced ? 0 : -40 * k;
      const alpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      const scale = reduced ? 1 : 0.7 + 0.3 * pop + (pop < 1 ? 0.15 * Math.sin(pop * Math.PI) : 0);
      this.text.position.set(this.cx, this.cy + rise);
      this.text.alpha = alpha;
      this.text.scale.set(scale);
      this.sub.position.set(this.cx, this.cy + rise + 56);
      this.sub.alpha = alpha;
    } else if (this.flashLeft <= 0) {
      this.text.text = "";
      this.sub.text = "";
      this.root.visible = false;
    }
  }
}
