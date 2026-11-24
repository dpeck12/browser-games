import { describe, expect, it } from "vitest";
import { GROUND_Y, TUNING, initialState, stepFlight, wallGapCenter, type FlightState } from "./flight";
import type { Hazard, Level } from "./types";

const DT = 1 / 60;

function level(hazards: Hazard[], length = 10_000): Level {
  return { id: "t", name: "t", speed: 300, length, hazards };
}

function run(lv: Level, seconds: number, holding: (s: FlightState) => boolean): FlightState {
  const s = initialState(lv);
  for (let i = 0; i < Math.round(seconds / DT) && s.status === "flying"; i++) stepFlight(lv, s, holding(s), DT);
  return s;
}

describe("kite movement", () => {
  it("rises while holding and falls when released", () => {
    const lv = level([]);
    expect(run(lv, 0.5, () => true).y).toBeLessThan(360);
    expect(run(lv, 0.5, () => false).y).toBeGreaterThan(360);
  });

  it("eases toward its rise speed rather than jumping", () => {
    const lv = level([]);
    const s = initialState(lv);
    stepFlight(lv, s, true, DT);
    expect(s.vy).toBeLessThan(0);
    expect(s.vy).toBeGreaterThan(TUNING.riseSpeed);
  });

  it("is held at the top of the sky instead of crashing", () => {
    const s = run(level([]), 4, () => true);
    expect(s.status).toBe("flying");
    expect(s.y).toBeCloseTo(TUNING.kiteRadius);
  });

  it("crashes into the ground", () => {
    const s = run(level([]), 4, () => false);
    expect(s.status).toBe("crashed");
    expect(s.cause).toBe("ground");
  });

  it("moves forward at the level speed", () => {
    expect(run(level([]), 1, () => true).x).toBeCloseTo(300, 0);
  });

  it("finishes at the level length", () => {
    const s = run(level([], 600), 3, (k) => k.y > 360);
    expect(s.status).toBe("finished");
  });
});

describe("hazards", () => {
  const wall: Hazard = { kind: "wall", x: 600, w: 70, gapY: 360, gapH: 200 };

  it("passes through a wall gap when level with it", () => {
    // Hold around the start height: hold when below 360, release when above.
    const s = run(level([wall], 900), 4, (k) => k.y > 360);
    expect(s.status).toBe("finished");
  });

  it("crashes into a wall outside the gap", () => {
    const s = run(level([wall], 900), 4, () => true);
    expect(s.status).toBe("crashed");
    expect(s.cause).toBe("wall");
  });

  it("moves a gap over time", () => {
    const moving = { kind: "wall" as const, x: 0, w: 70, gapY: 300, gapH: 200, amp: 100, period: 4 };
    expect(wallGapCenter(moving, 0)).toBeCloseTo(300);
    expect(wallGapCenter(moving, 1)).toBeCloseTo(400);
    expect(wallGapCenter(moving, 3)).toBeCloseTo(200);
  });

  it("an up-gust lifts a falling kite", () => {
    const calm = run(level([]), 1, () => false);
    const lifted = run(level([{ kind: "gust", x: 0, w: 1000, top: 0, bottom: GROUND_Y, force: -900 }]), 1, () => false);
    expect(lifted.y).toBeLessThan(calm.y);
  });

  it("crashes into a spinning bar's pivot", () => {
    const s = run(level([{ kind: "bar", x: 400, y: 360, halfLength: 80, speed: 2 }], 900), 3, (k) => k.y > 360);
    expect(s.status).toBe("crashed");
    expect(s.cause).toBe("bar");
  });

  it("flies safely past a bar outside its reach", () => {
    const s = run(level([{ kind: "bar", x: 400, y: 600, halfLength: 80, speed: 2 }], 900), 3, (k) => k.y > 300);
    expect(s.status).toBe("finished");
  });
});

describe("determinism", () => {
  it("gives identical results for identical input", () => {
    const lv = level([
      { kind: "wall", x: 600, w: 70, gapY: 360, gapH: 200, amp: 80, period: 2 },
      { kind: "bar", x: 1200, y: 300, halfLength: 90, speed: 2.2 },
    ]);
    const pattern = (s: FlightState) => Math.floor(s.t * 3) % 2 === 0;
    expect(run(lv, 5, pattern)).toEqual(run(lv, 5, pattern));
  });
});
