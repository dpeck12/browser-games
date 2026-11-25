import { describe, expect, it } from "vitest";
import { dayKey, dayNumber } from "./date";

describe("date helpers", () => {
  it("formats local dates as YYYY-MM-DD", () => {
    expect(dayKey(new Date(2026, 11, 3))).toBe("2026-12-03");
    expect(dayKey(new Date(2027, 0, 31))).toBe("2027-01-31");
  });

  it("counts calendar days across month ends, leap days and clock changes", () => {
    expect(dayNumber("2026-12-01") - dayNumber("2026-11-30")).toBe(1);
    expect(dayNumber("2028-03-01") - dayNumber("2028-02-29")).toBe(1);
    expect(dayNumber("2027-03-29") - dayNumber("2027-03-28")).toBe(1);
    expect(dayNumber("1970-01-02")).toBe(1);
  });
});
