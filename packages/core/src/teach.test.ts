import { describe, expect, it } from "vitest";
import { SafeStorage } from "./storage";
import { TEACH_LOOP, TeachOverlay, TeachProgress, handPose, type TeachStep } from "./teach";

const tap: TeachStep = { kind: "tap", at: { x: 400, y: 300 }, label: "Tap here" };
const drag: TeachStep = { kind: "drag", from: { x: 100, y: 200 }, to: { x: 500, y: 200 } };

function memoryStorage(): { storage: SafeStorage; data: Map<string, string> } {
  const data = new Map<string, string>();
  const storage = new SafeStorage("test", {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  });
  return { storage, data };
}

describe("handPose", () => {
  it("a tap lands on its target, presses there, then fades out", () => {
    const landed = handPose(tap, 0.8);
    expect(landed.x).toBeCloseTo(400, 0);
    expect(landed.y).toBeCloseTo(300, 0);
    expect(landed.pressed).toBe(true);
    expect(handPose(tap, 0).alpha).toBe(0);
    expect(handPose(tap, TEACH_LOOP - 0.05).alpha).toBeLessThan(0.2);
  });

  it("a hold lands on its target and stays pressed much longer than a tap", () => {
    const hold: TeachStep = { kind: "hold", at: { x: 400, y: 300 } };
    const pressedAt = (step: TeachStep, t: number) => handPose(step, t).pressed;
    // 0.7 s to arrive: a tap is down for 0.45 s after that, a hold for 1.2 s.
    expect(pressedAt(tap, 1.4)).toBe(false);
    expect(pressedAt(hold, 1.4)).toBe(true);
    expect(pressedAt(hold, 1.8)).toBe(true);
    expect(pressedAt(hold, 2.2)).toBe(false);
    const down = handPose(hold, 1.0);
    expect(down.x).toBeCloseTo(400, 0);
    expect(down.y).toBeCloseTo(300, 0);
    expect(handPose(hold, 0).alpha).toBe(0);
  });

  it("a drag travels from its start to its end while pressed", () => {
    const start = handPose(drag, 0.5);
    const mid = handPose(drag, 1.0);
    const end = handPose(drag, 1.7);
    expect(start.x).toBeCloseTo(100, 0);
    expect(mid.pressed).toBe(true);
    expect(mid.x).toBeGreaterThan(100);
    expect(mid.x).toBeLessThan(500);
    expect(end.x).toBeCloseTo(500, 0);
    expect(end.pressed).toBe(false);
  });

  it("loops, and copes with negative time", () => {
    expect(handPose(tap, 0.8 + TEACH_LOOP).x).toBeCloseTo(handPose(tap, 0.8).x, 6);
    expect(Number.isFinite(handPose(tap, -3).x)).toBe(true);
  });
});

describe("TeachProgress", () => {
  it("steps through the sequence and remembers it only after the last step", () => {
    const { storage } = memoryStorage();
    const p = new TeachProgress(storage, "first-run");
    expect(p.start([tap, drag])).toBe(true);
    expect(p.step).toBe(tap);
    p.complete();
    expect(p.step).toBe(drag);
    expect(p.taught).toBe(false);
    p.complete();
    expect(p.active).toBe(false);
    expect(p.taught).toBe(true);
  });

  it("skipping is remembered too, and a taught sequence never starts again", () => {
    const { storage } = memoryStorage();
    const p = new TeachProgress(storage, "first-run");
    p.start([tap, drag]);
    p.skip();
    expect(p.active).toBe(false);
    expect(new TeachProgress(storage, "first-run").start([tap])).toBe(false);
  });

  it("is remembered per id, so two sequences in one game are independent", () => {
    const { storage } = memoryStorage();
    const a = new TeachProgress(storage, "build");
    a.start([tap]);
    a.complete();
    expect(new TeachProgress(storage, "upgrade").start([tap])).toBe(true);
  });

  it("markTaught remembers the sequence even when it never started", () => {
    const { storage } = memoryStorage();
    new TeachProgress(storage, "x").markTaught();
    expect(new TeachProgress(storage, "x").start([tap])).toBe(false);
  });

  it("does nothing with no steps, and completing or skipping while idle is harmless", () => {
    const { storage } = memoryStorage();
    const p = new TeachProgress(storage, "x");
    expect(p.start([])).toBe(false);
    p.complete();
    p.skip();
    expect(p.taught).toBe(false);
  });
});

describe("TeachOverlay", () => {
  it("is hidden until started, shows while a step is active, and hides when finished", () => {
    const { storage } = memoryStorage();
    const o = new TeachOverlay(storage, "first-run");
    expect(o.root.visible).toBe(false);
    o.start([tap]);
    expect(o.root.visible).toBe(true);
    o.update(0.5);
    o.complete();
    expect(o.root.visible).toBe(false);
    expect(o.active).toBe(false);
  });

  it("never shows again once taught", () => {
    const { storage } = memoryStorage();
    const first = new TeachOverlay(storage, "first-run");
    first.start([tap]);
    first.skip();
    const second = new TeachOverlay(storage, "first-run");
    expect(second.start([tap])).toBe(false);
    expect(second.root.visible).toBe(false);
  });

  it("the Skip button is an 88 px tap target in the top-centre and only responds while showing", () => {
    const { storage } = memoryStorage();
    const o = new TeachOverlay(storage, "first-run");
    o.place(1280, 720);
    expect(o.skipContains({ x: 640, y: 60 })).toBe(false);
    o.start([tap]);
    expect(o.skipContains({ x: 640, y: 60 })).toBe(true);
    expect(o.skipContains({ x: 640, y: 120 })).toBe(false);
    o.skip();
    expect(o.skipContains({ x: 640, y: 60 })).toBe(false);
  });

  it("a quiet Skip draws smaller than its 88 px tap target, which does not shrink", () => {
    const { storage } = memoryStorage();
    const loud = new TeachOverlay(storage, "loud");
    const quiet = new TeachOverlay(storage, "quiet", { quietSkip: true });
    for (const o of [loud, quiet]) o.place(1280, 720);
    expect(loud.skipDrawn.h).toBe(88);
    expect(quiet.skipDrawn.h).toBeLessThan(88);
    expect(quiet.skipDrawn.w).toBeLessThan(loud.skipDrawn.w);
    // Centred in the tap target.
    expect(quiet.skipDrawn.x + quiet.skipDrawn.w / 2).toBeCloseTo(640, 5);
    expect(quiet.skipDrawn.y + quiet.skipDrawn.h / 2).toBeCloseTo(64, 5);
    // A boost (for a tiny stage) grows the pill but never past the tap target, and the target does not move.
    const before = quiet.skipDrawn;
    quiet.setSkipBoost(1.4);
    expect(quiet.skipDrawn.w).toBeGreaterThan(before.w);
    expect(quiet.skipDrawn.h).toBeGreaterThan(before.h);
    expect(quiet.skipDrawn.h).toBeLessThanOrEqual(88);
    quiet.setSkipBoost(5);
    expect(quiet.skipDrawn.w).toBeLessThanOrEqual(150);
    expect(quiet.skipDrawn.h).toBeLessThanOrEqual(88);
    quiet.setSkipBoost(1);
    expect(quiet.skipDrawn.w).toBe(before.w);
    loud.setSkipBoost(1.4);
    expect(loud.skipDrawn.h).toBe(88);
    quiet.start([tap]);
    // The edge of the tap target outside the drawn pill still counts.
    expect(quiet.skipContains({ x: 640, y: 24 })).toBe(true);
    expect(quiet.skipContains({ x: 640, y: 104 })).toBe(true);
  });
});
