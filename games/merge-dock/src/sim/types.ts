/**
 * Dock upgrades bought with coins, as levels. All zero is the base dock, which every day is tuned for.
 *   slots  unlocks the two corner slots that are blocked at the start (0 to 2)
 *   tide   each level gives every ship 10% more tide (0 to 3)
 *   crane  merges one spare pair on its own every so often (0 to 3)
 *   lucky  each level makes 5% more arriving crates tier 2 (0 to 3)
 */
export interface Upgrades {
  slots: number;
  tide: number;
  crane: number;
  lucky: number;
}

export const NO_UPGRADES: Upgrades = { slots: 0, tide: 0, crane: 0, lucky: 0 };

/** One line on a ship's order sign: `count` crates of `tier`. */
export interface OrderLine {
  tier: number;
  count: number;
  /** Cargo line: 0 = fish (default), 1 = tea. Crates only merge and deliver within their own line. */
  line?: number;
}

/** What one ship wants before the tide takes it out. */
export interface Order {
  lines: OrderLine[];
  /** Seconds this ship waits, instead of the day's `tideSeconds` (a harbour shift shortens it as the shift goes on). */
  tide?: number;
}

/**
 * One harbour day. Everything that makes a day easier or harder lives here,
 * so the bot simulation in `days.test.ts` can tune it.
 */
export interface DayConfig {
  id: string;
  name: string;
  /** Ships that call in this day, one at a time. */
  ships: number;
  /** Highest crate tier any order asks for. */
  maxOrderTier: number;
  /** Size of each order in tier-1 crate units (tier t = 2^(t-1) units), min and max. */
  orderUnits: [number, number];
  /** Most lines on one order sign. */
  maxLines: number;
  /** Seconds between crate arrivals. */
  arrivalInterval: number;
  /** Chance an arriving crate is already tier 2. */
  tier2Chance: number;
  /** Seconds each ship waits for its order before the tide takes it. */
  tideSeconds: number;
  /** Crates on the dock at the start of the day. */
  startCrates: number[];
  /** Coin multiplier for everything delivered this day (Rush and the daily harbour pay more). Default 1. */
  coinMult?: number;
  /**
   * Rush mode for this day: how much shorter the tide and the gap between crates get when the
   * player picks Rush after clearing the day. Tuned with the fast bot in `modes.test.ts`.
   */
  rush?: { tide: number; interval: number };
  /** Harbour (0 = Fishers' Quay, 1 = Tea Wharf): sets the look, and the cargo lines it handles. */
  harbour?: number;
  /** Fog: seconds a newly arrived crate stays hidden and unusable. */
  fog?: number;
  /**
   * Second cargo line (tea): `chance` is both the share of arriving crates that are tea and the share
   * of order lines that ask for tea; tea orders go up to `maxOrderTier`.
   */
  second?: { chance: number; maxOrderTier: number };
  /** Orders that replace the generated ones at the start of the day (tutorial ships). */
  fixedOrders?: Order[];
}
