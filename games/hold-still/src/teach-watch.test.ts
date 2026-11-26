import { describe, expect, it } from "vitest";
import { MoveStopWatch, shouldTeach } from "./teach-watch";

describe("MoveStopWatch", () => {
  it("does not complete while standing still from the start", () => {
    const w = new MoveStopWatch();
    for (let i = 0; i < 100; i++) expect(w.update(0.1, 0)).toBe(false);
  });

  it("does not complete while still moving, or after a twitch", () => {
    const w = new MoveStopWatch();
    for (let i = 0; i < 50; i++) expect(w.update(0.1, 1)).toBe(false);
    const t = new MoveStopWatch();
    expect(t.update(0.05, 1)).toBe(false);
    for (let i = 0; i < 50; i++) expect(t.update(0.1, 0)).toBe(false);
  });

  it("completes after a real move followed by a short stop", () => {
    const w = new MoveStopWatch();
    for (let i = 0; i < 10; i++) w.update(0.05, 0.8);
    expect(w.update(0.1, 0)).toBe(false);
    expect(w.update(0.1, 0)).toBe(false);
    expect(w.update(0.15, 0)).toBe(true);
  });

  it("restarts the stop timer when movement resumes", () => {
    const w = new MoveStopWatch();
    for (let i = 0; i < 10; i++) w.update(0.05, 0.8);
    w.update(0.25, 0);
    w.update(0.05, 0.8);
    expect(w.update(0.2, 0)).toBe(false);
  });
});

describe("shouldTeach", () => {
  it("only for a fresh save that has not been taught", () => {
    expect(shouldTeach(0, false)).toBe(true);
    expect(shouldTeach(0, true)).toBe(false);
    expect(shouldTeach(1, false)).toBe(false);
  });
});
