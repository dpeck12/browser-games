import { describe, expect, it } from "vitest";
import { WorldView } from "./render";

// #134: after a crash and retry the kite's tail must start empty, not stretch from the crash site to the start.
describe("kite tail", () => {
  it("clearTrail empties the tail", () => {
    const view = new WorldView(1280, 720);
    const trail = (view as unknown as { trail: unknown[] }).trail;
    trail.push({ x: 900, y: 100 }, { x: 910, y: 110 });
    view.clearTrail();
    expect(trail).toHaveLength(0);
  });
});
