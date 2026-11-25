import { describe, expect, it } from "vitest";
import { afterBreak, tipsDone } from "./flow";

describe("retry flow", () => {
  it("restarts on the same tap when no ad ran", () => {
    expect(afterBreak(false)).toBe("playing");
  });
  it("waits for a fresh tap after an ad", () => {
    expect(afterBreak(true)).toBe("ready");
  });
  it("tips stay until both hop and drop are learned", () => {
    expect(tipsDone(true, false)).toBe(false);
    expect(tipsDone(false, true)).toBe(false);
    expect(tipsDone(true, true)).toBe(true);
  });
});
