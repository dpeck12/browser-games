const SUFFIXES = ["", "k", "M", "B", "T", "Qa", "Qi", "Sx", "Sp", "Oc", "No", "Dc"];

/**
 * Short numbers for the HUD: 950, 12.4k, 3.1M, 7B. Three significant digits
 * at most so buttons never overflow. Scientific notation past the last suffix.
 */
export function formatNumber(n: number): string {
  if (!Number.isFinite(n)) return n > 0 ? "∞" : "0";
  if (n < 0) return "-" + formatNumber(-n);
  if (n < 1000) return n < 10 && n % 1 !== 0 ? trim(n.toFixed(1)) : String(Math.floor(n));
  const tier = Math.floor(Math.log10(n) / 3);
  const scaled = n / 1000 ** tier;
  if (tier >= SUFFIXES.length) return n.toExponential(2).replace("+", "");
  const digits = scaled >= 100 ? 0 : 1;
  return trim(floorTo(scaled, digits)) + SUFFIXES[tier];
}

/** Rounds down so the HUD never shows more ore than the player has. */
function floorTo(x: number, digits: number): string {
  const f = 10 ** digits;
  return (Math.floor(x * f + 1e-9) / f).toFixed(digits);
}

function trim(s: string): string {
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** "2h 05m", "4m 30s", "12s". */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${s}s`;
}
