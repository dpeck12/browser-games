import { describe, expect, it } from "vitest";
import play from "./play.ts?raw";

/** Strip comments so a mention in a doc comment does not count as a call. */
const code = play.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("Letterfall ads go through RunBreaks (#187, design doc 2.4)", () => {
  it("builds a RunBreaks from the portal, one break per 3 rounds", () => {
    expect(code).toMatch(/new RunBreaks\(portal, 3\)/);
  });

  it("never calls commercialBreak or playBreak directly", () => {
    expect(code).not.toMatch(/\.commercialBreak\(/);
    expect(code).not.toMatch(/\.playBreak\(/);
    expect(code).not.toMatch(/rewardedBreak|showRewarded/);
  });

  it("counts finished rounds and asks RunBreaks before the next one", () => {
    expect(code).toMatch(/breaks\.runEnded\(\)/);
    expect(code).toMatch(/breaks\.beforeNextRun\(\)/);
  });
});
