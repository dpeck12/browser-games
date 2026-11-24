/** One line on a ship's order sign: `count` crates of `tier`. */
export interface OrderLine {
  tier: number;
  count: number;
}

/** What one ship wants before the tide takes it out. */
export interface Order {
  lines: OrderLine[];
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
  /** Orders that replace the generated ones at the start of the day (tutorial ships). */
  fixedOrders?: Order[];
}
