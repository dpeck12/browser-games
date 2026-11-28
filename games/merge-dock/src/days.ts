import type { DayConfig } from "./sim/types";

/**
 * Ten days at two harbours. Fishers' Quay (days 1 to 5) handles fish only; Tea Wharf (days 6 to 10)
 * adds a second cargo line, tea, that only merges and delivers with tea, and fog on days 7, 9 and 10
 * (new crates stay hidden and unusable for a moment). Each day also has Rush numbers: after a day is
 * cleared the player can replay it with a shorter tide and faster crates for double coins.
 * Tuned with the bots in `days.test.ts`: every day must be won by the
 * sensible bot and lost by the careless ones.
 * `coinMult` makes a day pay at least as many coins per minute as the one before (day 1 was the best farm, see
 * docs/design-docs/merge-dock.md 6.4); `economy.test.ts` checks it. Print the table with
 * `DAY_REPORT=1 npx vitest run games/merge-dock/src/days.test.ts`.
 */
export const DAYS: DayConfig[] = [
  {
    id: "d01", rush: { tide: 0.55, interval: 0.45 },
    name: "First light",
    ships: 6,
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
  { id: "d02", coinMult: 1.1, rush: { tide: 0.55, interval: 0.45 }, name: "Calm water", ships: 8, maxOrderTier: 3, orderUnits: [3, 5], maxLines: 2, arrivalInterval: 2.2, tier2Chance: 0.05, tideSeconds: 30, startCrates: [1, 1, 1] },
  { id: "d03", coinMult: 1.45, rush: { tide: 0.55, interval: 0.45 }, name: "Gull hour", ships: 8, maxOrderTier: 3, orderUnits: [4, 7], maxLines: 2, arrivalInterval: 2.1, tier2Chance: 0.1, tideSeconds: 32, startCrates: [1, 1, 2] },
  { id: "d04", coinMult: 1.25, rush: { tide: 0.56, interval: 0.46 }, name: "Busy quay", ships: 6, maxOrderTier: 3, orderUnits: [5, 8], maxLines: 2, arrivalInterval: 2.0, tier2Chance: 0.1, tideSeconds: 32, startCrates: [1, 1, 2] },
  { id: "d05", coinMult: 1.55, rush: { tide: 0.6, interval: 0.5 }, name: "Cold store", ships: 6, maxOrderTier: 4, orderUnits: [6, 10], maxLines: 2, arrivalInterval: 1.95, tier2Chance: 0.15, tideSeconds: 34, startCrates: [1, 2, 2] },
  { id: "d06", coinMult: 3.3, rush: { tide: 0.62, interval: 0.52 }, name: "Spring tide", harbour: 1, second: { chance: 0.25, maxOrderTier: 2 }, ships: 7, maxOrderTier: 4, orderUnits: [7, 11], maxLines: 3, arrivalInterval: 1.9, tier2Chance: 0.15, tideSeconds: 34, startCrates: [1, 2, 2] },
  { id: "d07", coinMult: 2.2, rush: { tide: 0.64, interval: 0.54 }, name: "Fog bank", harbour: 1, fog: 2, second: { chance: 0.25, maxOrderTier: 2 }, ships: 7, maxOrderTier: 4, orderUnits: [8, 12], maxLines: 3, arrivalInterval: 1.85, tier2Chance: 0.2, tideSeconds: 34, startCrates: [1, 1, 2, 2] },
  { id: "d08", coinMult: 2.65, rush: { tide: 0.64, interval: 0.54 }, name: "Market day", harbour: 1, second: { chance: 0.3, maxOrderTier: 3 }, ships: 7, maxOrderTier: 4, orderUnits: [9, 13], maxLines: 3, arrivalInterval: 1.8, tier2Chance: 0.2, tideSeconds: 38, startCrates: [1, 1, 2, 2] },
  { id: "d09", coinMult: 2.45, rush: { tide: 0.66, interval: 0.56 }, name: "Big haul", harbour: 1, fog: 2, second: { chance: 0.3, maxOrderTier: 3 }, ships: 7, maxOrderTier: 5, orderUnits: [10, 15], maxLines: 3, arrivalInterval: 1.75, tier2Chance: 0.25, tideSeconds: 36, startCrates: [1, 2, 2, 3] },
  { id: "d10", coinMult: 3.25, rush: { tide: 0.72, interval: 0.62 }, name: "Storm warning", harbour: 1, fog: 2.5, second: { chance: 0.35, maxOrderTier: 3 }, ships: 8, maxOrderTier: 5, orderUnits: [11, 16], maxLines: 3, arrivalInterval: 1.7, tier2Chance: 0.25, tideSeconds: 36, startCrates: [1, 2, 2, 3] },
];