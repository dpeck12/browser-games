/** Local calendar date as YYYY-MM-DD. Games use it as the key for daily content and streaks. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Whole calendar days since 1970-01-01 for a YYYY-MM-DD key (a clock change cannot skip or repeat a day). */
export function dayNumber(key: string): number {
  const [y, m, d] = key.split("-").map(Number) as [number, number, number];
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}
