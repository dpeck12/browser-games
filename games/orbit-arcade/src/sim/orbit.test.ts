import { describe, expect, it } from "vitest";
import { botCommand } from "./bot";
import { RING_COUNT, TUNING, TapHold, initialState, isLive, revive, score, stepOrbit, touches, type Command, type OrbitState } from "./orbit";

const DT = 1 / 60;

function run(seed: number, seconds: number, pilot: (s: OrbitState) => Command = () => 0): OrbitState {
  const s = initialState(seed);
  for (let i = 0; i < seconds * 60 && s.status === "playing"; i++) stepOrbit(s, pilot(s), DT);
  return s;
}

describe("orbit sim", () => {
  it("hops out and drops in between rings, clamped to the three rings", () => {
    const s = initialState(1);
    stepOrbit(s, -1, DT);
    expect(s.ring).toBe(0);
    stepOrbit(s, 1, DT);
    expect(s.ring).toBe(1);
    for (let i = 0; i < 10; i++) stepOrbit(s, 0, DT);
    expect(s.radius).toBe(TUNING.ringRadii[1]);
    stepOrbit(s, 1, DT);
    stepOrbit(s, 1, DT);
    expect(s.ring).toBe(2);
    expect(s.hops).toBe(2);
  });

  it("is deterministic for a seed", () => {
    const a = run(42, 40, botCommand);
    const b = run(42, 40, botCommand);
    expect(a.time).toBe(b.time);
    expect(a.dustCollected).toBe(b.dustCollected);
    expect(a.hazards).toEqual(b.hazards);
  });

  it("sends the first hazard slowly on a ring the ship isn't on", () => {
    const s = initialState(7);
    while (s.hazards.length === 0) stepOrbit(s, 0, DT);
    const h = s.hazards[0]!;
    expect(h.ring).not.toBe(s.ring);
    expect(Math.abs(h.speed)).toBe(TUNING.debrisSpeed[0]);
  });

  it("telegraphs hazards before they can hit", () => {
    const h = { kind: "debris" as const, ring: 0, angle: 1, speed: 0, age: 0, life: 5 };
    expect(touches(TUNING.ringRadii[0], 1, h)).toBe(false);
    h.age = TUNING.telegraph;
    expect(isLive(h)).toBe(true);
    expect(touches(TUNING.ringRadii[0], 1, h)).toBe(true);
    expect(touches(TUNING.ringRadii[1], 1, h)).toBe(false);
  });

  it("crashes an idle ship eventually and records the cause", () => {
    const s = run(3, 300);
    expect(s.status).toBe("crashed");
    expect(s.cause).not.toBeNull();
  });

  it("scores time and stardust", () => {
    const s = initialState(1);
    s.time = 12.34;
    s.dustCollected = 3;
    expect(score(s)).toBe(123 + 3 * TUNING.pointsPerDust);
  });

  it("revive clears nearby hazards and shields the ship", () => {
    const s = run(3, 300);
    revive(s);
    expect(s.status).toBe("playing");
    for (let i = 0; i < 60; i++) stepOrbit(s, 0, DT);
    expect(s.status).toBe("playing");
  });

  it("every spawn pattern leaves a way through: the bot survives 75 s on 12 seeds", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = run(seed, 75, botCommand);
      expect({ seed, time: Math.round(s.time) }).toEqual({ seed, time: 75 });
    }
  });

  it("brings comets in only after the warm-up", () => {
    const s = initialState(5);
    let firstComet = Infinity;
    for (let i = 0; i < 60 * 60 && s.status === "playing"; i++) {
      stepOrbit(s, botCommand(s), DT);
      if (s.hazards.some((h) => h.kind === "comet")) firstComet = Math.min(firstComet, s.time);
    }
    expect(firstComet).toBeGreaterThanOrEqual(TUNING.cometFrom);
    expect(firstComet).toBeLessThan(60);
  });
});

describe("tap and hold", () => {
  it("a press hops out immediately; release adds nothing", () => {
    const t = new TapHold();
    expect(t.update(true, true, false, 0, 0)).toBe(1);
    expect(t.update(false, true, false, 0.1, 1)).toBe(0);
    expect(t.update(false, false, true, 0, 1)).toBe(0);
  });

  it("a hold drops in once, netting one ring in from where the press began", () => {
    const t = new TapHold();
    expect(t.update(true, true, false, 0, 1)).toBe(1);
    expect(t.update(false, true, false, TUNING.holdToDrop + 0.01, 2)).toBe(-2);
    expect(t.update(false, true, false, 0.6, 0)).toBe(0);
    expect(t.update(false, false, true, 0, 0)).toBe(0);
  });

  it("on the outer ring a press cannot hop, so a hold drops by one", () => {
    const t = new TapHold();
    expect(t.update(true, true, false, 0, RING_COUNT - 1)).toBe(0);
    expect(t.update(false, true, false, TUNING.holdToDrop + 0.01, RING_COUNT - 1)).toBe(-1);
  });

  it("hop out then hold-drop lands one ring in from the start (sim check)", () => {
    for (const start of [1, 2]) {
      const s = initialState(1);
      s.ring = start;
      const t = new TapHold();
      stepOrbit(s, t.update(true, true, false, 0, s.ring), 1 / 60);
      stepOrbit(s, t.update(false, true, false, TUNING.holdToDrop + 0.01, s.ring), 1 / 60);
      expect(s.ring).toBe(start - 1);
    }
  });

  it("cancel swallows the current press", () => {
    const t = new TapHold();
    t.update(true, true, false, 0);
    t.cancel();
    expect(t.update(false, true, false, 1)).toBe(0);
    expect(t.update(false, false, true, 0)).toBe(0);
  });
});
