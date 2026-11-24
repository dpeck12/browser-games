import type { DayConfig } from "./sim/types";

/**
 * The prototype's ten days at one harbour, one cargo line (fish, 5 tiers).
 * Tuned with the bots in `days.test.ts`: every day must be won by the
 * sensible bot and lost by the careless ones. Print the table with
 * `DAY_REPORT=1 npx vitest run games/merge-dock/src/days.test.ts`.
 */
export const DAYS: DayConfig[] = [
  {
    id: "d01",
    name: "First light",
    ships: 5,
    maxOrderTier: 2,
    orderUnits: [2, 4],
    maxLines: 2,
    arrivalInterval: 2.1,
    tier2Chance: 0,
    tideSeconds: 22,
    startCrates: [1, 1],
    // The first ship wants exactly what the two starting crates make.
    fixedOrders: [{ lines: [{ tier: 2, count: 1 }] }],
  },
  { id: "d02", name: "Calm water", ships: 6, maxOrderTier: 3, orderUnits: [3, 5], maxLines: 2, arrivalInterval: 2.2, tier2Chance: 0.05, tideSeconds: 30, startCrates: [1, 1, 1] },
  { id: "d03", name: "Gull hour", ships: 6, maxOrderTier: 3, orderUnits: [4, 7], maxLines: 2, arrivalInterval: 2.1, tier2Chance: 0.1, tideSeconds: 32, startCrates: [1, 1, 2] },
  { id: "d04", name: "Busy quay", ships: 6, maxOrderTier: 3, orderUnits: [5, 8], maxLines: 2, arrivalInterval: 2.0, tier2Chance: 0.1, tideSeconds: 32, startCrates: [1, 1, 2] },
  { id: "d05", name: "Cold store", ships: 6, maxOrderTier: 4, orderUnits: [6, 10], maxLines: 2, arrivalInterval: 1.95, tier2Chance: 0.15, tideSeconds: 34, startCrates: [1, 2, 2] },
  { id: "d06", name: "Spring tide", ships: 7, maxOrderTier: 4, orderUnits: [7, 11], maxLines: 3, arrivalInterval: 1.9, tier2Chance: 0.15, tideSeconds: 34, startCrates: [1, 2, 2] },
  { id: "d07", name: "Fog bank", ships: 7, maxOrderTier: 4, orderUnits: [8, 12], maxLines: 3, arrivalInterval: 1.85, tier2Chance: 0.2, tideSeconds: 34, startCrates: [1, 1, 2, 2] },
  { id: "d08", name: "Market day", ships: 7, maxOrderTier: 4, orderUnits: [9, 13], maxLines: 3, arrivalInterval: 1.8, tier2Chance: 0.2, tideSeconds: 33, startCrates: [1, 1, 2, 2] },
  { id: "d09", name: "Big haul", ships: 7, maxOrderTier: 5, orderUnits: [10, 15], maxLines: 3, arrivalInterval: 1.75, tier2Chance: 0.25, tideSeconds: 36, startCrates: [1, 2, 2, 3] },
  { id: "d10", name: "Storm warning", ships: 8, maxOrderTier: 5, orderUnits: [11, 16], maxLines: 3, arrivalInterval: 1.7, tier2Chance: 0.25, tideSeconds: 36, startCrates: [1, 2, 2, 3] },
];