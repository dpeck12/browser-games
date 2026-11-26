/**
 * Difficulty-curve checks shared by every game's tests (quality framework line 7: a ramp, not a wall).
 *
 * A game feeds in one number per step of its progression (par per level, enemy HP per wave, seconds a
 * bot survives per ramp stage, ...). `rampReport` smooths it into windows and reports the two ways a
 * curve goes wrong: a step that is too big (a wall) and a step that goes backwards (a dip that makes
 * a later level easier than an earlier one by more than the tolerance).
 */
export interface RampOptions {
  /** Steps per window. The window's median is the curve's value there. Default 5. */
  window?: number;
  /** Largest allowed ratio between neighbouring window medians, measured on (value + 1). Default 1.6. */
  maxRatio?: number;
  /** How far a window median may fall below the previous one, as a fraction of it. Default 0 (never). */
  dipTolerance?: number;
}

export interface RampReport {
  medians: number[];
  /** Largest ratio between neighbouring medians (on value + 1). */
  worstRatio: number;
  /** Index of the window where that ratio happens (the step into it). */
  worstAt: number;
  /** Window indices that fall below the one before. */
  dips: number[];
  ok: boolean;
}

export function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function rampReport(series: readonly number[], o: RampOptions = {}): RampReport {
  const window = o.window ?? 5;
  const maxRatio = o.maxRatio ?? 1.6;
  const dipTolerance = o.dipTolerance ?? 0;
  const medians: number[] = [];
  for (let i = 0; i < series.length; i += window) medians.push(median(series.slice(i, i + window)));
  let worstRatio = 1;
  let worstAt = 0;
  const dips: number[] = [];
  for (let i = 1; i < medians.length; i++) {
    const prev = medians[i - 1]!;
    const cur = medians[i]!;
    const ratio = (cur + 1) / (prev + 1);
    if (ratio > worstRatio) {
      worstRatio = ratio;
      worstAt = i;
    }
    if (cur < prev * (1 - dipTolerance)) dips.push(i);
  }
  return { medians, worstRatio, worstAt, dips, ok: worstRatio <= maxRatio && dips.length === 0 };
}

/** One readable line for a test failure message or a docs table. */
export function describeRamp(r: RampReport): string {
  return `medians ${r.medians.map((m) => +m.toFixed(2)).join(" > ")}; biggest step x${r.worstRatio.toFixed(2)} into window ${r.worstAt + 1}${r.dips.length ? `; dips at window ${r.dips.map((d) => d + 1).join(", ")}` : ""}`;
}
