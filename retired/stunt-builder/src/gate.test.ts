import { describe, expect, it } from "vitest";
import { InputGate } from "./gate";

const HELD = { gas: true, brake: false };
const BRAKE = { gas: false, brake: true };
const NONE = { gas: false, brake: false };

describe("InputGate (#169)", () => {
  it("passes input through until locked", () => {
    expect(new InputGate().filter(HELD)).toEqual(HELD);
  });

  it("a finger still held after Retry gives no gas until it is lifted and pressed again", () => {
    const gate = new InputGate();
    gate.lock(); // new run begins while the Retry finger is down
    expect(gate.filter(HELD)).toEqual(NONE);
    expect(gate.filter(HELD)).toEqual(NONE);
    expect(gate.filter(NONE)).toEqual(NONE); // lifted
    expect(gate.isLocked).toBe(false);
    expect(gate.filter(HELD)).toEqual(HELD); // fresh press
  });

  it("a held brake also stays blocked, and lock can be applied again (resume)", () => {
    const gate = new InputGate();
    gate.lock();
    expect(gate.filter(BRAKE)).toEqual(NONE);
    gate.filter(NONE);
    gate.lock();
    expect(gate.filter(HELD)).toEqual(NONE);
  });
});
