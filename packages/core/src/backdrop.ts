import { Container, Graphics } from "pixi.js";
import { Rng } from "./rng";
import { backdropLayers, type BackdropLayer, type BackdropOptions, type BackdropSetting, type Shape } from "./backdrop-shapes";
import { drawVignette, moodGradient } from "./depth";
import type { GameTheme } from "./theme-helpers";

export { BACKDROP_SETTINGS, backdropLayers, backdropShapeCount, type BackdropLayer, type BackdropOptions, type BackdropSetting, type Shape } from "./backdrop-shapes";

function paint(g: Graphics, s: Shape, dx: number): void {
  const a = s.alpha ?? 1;
  if (s.kind === "rect") g.rect(s.x + dx, s.y, s.w, s.h).fill({ color: s.color, alpha: a });
  else if (s.kind === "circle") g.circle(s.x + dx, s.y, s.r).fill({ color: s.color, alpha: a });
  else g.poly(s.points.map((v, i) => (i % 2 === 0 ? v + dx : v))).fill({ color: s.color, alpha: a });
}

/**
 * A themed, seeded scenery backdrop (#218): a sky gradient, three parallax layers and the mood's vignette. Add `root`
 * to the scene behind play objects. Call `scroll(x)` with the camera distance to move the layers (far slowest);
 * without it the backdrop is static. Each layer is drawn once, as two copies for seamless wrapping.
 */
export class Backdrop {
  readonly root = new Container();
  readonly layers: BackdropLayer[];
  private readonly nodes: Graphics[] = [];

  constructor(theme: GameTheme, setting: BackdropSetting, seed: number | Rng, o: BackdropOptions = {}) {
    const w = o.w ?? 1280;
    const h = o.h ?? 720;
    const rng = typeof seed === "number" ? new Rng(seed) : seed;
    const sky = new Graphics().rect(0, 0, w, h).fill(moodGradient(theme, theme.colors.bg));
    this.root.addChild(sky);
    this.layers = backdropLayers(theme, setting, rng, o);
    for (const layer of this.layers) {
      const g = new Graphics();
      for (const s of layer.shapes) {
        paint(g, s, 0);
        paint(g, s, layer.period);
      }
      this.nodes.push(g);
      this.root.addChild(g);
    }
    const v = new Graphics();
    drawVignette(v, theme, w, h);
    this.root.addChild(v);
  }

  /** Moves each layer by its parallax share of `x` (design units of camera travel), wrapping seamlessly. */
  scroll(x: number): void {
    this.layers.forEach((l, i) => {
      const off = (x * l.depth) % l.period;
      this.nodes[i]!.x = -(off < 0 ? off + l.period : off);
    });
  }
}
