import { describe, expect, it } from "vitest";
import { Mlp, argmax, sampleIndex, softmax, type MlpWeights } from "./mlp";
import { Opponent } from "./opponent";

const identity2: MlpWeights = {
  version: "test",
  inputSize: 2,
  layers: [
    { weights: [[1, 0], [0, 1]], bias: [0, 0], activation: "linear" },
  ],
};

describe("Mlp", () => {
  it("computes a known forward pass", () => {
    const net = new Mlp({
      version: "t",
      inputSize: 2,
      layers: [
        { weights: [[1, -1], [2, 0]], bias: [0, -1], activation: "relu" },
        { weights: [[1, 1]], bias: [0.5], activation: "linear" },
      ],
    });
    // hidden = relu([3-1, 6-1]) = [2, 5]; out = 2 + 5 + 0.5
    expect(net.forward([3, 1])[0]).toBeCloseTo(7.5);
  });

  it("applies input normalisation", () => {
    const net = new Mlp({ ...identity2, inputMean: [10, 0], inputStd: [2, 1] });
    expect(Array.from(net.forward([14, 3]))).toEqual([2, 3]);
  });

  it("rejects mismatched shapes", () => {
    expect(
      () =>
        new Mlp({
          version: "bad",
          inputSize: 3,
          layers: [{ weights: [[1, 2]], bias: [0], activation: "linear" }],
        }),
    ).toThrow(/expected 3/);
    expect(() => new Mlp(identity2).forward([1])).toThrow(/expected 2/);
  });
});

describe("helpers", () => {
  it("argmax picks the largest", () => {
    expect(argmax([0.1, 0.7, 0.2])).toBe(1);
  });

  it("softmax sums to 1 and sharpens with low temperature", () => {
    const warm = softmax([1, 2, 3], 1);
    const cold = softmax([1, 2, 3], 0.1);
    expect(warm.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
    expect(cold[2]).toBeGreaterThan(warm[2] as number);
  });

  it("sampleIndex respects cumulative probability", () => {
    expect(sampleIndex([0.2, 0.3, 0.5], 0.1)).toBe(0);
    expect(sampleIndex([0.2, 0.3, 0.5], 0.4)).toBe(1);
    expect(sampleIndex([0.2, 0.3, 0.5], 0.99)).toBe(2);
  });
});

describe("Opponent", () => {
  it("uses the fallback policy when no model is supplied", () => {
    const opp = new Opponent(3, { temperature: 0, reactionSteps: 0, mistakeRate: 0 }, () => 0.5, () => 2);
    expect(opp.usesTrainedModel).toBe(false);
    expect(opp.act(new Float32Array(2))).toBe(2);
  });

  it("holds its action between decisions", () => {
    let calls = 0;
    const opp = new Opponent(
      2,
      { temperature: 0, reactionSteps: 3, mistakeRate: 0 },
      () => 0.5,
      () => {
        calls++;
        return 1;
      },
    );
    for (let i = 0; i < 8; i++) opp.act(new Float32Array(1));
    // decides on steps 0 and 4 only
    expect(calls).toBe(2);
  });

  it("picks the model's best action at zero temperature", () => {
    const opp = new Opponent(
      2,
      { temperature: 0, reactionSteps: 0, mistakeRate: 0 },
      () => 0.5,
      () => 0,
      identity2,
    );
    expect(opp.act(Float32Array.from([0.1, 0.9]))).toBe(1);
  });

  it("rejects a model with the wrong number of actions", () => {
    expect(() => new Opponent(3, { temperature: 0, reactionSteps: 0, mistakeRate: 0 }, Math.random, () => 0, identity2)).toThrow(
      /expected 3/,
    );
  });
});

describe("Mlp input normalisation checks", () => {
  it("rejects a mean without a std", () => {
    expect(() => new Mlp({ ...identity2, inputMean: [0, 0] })).toThrow(/together/);
  });
  it("rejects normalisation arrays of the wrong length", () => {
    expect(() => new Mlp({ ...identity2, inputMean: [0], inputStd: [1] })).toThrow(/expected 2/);
  });
});
