import { describe, expect, it } from "vitest";
import play from "./play.ts?raw";

/** Strip comments so a mention in a doc comment does not count as a call. */
const code = play.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("Pebble Colony ads go through RunBreaks (#187)", () => {
  it("builds a RunBreaks from the portal", () => {
    expect(code).toMatch(/new RunBreaks\(portal\)/);
  });

  it("never calls commercialBreak directly", () => {
    expect(code).not.toMatch(/\.commercialBreak\(/);
  });

  it("counts finished runs and asks RunBreaks before the next one", () => {
    expect(code).toMatch(/breaks\.runEnded\(\)/);
    expect(code).toMatch(/breaks\.beforeNextRun\(\)/);
  });
});
