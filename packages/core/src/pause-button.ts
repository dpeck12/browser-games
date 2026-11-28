import { Container, Graphics } from "pixi.js";
import { drawIcon } from "./hud";

/**
 * The pause button for the HUD: a rounded dark square with the pause icon, the same size as the pause buttons the
 * other games draw. Place it beside the mute button (mute at `vw - 104`, so pause at `vw - 204`). The scene
 * hit-tests it like any HUD button and treats the press as a button press, so it never also acts on the board.
 *
 *   private readonly pauseButton = new PauseButton(T.text);                 // field
 *   hud.addChild(this.pauseButton.root);                                    // buildHud
 *   this.pauseButton.place(vw - 204, 12);                                   // resize
 *   this.pauseButton.root.visible = this.canPause();                        // update
 *   if (input.pointerPressed && this.pauseButton.contains(p)) this.pause(); // update
 */
export class PauseButton {
  readonly root = new Container();
  private readonly g = new Graphics();
  private rect = { x: 0, y: 0, w: 88, h: 88 };

  constructor(
    private readonly iconColour = "#ffffff",
    private readonly size = 88,
  ) {
    this.rect.w = this.rect.h = size;
    this.root.addChild(this.g);
    // Lets display tests find this button and measure its tap target.
    this.root.label = "button";
  }

  /** Top-left corner in design coordinates. Redraws. */
  place(x: number, y: number): void {
    this.rect = { x, y, w: this.size, h: this.size };
    const { w, h } = this.rect;
    this.g.clear().roundRect(x, y, w, h, 14 * (w / 60)).fill({ color: "#000000", alpha: 0.35 });
    drawIcon(this.g, "pause", x + w / 2, y + h / 2, Math.round(w / 2), this.iconColour);
  }

  /** Where the button is, in design units. Read-only copy. */
  get bounds(): { x: number; y: number; w: number; h: number } {
    return { ...this.rect };
  }

  /** True when the button and every parent container are visible (a hidden HUD must not eat taps). */
  private get shown(): boolean {
    for (let n: Container | null = this.root; n; n = n.parent) if (!n.visible) return false;
    return true;
  }

  contains(p: { x: number; y: number }): boolean {
    const r = this.rect;
    return this.shown && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  }
}
