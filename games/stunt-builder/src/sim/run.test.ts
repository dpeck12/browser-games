import { describe, expect, it } from "vitest";
import { STOCK, type Loadout } from "./car";
import { Run, normalizeAngle, scrapFor } from "./run";
import { COURSES, terrainPoints } from "./terrain";

const DT = 1 / 60;
const FULL: Loadout = { wheels: "big", chassis: "long", extra: "booster" };

/** Simple driver: gas, easing off when the nose is too high; levels out in the air. */
function bot(run: Run) {
  const tilt = normalizeAngle(run.car.chassis.getAngle());
  if (!run.grounded) return { gas: tilt > 0.25, brake: tilt < -0.35 };
  return { gas: tilt > -0.75, brake: false };
}

function drive(courseIndex: number, loadout: Loadout, seconds = 90): Run {
  const run = new Run(COURSES[courseIndex]!, loadout);
  for (let i = 0; i < seconds * 60 && run.status === "driving"; i++) run.step(DT, bot(run));
  return run;
}

describe("car", () => {
  it("holding gas on the flat start drives forward without flipping", () => {
    const run = new Run(COURSES[0]!, STOCK);
    for (let i = 0; i < 180; i++) run.step(DT, { gas: true, brake: false });
    expect(run.status).toBe("driving");
    expect(run.car.speed).toBeGreaterThan(4);
  });

  it("just holding gas gets well into the first course (what new players do)", () => {
    const run = new Run(COURSES[0]!, STOCK);
    for (let i = 0; i < 60 * 60 && run.status === "driving"; i++) run.step(DT, { gas: true, brake: false });
    expect(run.best).toBeGreaterThan(100);
  });

  it("is deterministic", () => {
    const a = drive(1, STOCK, 10);
    const b = drive(1, STOCK, 10);
    expect([a.car.position.x, a.car.position.y]).toEqual([b.car.position.x, b.car.position.y]);
  });
});

describe("courses", () => {
  it("are reproducible from their seed", () => {
    expect(terrainPoints(COURSES[2]!)).toEqual(terrainPoints(COURSES[2]!));
  });

  it.each([0, 1, 2])("course %i can be finished with a fully upgraded car", (i) => {
    expect(drive(i, FULL).status).toBe("finished");
  });

  it("the first two courses can be finished with the stock car", () => {
    expect(drive(0, STOCK).status).toBe("finished");
    expect(drive(1, STOCK).status).toBe("finished");
  });

  it("pays more scrap for finishing than for crashing early", () => {
    const done = drive(0, STOCK);
    const crashed = new Run(COURSES[0]!, STOCK);
    expect(scrapFor(done, 0)).toBeGreaterThan(scrapFor(crashed, 0));
  });
});
