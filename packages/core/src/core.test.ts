import { describe, expect, it } from "vitest";
import { FixedStep } from "./loop";
import { Rng, hashSeed } from "./rng";
import { expandFit, fitScale } from "./scale";
import { SafeStorage } from "./storage";

describe("Rng", () => {
  it("is reproducible for the same seed", () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const seqA = Array.from({ length: 5 }, () => a.next());
    const seqB = Array.from({ length: 5 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("differs across seeds", () => {
    expect(new Rng(1).next()).not.toEqual(new Rng(2).next());
  });

  it("int stays inside the inclusive range", () => {
    const r = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const v = r.int(3, 5);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(5);
    }
  });

  it("hashSeed is stable", () => {
    expect(hashSeed("level-1")).toBe(hashSeed("level-1"));
    expect(hashSeed("level-1")).not.toBe(hashSeed("level-2"));
  });
});

describe("FixedStep", () => {
  it("runs whole steps and carries the remainder", () => {
    const fs = new FixedStep(0.1);
    let steps = 0;
    const alpha = fs.advance(0.25, () => steps++);
    expect(steps).toBe(2);
    expect(alpha).toBeCloseTo(0.5);
  });

  it("caps catch-up steps and drops the backlog", () => {
    const fs = new FixedStep(0.1, 3);
    let steps = 0;
    fs.advance(10, () => steps++);
    expect(steps).toBe(3);
    steps = 0;
    fs.advance(0, () => steps++);
    expect(steps).toBe(0);
  });
});

describe("fitScale", () => {
  it("letterboxes a wide screen", () => {
    const f = fitScale(2560, 720);
    expect(f.scale).toBe(1);
    expect(f.offsetX).toBe(640);
    expect(f.offsetY).toBe(0);
  });

  it("pillarboxes a tall screen", () => {
    const f = fitScale(640, 1000);
    expect(f.scale).toBe(0.5);
    expect(f.offsetY).toBe((1000 - 360) / 2);
  });
});

describe("expandFit", () => {
  it("widens the view on a wide phone instead of showing bars", () => {
    // 19.5:9 phone in landscape, 844x390 CSS px.
    const f = expandFit(844, 390);
    expect(f.scale).toBeCloseTo(390 / 720);
    expect(f.viewWidth).toBeCloseTo(844 / (390 / 720));
    expect(f.offsetX).toBeCloseTo(0);
    expect(f.offsetY).toBe(0);
  });

  it("caps the widening at the max aspect and centres the rest", () => {
    const f = expandFit(4000, 720);
    expect(f.viewWidth).toBeCloseTo(720 * (21 / 9));
    expect(f.offsetX).toBeCloseTo((4000 - 1680) / 2);
  });

  it("behaves like fitScale on narrower screens", () => {
    const f = expandFit(1024, 768);
    expect(f.viewWidth).toBe(1280);
    expect(f.scale).toBeCloseTo(0.8);
    expect(f.offsetY).toBeCloseTo((768 - 576) / 2);
  });
});

describe("SafeStorage", () => {
  it("falls back to memory when storage is unavailable", () => {
    const s = new SafeStorage("test", null);
    expect(s.persistent).toBe(false);
    s.set("best", 12);
    expect(s.get("best", 0)).toBe(12);
  });

  it("survives a backend that throws", () => {
    const throwing = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    } as unknown as Storage;
    const s = new SafeStorage("test", throwing);
    s.set("coins", 5);
    expect(s.get("coins", 0)).toBe(5);
    s.remove("coins");
    expect(s.get("coins", 0)).toBe(0);
  });

  it("returns the fallback for corrupt data", () => {
    const backend = {
      getItem: () => "{not json",
      setItem: () => {},
      removeItem: () => {},
    } as unknown as Storage;
    expect(new SafeStorage("t", backend).get("x", "fallback")).toBe("fallback");
  });
});
