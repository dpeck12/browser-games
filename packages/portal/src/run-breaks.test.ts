import { describe, expect, it } from "vitest";
import { RunBreaks } from "./run-breaks";

function setup(every = 2, gap = 90_000) {
  let t = 1_000_000;
  let calls = 0;
  let result = true;
  let fail = false;
  const rb = new RunBreaks(
    {
      commercialBreak: async () => {
        calls++;
        if (fail) throw new Error("ad failed");
        return result;
      },
    },
    every,
    gap,
    () => t,
  );
  return {
    rb,
    calls: () => calls,
    advance: (ms: number) => (t += ms),
    setResult: (r: boolean) => (result = r),
    setFail: (f: boolean) => (fail = f),
  };
}

describe("RunBreaks", () => {
  it("never shows a break before the first run is over", async () => {
    const s = setup();
    expect(await s.rb.beforeNextRun()).toBe(false);
    expect(s.calls()).toBe(0);
  });

  it("shows one break every second finished run", async () => {
    const s = setup(2, 0);
    s.rb.runEnded();
    expect(await s.rb.beforeNextRun()).toBe(false);
    s.rb.runEnded();
    expect(await s.rb.beforeNextRun()).toBe(true);
    expect(s.calls()).toBe(1);
  });

  it("waits out the minimum gap between breaks", async () => {
    const s = setup(1, 90_000);
    s.rb.runEnded();
    expect(await s.rb.beforeNextRun()).toBe(true);
    s.rb.runEnded();
    s.advance(30_000);
    expect(await s.rb.beforeNextRun()).toBe(false);
    s.advance(61_000);
    expect(await s.rb.beforeNextRun()).toBe(true);
    expect(s.calls()).toBe(2);
  });

  it("reports false when the portal ran no ad, and when the ad throws", async () => {
    const s = setup(1, 0);
    s.rb.runEnded();
    s.setResult(false);
    expect(await s.rb.beforeNextRun()).toBe(false);
    s.setFail(true);
    expect(await s.rb.beforeNextRun()).toBe(false);
  });
});
