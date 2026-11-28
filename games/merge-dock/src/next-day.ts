import { DAYS } from "./days";
import type { DayConfig } from "./sim/types";

/** What is new on `day` compared with the day before it, as a short phrase, or "" when nothing is. */
export function whatIsNew(day: DayConfig, before: DayConfig | undefined): string {
  if (day.harbour === 1 && before?.harbour !== 1) return "tea cargo";
  if (day.fog && !before?.fog) return "fog";
  if (before && day.maxOrderTier > before.maxOrderTier) return "bigger orders";
  if (before && day.ships > before.ships) return "more ships";
  return "";
}

/**
 * The line on the win screen that leads into the next day: where the player is in the campaign and what is
 * new, so stopping feels like leaving something unfinished (#258). "" after the last day.
 */
export function nextDayLine(dayIndex: number, days: readonly DayConfig[] = DAYS): string {
  const next = days[dayIndex + 1];
  if (!next) return "";
  const fresh = whatIsNew(next, days[dayIndex]);
  return `Next: day ${dayIndex + 2} of ${days.length}, ${next.name}${fresh ? ` (new: ${fresh})` : ""}`;
}
