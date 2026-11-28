import { Button, bodyStyle, drawPanel, type GameTheme } from "@bg/core";
import { Container, Graphics, Text } from "pixi.js";

/**
 * A dismissible hint: a themed panel, a small x in the corner, an optional drawn icon on the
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
    private readonly theme: GameTheme,
    public w: number,
    public h: number,
    text: string,
    /** Width reserved on the left for the icon. */
    private readonly iconW: number,
    private readonly drawIcon: (g: Graphics, w: number, h: number) => void,
    fontSize = theme.scale.caption,
  ) {
    this.label = new Text({ text, style: bodyStyle(theme, fontSize, { fill: theme.colors.accent, align: "left" }) });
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
    drawPanel(this.bg.clear(), this.theme, 0, 0, w, h);
    // Dismiss cross.
    this.bg.moveTo(w - 30, h / 2 - 6).lineTo(w - 18, h / 2 + 6).moveTo(w - 18, h / 2 - 6).lineTo(w - 30, h / 2 + 6).stroke({ color: this.theme.colors.textMuted, width: 3, cap: "round" });
    this.drawIcon(this.icon.clear(), this.iconW, h);
  }
}

export type ButtonIcon = "pause" | "undo" | "restart" | "back";

/** A round themed button (core Button, 88 x 88) with a drawn glyph on top instead of a label. */
export class IconButton extends Button {
  private readonly glyph = new Graphics();

  constructor(theme: GameTheme, icon: ButtonIcon) {
    super(theme, "", "secondary", 88, 88);
    this.root.addChild(this.glyph);
    drawGlyph(this.glyph, icon, theme.colors.text);
  }

  override place(cx: number, cy: number): void {
    super.place(cx, cy);
    this.glyph.position.set(cx, cy);
  }
}

/** Draws the glyph centred on (0, 0). */
function drawGlyph(g: Graphics, icon: ButtonIcon, color: string): void {
  g.clear();
  switch (icon) {
    case "pause":
      g.rect(-10, -13, 7, 26).rect(3, -13, 7, 26).fill(color);
      break;
    case "undo":
    case "restart": {
      // Curved arrow: an arc plus a head; restart is a near-full circle.
      const sweep = icon === "undo" ? Math.PI * 1.1 : Math.PI * 1.7;
      const start = -Math.PI / 2;
      g.moveTo(Math.cos(start) * 12, 2 + Math.sin(start) * 12).arc(0, 2, 12, start, start + sweep).stroke({ color, width: 5 });
      const hx = Math.cos(start) * 12;
      const hy = 2 + Math.sin(start) * 12;
      g.poly([hx - 9, hy, hx + 3, hy - 8, hx + 3, hy + 8]).fill(color);
      break;
    }
    case "back":
      g.poly([-12, 0, 6, -14, 6, 14]).fill(color);
      break;
  }
}
