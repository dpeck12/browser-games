/**
 * Tiny feed-forward neural network inference, in plain TypeScript.
 *
 * Policies are trained offline in Python (see /training) and exported as JSON
 * in the `MlpWeights` format. Inference runs on the player's device: no server,
 * no per-player cost, nothing fetched at runtime. A 2x64 hidden-layer policy is
 * a few thousand weights, well under a millisecond per decision.
 */
export type Activation = "relu" | "tanh" | "sigmoid" | "linear";

export interface LayerWeights {
  /** Row-major [outputs][inputs]. */
  weights: number[][];
  bias: number[];
  activation: Activation;
}

export interface MlpWeights {
  /** Free-form version string so games can check they loaded the expected policy. */
  version: string;
  inputSize: number;
  layers: LayerWeights[];
  /** Optional per-input normalisation applied before the first layer. */
  inputMean?: number[];
  inputStd?: number[];
}

export class Mlp {
  private readonly layers: Array<{ w: Float32Array; b: Float32Array; rows: number; cols: number; act: Activation }>;
  private readonly mean: Float32Array | null;
  private readonly std: Float32Array | null;
  readonly inputSize: number;
  readonly outputSize: number;
  readonly version: string;

  constructor(spec: MlpWeights) {
    this.version = spec.version;
    this.inputSize = spec.inputSize;
    let cols = spec.inputSize;
    this.layers = spec.layers.map((layer, i) => {
      const rows = layer.weights.length;
      if (layer.bias.length !== rows) {
        throw new Error(`Mlp layer ${i}: bias length ${layer.bias.length} != ${rows} rows`);
      }
      const w = new Float32Array(rows * cols);
      layer.weights.forEach((row, r) => {
        if (row.length !== cols) {
          throw new Error(`Mlp layer ${i}: row ${r} has ${row.length} inputs, expected ${cols}`);
        }
        w.set(row, r * cols);
      });
      const out = { w, b: Float32Array.from(layer.bias), rows, cols, act: layer.activation };
      cols = rows;
      return out;
    });
    this.outputSize = cols;
    if (Boolean(spec.inputMean) !== Boolean(spec.inputStd)) {
      throw new Error("Mlp: inputMean and inputStd must be given together");
    }
    for (const [name, v] of [["inputMean", spec.inputMean], ["inputStd", spec.inputStd]] as const) {
      if (v && v.length !== spec.inputSize) throw new Error(`Mlp: ${name} has ${v.length} values, expected ${spec.inputSize}`);
    }
    this.mean = spec.inputMean ? Float32Array.from(spec.inputMean) : null;
    this.std = spec.inputStd ? Float32Array.from(spec.inputStd) : null;
  }

  forward(input: ArrayLike<number>): Float32Array {
    if (input.length !== this.inputSize) {
      throw new Error(`Mlp.forward: got ${input.length} inputs, expected ${this.inputSize}`);
    }
    let x = Float32Array.from(input);
    if (this.mean && this.std) {
      for (let i = 0; i < x.length; i++) {
        x[i] = ((x[i] as number) - (this.mean[i] as number)) / ((this.std[i] as number) || 1);
      }
    }
    for (const layer of this.layers) {
      const y = new Float32Array(layer.rows);
      for (let r = 0; r < layer.rows; r++) {
        let sum = layer.b[r] as number;
        const base = r * layer.cols;
        for (let c = 0; c < layer.cols; c++) {
          sum += (layer.w[base + c] as number) * (x[c] as number);
        }
        y[r] = activate(sum, layer.act);
      }
      x = y;
    }
    return x;
  }
}

function activate(v: number, act: Activation): number {
  switch (act) {
    case "relu":
      return v > 0 ? v : 0;
    case "tanh":
      return Math.tanh(v);
    case "sigmoid":
      return 1 / (1 + Math.exp(-v));
    case "linear":
      return v;
  }
}

/** Index of the largest value. */
export function argmax(values: ArrayLike<number>): number {
  let best = 0;
  for (let i = 1; i < values.length; i++) {
    if ((values[i] as number) > (values[best] as number)) best = i;
  }
  return best;
}

/** Softmax with temperature; higher temperature = more random, "easier" AI. */
export function softmax(values: ArrayLike<number>, temperature = 1): Float32Array {
  const t = Math.max(temperature, 1e-6);
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) max = Math.max(max, values[i] as number);
  const out = new Float32Array(values.length);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    const e = Math.exp(((values[i] as number) - max) / t);
    out[i] = e;
    sum += e;
  }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] as number) / sum;
  return out;
}

/** Sample an index from probabilities using a [0,1) random number. */
export function sampleIndex(probs: ArrayLike<number>, r: number): number {
  let acc = 0;
  for (let i = 0; i < probs.length; i++) {
    acc += probs[i] as number;
    if (r < acc) return i;
  }
  return probs.length - 1;
}
