import type { Graphics } from "pixi.js";
import type { ChainShape, CircleShape, EdgeShape, PolygonShape, World } from "planck";
import { toPixels } from "./units";

export interface DebugDrawStyle {
  dynamic: string;
  static: string;
  sleeping: string;
  lineWidth: number;
}

const DEFAULT_STYLE: DebugDrawStyle = {
  dynamic: "#7fd1ff",
  static: "#8a96a3",
  sleeping: "#4a5866",
  lineWidth: 2,
};

/**
 * Outline every fixture in the world onto a Graphics object.
 *
 * Prototypes use this as their only renderer until real art exists, which is
 * enough to run Poki playtests on core feel before spending time on visuals.
 */
export function debugDraw(world: World, g: Graphics, style: Partial<DebugDrawStyle> = {}): void {
  const s = { ...DEFAULT_STYLE, ...style };
  g.clear();
  for (let body = world.getBodyList(); body; body = body.getNext()) {
    const color = body.isStatic() ? s.static : body.isAwake() ? s.dynamic : s.sleeping;
    for (let f = body.getFixtureList(); f; f = f.getNext()) {
      const shape = f.getShape();
      switch (shape.getType()) {
        case "circle": {
          const c = shape as CircleShape;
          const p = body.getWorldPoint(c.getCenter());
          const r = toPixels(c.getRadius());
          const edge = body.getWorldPoint({ x: c.getCenter().x + c.getRadius(), y: c.getCenter().y });
          g.circle(toPixels(p.x), toPixels(p.y), r)
            .moveTo(toPixels(p.x), toPixels(p.y))
            .lineTo(toPixels(edge.x), toPixels(edge.y))
            .stroke({ color, width: s.lineWidth });
          break;
        }
        case "polygon": {
          const poly = shape as PolygonShape;
          const pts: number[] = [];
          for (let i = 0; i < poly.m_count; i++) {
            const v = body.getWorldPoint(poly.m_vertices[i]!);
            pts.push(toPixels(v.x), toPixels(v.y));
          }
          g.poly(pts, true).stroke({ color, width: s.lineWidth });
          break;
        }
        case "edge": {
          const e = shape as EdgeShape;
          const a = body.getWorldPoint(e.m_vertex1);
          const b = body.getWorldPoint(e.m_vertex2);
          g.moveTo(toPixels(a.x), toPixels(a.y)).lineTo(toPixels(b.x), toPixels(b.y)).stroke({ color, width: s.lineWidth });
          break;
        }
        case "chain": {
          const ch = shape as ChainShape;
          for (let i = 0; i < ch.m_count; i++) {
            const v = body.getWorldPoint(ch.getVertex(i));
            if (i === 0) g.moveTo(toPixels(v.x), toPixels(v.y));
            else g.lineTo(toPixels(v.x), toPixels(v.y));
          }
          g.stroke({ color, width: s.lineWidth });
          break;
        }
      }
    }
  }
}
