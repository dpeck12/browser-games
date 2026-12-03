import { describe, expect, it } from "vitest";
import { HINT_LEVELS, levelLine, mendedFraction, mendedLine, nextLine, pips, repairStage, showHints, upNextLine } from "./mend";
import { emptyProgress, recordWin } from "./progress";

const cleared = (n: number) => {
  const p = emptyProgress();
  for (let i = 1; i <= n; i++) recordWin(p, i, 2, 100);
  return p;
};

describe("village panel words", () => {
  it("names the level inside its building", () => {
    expect(levelLine(1)).toBe("Bakery: level 1 of 4");
    expect(levelLine(4)).toBe("Bakery: level 4 of 4");
    expect(levelLine(5)).toBe("Well: level 1 of 4");
    expect(levelLine(36)).toBe("Clock Tower: level 4 of 4");
  });

  it("counts the mended layers and says lit at four", () => {
    expect(mendedLine(0, 1)).toBe("Bakery: 1 of 4 mended");
    expect(mendedLine(0, 3)).toBe("Bakery: 3 of 4 mended");
    expect(mendedLine(0, 4)).toBe("Bakery: mended and lit");
    expect(mendedLine(8, 2)).toBe("Clock Tower: 2 of 4 mended");
  });

  it("shows the next level on the title and the finished village at the end", () => {
    expect(nextLine(emptyProgress())).toBe("Next: Bakery, level 1 of 4");
    expect(nextLine(cleared(6))).toBe("Next: Well, level 3 of 4");
    expect(nextLine(cleared(36))).toBe("The whole village is mended");
    expect(upNextLine(5)).toBe("Next: Well, level 1 of 4");
  });
});

describe("pips", () => {
  it("marks cleared levels, the level being played, and the rest", () => {
    expect(pips(cleared(0), 0, 1)).toEqual(["now", "todo", "todo", "todo"]);
    expect(pips(cleared(2), 0, 3)).toEqual(["done", "done", "now", "todo"]);
    expect(pips(cleared(4), 0, 0)).toEqual(["done", "done", "done", "done"]);
  });

  it("keeps a replayed level done, and other buildings untouched", () => {
    expect(pips(cleared(6), 0, 2)).toEqual(["done", "done", "done", "done"]);
    expect(pips(cleared(6), 1, 7)).toEqual(["done", "done", "now", "todo"]);
    expect(pips(cleared(6), 2, 0)).toEqual(["todo", "todo", "todo", "todo"]);
  });

  it("uses the same count as the building's stage", () => {
    const p = cleared(10);
    for (let b = 0; b < 9; b++) expect(pips(p, b, 0).filter((s) => s === "done").length / 4).toBe(mendedFraction(p, b));
  });
});

describe("repair animation", () => {
  it("runs from the old stage to the new one, easing out", () => {
    expect(repairStage(2, 3, 0, false)).toBe(2);
    expect(repairStage(2, 3, 1, false)).toBe(3);
    expect(repairStage(2, 3, 0.5, false)).toBeGreaterThan(2.5);
    expect(repairStage(2, 3, 2, false)).toBe(3);
    expect(repairStage(2, 3, -1, false)).toBe(2);
  });

  it("jumps to the new stage at once when motion is reduced", () => {
    expect(repairStage(2, 3, 0, true)).toBe(3);
    expect(repairStage(0, 1, 0.3, true)).toBe(1);
  });
});

describe("first-level hints", () => {
  it("show on the first levels only", () => {
    expect(showHints(1)).toBe(true);
    expect(showHints(HINT_LEVELS)).toBe(true);
    expect(showHints(HINT_LEVELS + 1)).toBe(false);
    expect(showHints(0)).toBe(false);
  });
});
