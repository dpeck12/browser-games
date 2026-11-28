import { describe, expect, it } from "vitest";
import { DAYS } from "./days";
import { nextDayLine, whatIsNew } from "./next-day";

describe("next-day line on the win screen", () => {
  it("says which day is next, out of how many, and its name", () => {
    expect(nextDayLine(0)).toBe(`Next: day 2 of ${DAYS.length}, ${DAYS[1]!.name} (new: bigger orders)`);
  });

  it("is empty after the last day", () => {
    expect(nextDayLine(DAYS.length - 1)).toBe("");
  });

  it("names tea on the first Tea Wharf day and fog the first time it appears", () => {
    const tea = DAYS.findIndex((d) => d.harbour === 1);
    expect(nextDayLine(tea - 1)).toContain("new: tea cargo");
    const fog = DAYS.findIndex((d) => d.fog);
    expect(nextDayLine(fog - 1)).toContain("new: fog");
  });

  it("whatIsNew is empty when nothing changed, and the first day has no earlier day", () => {
    const d = { ...DAYS[2]! };
    expect(whatIsNew(d, d)).toBe("");
    expect(whatIsNew(DAYS[0]!, undefined)).toBe("");
  });

  it("every day line fits on one screen line (under 60 characters)", () => {
    for (let i = 0; i < DAYS.length - 1; i++) expect(nextDayLine(i).length).toBeLessThan(60);
  });
});
