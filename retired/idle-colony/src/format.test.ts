import { describe, expect, it } from "vitest";
import { formatDuration, formatNumber } from "./format";

describe("formatNumber", () => {
  it("keeps small numbers whole", () => {
    expect(formatNumber(0)).toBe("0");
    expect(formatNumber(7)).toBe("7");
    expect(formatNumber(2.5)).toBe("2.5");
    expect(formatNumber(999)).toBe("999");
    expect(formatNumber(999.9)).toBe("999");
  });

  it("shortens with suffixes", () => {
    expect(formatNumber(1000)).toBe("1k");
    expect(formatNumber(12_400)).toBe("12.4k");
    expect(formatNumber(3_100_000)).toBe("3.1M");
    expect(formatNumber(250_000_000)).toBe("250M");
    expect(formatNumber(7e9)).toBe("7B");
    expect(formatNumber(1.25e12)).toBe("1.2T");
  });

  it("rounds down, never up", () => {
    expect(formatNumber(12_499)).toBe("12.4k");
    expect(formatNumber(999_999)).toBe("999k");
  });

  it("handles odd input", () => {
    expect(formatNumber(-1500)).toBe("-1.5k");
    expect(formatNumber(Infinity)).toBe("∞");
    expect(formatNumber(NaN)).toBe("0");
    expect(formatNumber(1e40)).toBe("1.00e40");
  });
});

describe("formatDuration", () => {
  it("formats seconds, minutes and hours", () => {
    expect(formatDuration(12)).toBe("12s");
    expect(formatDuration(270)).toBe("4m 30s");
    expect(formatDuration(2 * 3600 + 5 * 60)).toBe("2h 05m");
  });
});
