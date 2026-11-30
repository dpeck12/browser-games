import { describe, expect, it } from "vitest";
import { teachShowing } from "./teach-gate";

describe("teachShowing", () => {
  it("shows only while playing, unblocked and active", () => {
    expect(teachShowing("playing", false, true)).toBe(true);
    expect(teachShowing("playing", true, true)).toBe(false);
    expect(teachShowing("playing", false, false)).toBe(false);
    for (const m of ["title", "paused", "falling", "over"]) expect(teachShowing(m, false, true)).toBe(false);
  });
});
