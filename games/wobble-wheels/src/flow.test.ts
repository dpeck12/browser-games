import { describe, expect, it } from "vitest";
import { RunBreaks } from "@bg/portal";
import { isFrozen, playTarget } from "./flow";

describe("playTarget", () => {
  it("goes straight to course 1 on a first launch", () => {
    expect(playTarget([0, 0, 0])).toBe("level");
    expect(playTarget([])).toBe("level");
  });
  it("opens the course list once any course is finished", () => {
    expect(playTarget([1, 0, 0])).toBe("select");
  });
});

describe("isFrozen", () => {
  it("freezes for an ad or a hidden tab only", () => {
    expect(isFrozen(false, false)).toBe(false);
    expect(isFrozen(true, false)).toBe(true);
    expect(isFrozen(false, true)).toBe(true);
  });
});

describe("result-screen break cadence", () => {
  it("never before the first run, then at most every second run", async () => {
    let calls = 0;
    let t = 0;
    const breaks = new RunBreaks({ commercialBreak: async () => (calls++, true) }, 2, 0, () => (t += 100_000));
    expect(await breaks.beforeNextRun()).toBe(false);
    breaks.runEnded();
    expect(await breaks.beforeNextRun()).toBe(false);
    breaks.runEnded();
    expect(await breaks.beforeNextRun()).toBe(true);
    breaks.runEnded();
    expect(await breaks.beforeNextRun()).toBe(false);
    expect(calls).toBe(1);
  });
});
