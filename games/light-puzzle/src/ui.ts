import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";

export const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";

export const style = (size: number, extra: TextStyleOptions = {}): TextStyleOptions => ({
  fill: "#ffffff",
  fontFamily: FONT,
  fontSize: size,
  fontWeight: "700",
  ...extra,
});

/**
 * A dismissible hint: dark card, gold edge, a small x in the corner, an optional drawn icon on the
 * left and a short label. Tapping anywhere on it dismisses (the scene hit-tests with `hit`).
 */
export class HintCard {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly icon = new Graphics();
  private readonly label: Text;
  x = 0;
  y = 0;

  constructor(
    public w: number,
    public h: number,
    text: string,
    /** Width reserved on the left for the icon. */
    private readonly iconW: number,
    private readonly drawIcon: (g: Graphics, w: number, h: number) => void,
    fontSize = 26,
  ) {
    this.label = new Text({ text, style: style(fontSize, { fill: "#ffe7a0", align: "left" }) });
    this.label.anchor.set(0, 0.5);
    this.label.position.set(iconW, h / 2);
    this.root.addChild(this.bg, this.icon, this.label);
    this.root.visible = false;
    this.draw();
  }

  place(x: number, y: number): this {
    this.x = x;
    this.y = y;
    this.root.position.set(x, y);
    return this;
  }

  set visible(v: boolean) {
    this.root.visible = v;
  }

  get visible(): boolean {
    return this.root.visible;
  }

  hit(p: { x: number; y: number }): boolean {
    return this.root.visible && p.x >= this.x && p.x <= this.x + this.w && p.y >= this.y && p.y <= this.y + this.h;
  }

  private draw(): void {
    const { w, h } = this;
    this.bg.clear().roundRect(0, 0, w, h, 14).fill({ color: "#0b131c", alpha: 0.92 }).roundRect(0, 0, w, h, 14).stroke({ color: "#ffd166", alpha: 0.8, width: 2 });
    // Dismiss cross.
    this.bg.moveTo(w - 24, 10).lineTo(w - 12, 22).moveTo(w - 12, 10).lineTo(w - 24, 22).stroke({ color: "#ffffff", alpha: 0.6, width: 3, cap: "round" });
    this.drawIcon(this.icon.clear(), this.iconW, h);
  }
}

export type ButtonIcon = "none" | "pause" | "undo" | "restart" | "back";

/** A rounded button drawn with plain shapes. Hit testing is by rectangle in design units. */
export class Button {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly glyph = new Graphics();
  private readonly label: Text;
  private readonly video = new Graphics();
  x = 0;
  y = 0;
  enabled = true;

  constructor(
    text: string,
    public w: number,
    public h: number,
    private readonly color = "#2a4a6e",
    private readonly icon: ButtonIcon = "none",
    fontSize = 28,
  ) {
    this.label = new Text({ text, style: style(fontSize) });
    this.label.anchor.set(0.5);
    this.root.addChild(this.bg, this.glyph, this.label, this.video);
    // Lets display tests find this button and measure its tap target.
    this.root.label = "button";
    this.draw();
  }

  setText(text: string): void {
    if (this.label.text !== text) this.label.text = text;
  }

  /** Small "watch a video" mark in the corner, for rewarded buttons when ads exist. */
  setVideoIcon(on: boolean): void {
    this.video.clear();
    if (!on) return;
    const x = this.w - 30;
    const y = 8;
    this.video.roundRect(x, y, 22, 16, 3).fill("#ffd166").poly([x + 8, y + 4, x + 8, y + 12, x + 15, y + 8]).fill("#1a2a3a");
  }

  place(x: number, y: number): this {
    this.x = x;
    this.y = y;
    this.root.position.set(x, y);
    return this;
  }

  set visible(v: boolean) {
    this.root.visible = v;
  }

  get visible(): boolean {
    return this.root.visible;
  }

  hit(p: { x: number; y: number }): boolean {
    return this.root.visible && this.enabled && p.x >= this.x && p.x <= this.x + this.w && p.y >= this.y && p.y <= this.y + this.h;
  }

  draw(): void {
    const { w, h } = this;
    this.root.alpha = this.enabled ? 1 : 0.4;
    this.bg.clear().roundRect(0, 0, w, h, 14).fill(this.color).roundRect(0, 0, w, h, 14).stroke({ color: "#ffffff", alpha: 0.18, width: 2 });
    this.label.position.set(w / 2, h / 2);
    const g = this.glyph.clear();
    const cx = w / 2;
    const cy = h / 2;
    switch (this.icon) {
      case "pause":
        g.rect(cx - 10, cy - 13, 7, 26).rect(cx + 3, cy - 13, 7, 26).fill("#ffffff");
        break;
      case "undo":
      case "restart": {
        // Curved arrow: an arc plus a head; restart is a near-full circle.
        const sweep = this.icon === "undo" ? Math.PI * 1.1 : Math.PI * 1.7;
        const start = -Math.PI / 2;
        g.arc(cx, cy + 2, 12, start, start + sweep).stroke({ color: "#ffffff", width: 5 });
        const hx = cx + Math.cos(start) * 12;
        const hy = cy + 2 + Math.sin(start) * 12;
        g.poly([hx - 9, hy, hx + 3, hy - 8, hx + 3, hy + 8]).fill("#ffffff");
        break;
      }
      case "back":
        g.poly([cx - 12, cy, cx + 6, cy - 14, cx + 6, cy + 14]).fill("#ffffff");
        break;
      case "none":
        break;
    }
  }
}
