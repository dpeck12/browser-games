import { Container, Graphics } from "pixi.js";
import type { GameAudio } from "./audio";

/**
 * A small speaker button for the HUD. Draws in design coordinates and is
 * hit-tested by the scene, like the pause buttons. Place it beside the pause
 * button; tapping toggles the player's persisted mute (`GameAudio.toggleMute`).
 *
 * Usage in a scene:
 *   const mute = new MuteButton(audio);          // field
 *   hud.addChild(mute.root);                     // buildHud
 *   mute.place(w - 156, 20);                     // resize (60 px square)
 *   if (input.pressed && mute.contains(p)) mute.toggle();   // update, and treat as a button press
 */
export class MuteButton {
  readonly root = new Container();
  private readonly g = new Graphics();
  private rect = { x: 0, y: 0, w: 60, h: 60 };

  constructor(private readonly audio: GameAudio, private readonly size = 60) {
    this.rect.w = this.rect.h = size;
    this.root.addChild(this.g);
    // Lets display tests find this button and measure its tap target.
    this.root.label = "button";
  }

  /** Top-left corner of the button in design coordinates. */
  place(x: number, y: number): void {
    this.rect = { x, y, w: this.size, h: this.size };
    this.draw();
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

  /** Flip the mute and redraw. Returns the new muted state. */
  toggle(): boolean {
    const muted = this.audio.toggleMute();
    this.draw();
    return muted;
  }

  /** Redraw, e.g. after the mute changed elsewhere (the M key). */
  draw(): void {
    const { x, y, w, h } = this.rect;
    const s = w / 60;
    const muted = this.audio.muted;
    const g = this.g.clear();
    g.roundRect(x, y, w, h, 14 * s).fill({ color: "#000000", alpha: 0.35 });
    // Speaker body and cone.
    g.rect(x + 14 * s, y + 24 * s, 8 * s, 12 * s)
      .poly([x + 22 * s, y + 24 * s, x + 32 * s, y + 16 * s, x + 32 * s, y + 44 * s, x + 22 * s, y + 36 * s])
      .fill("#ffffff");
    if (muted) {
      g.moveTo(x + 38 * s, y + 22 * s).lineTo(x + 50 * s, y + 38 * s)
        .moveTo(x + 50 * s, y + 22 * s).lineTo(x + 38 * s, y + 38 * s)
        .stroke({ color: "#ff6b6b", width: 4 * s, cap: "round" });
    } else {
      // The waves are short polylines, not arcs. An arc with no current point is joined to (0,0), and
      // even with a moveTo first, a phone (Android Chrome, 25 Nov 2026) still drew thin lines from the
      // top-left corner into the icon: the arc's round-capped stroke produced long spikes. Explicit points
      // with round joins have no such failure.
      const cx = x + 32 * s;
      const cy = y + 30 * s;
      const steps = 10;
      for (const r of [9 * s, 16 * s]) {
        for (let i = 0; i <= steps; i++) {
          const a = -0.9 + (1.8 * i) / steps;
          const px = cx + r * Math.cos(a);
          const py = cy + r * Math.sin(a);
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.stroke({ color: "#ffffff", width: 3.5 * s, cap: "round", join: "round" });
      }
    }
  }
}
