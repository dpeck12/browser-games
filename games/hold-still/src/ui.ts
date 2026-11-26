import { Container, Graphics, Text, type TextStyleOptions } from "pixi.js";

export const FONT = "system-ui, -apple-system, Segoe UI, sans-serif";
/** Smallest on-screen-readable size: 31 design px is 14 px on a 852x393 phone (#27). */
const MIN_FONT = 31;

export const style = (size: number, extra: TextStyleOptions = {}): TextStyleOptions => ({
  fill: "#ffffff",
  fontFamily: FONT,
  fontSize: Math.max(size, MIN_FONT),
  fontWeight: "700",
  ...extra,
});

/** A big rounded button drawn with shapes, hit-tested in design coordinates. */
export class Button {
  readonly root = new Container();
  private readonly bg = new Graphics();
  private readonly label: Text;
  private readonly icon = new Graphics();
  private rect = { x: 0, y: 0, w: 0, h: 0 };

  constructor(
    text: string,
    private readonly color: string,
    private readonly w = 280,
    private readonly h = 84,
  ) {
    this.label = new Text({ text, style: style(36, { fill: "#0b0f24" }) });
    this.label.anchor.set(0.5);
    this.root.addChild(this.bg, this.icon, this.label);
    // Lets display tests find this button and measure its tap target.
    this.root.label = "button";
  }

  setText(text: string): void {
    this.label.text = text;
  }

  /** Small "video" icon at the left edge, for rewarded buttons when ads are on. */
  setVideoIcon(on: boolean): void {
    this.icon.clear();
    if (!on) return;
    const x = this.rect.x + 26;
    const y = this.rect.y + this.h / 2;
    this.icon.roundRect(x, y - 13, 30, 26, 5).fill("#0b0f24").poly([x + 30, y - 6, x + 42, y - 13, x + 42, y + 13, x + 30, y + 6]).fill("#0b0f24");
  }

  /** Centre the button at (cx, cy). */
  place(cx: number, cy: number): void {
    this.rect = { x: cx - this.w / 2, y: cy - this.h / 2, w: this.w, h: this.h };
    this.bg.clear().roundRect(this.rect.x, this.rect.y, this.w, this.h, 22).fill(this.color);
    this.label.position.set(cx, cy);
  }

  contains(p: { x: number; y: number }): boolean {
    const r = this.rect;
    return this.root.visible && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }
}
