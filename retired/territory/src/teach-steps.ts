import type { TeachStep } from "@bg/core";
import type { MapDef } from "./sim/world";

/**
 * The first-minute demo: drag from the player's start island to the nearest neutral island it has a bridge to.
 * Kept apart from the scene so it can be tested without Pixi. `offsetX` is the map's horizontal view offset
 * (the HUD layer is not shifted by it, the map is). Returns [] when the map has no such island.
 */
export function teachSteps(map: MapDef, offsetX: number): TeachStep[] {
  const start = map.towns.findIndex((t) => t.owner === 0);
  if (start < 0) return [];
  const src = map.towns[start]!;
  let best = -1;
  let bestD = Infinity;
  for (const [a, b] of map.bridges) {
    const other = a === start ? b : b === start ? a : -1;
    if (other < 0 || map.towns[other]!.owner !== -1) continue;
    const d = Math.hypot(map.towns[other]!.x - src.x, map.towns[other]!.y - src.y);
    if (d < bestD) {
      best = other;
      bestD = d;
    }
  }
  if (best < 0) return [];
  const dst = map.towns[best]!;
  return [
    {
      kind: "drag",
      from: { x: src.x + offsetX, y: src.y },
      to: { x: dst.x + offsetX, y: dst.y },
      label: "Drag to send troops",
    },
  ];
}
