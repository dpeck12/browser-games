import { generateOrders } from "./sim/dock";
import type { DayConfig, Order } from "./sim/types";

/**
 * Harbour shift (#262): one long run on the same dock. Ships keep calling, each a little bigger and a
 * little more in a hurry than the last, until the dock fills or a ship sails unfilled. It exists so a
 * player who wants to keep going can (Playgama's play-time target is 9:00 and the campaign's days last
 * 30 to 160 s each for a sensible bot, see session-length.test.ts).
 *
 * It reuses the day rules and the order generator: a shift is a `DayConfig` plus a long list of orders
 * where `Order.tide` shortens the wait and the order size grows with the ship number.
 */

/** Orders generated for a shift. Far more than anyone clears, so a shift ends by losing, never by "winning". */
export const SHIFT_SHIPS = 400;
/** Ships until the ramp stops climbing. */
export const SHIFT_RAMP_SHIPS = 80;
/** Coin multiplier. At 3 a shift pays about 235 coins a minute for a sensible bot: the rate of day 1 and under day 10's 302 (economy.test.ts), so it neither out-farms the campaign nor pays nothing. */
export const SHIFT_COIN_MULT = 3;

/** Tide in seconds, order size and highest crate tier for the nth ship (0-based), easing from day 2's feel to day 9's. */
export function shiftShip(n: number): { tide: number; units: [number, number]; maxTier: number } {
  const k = Math.min(1, n / SHIFT_RAMP_SHIPS);
  const lerp = (a: number, b: number) => a + (b - a) * k;
  return {
    tide: Math.round(lerp(30, 20) * 10) / 10,
    units: [Math.round(lerp(3, 10)), Math.round(lerp(5, 15))],
    maxTier: k < 0.25 ? 3 : 4,
  };
}

export function shiftDay(): DayConfig {
  return {
    id: "shift",
    name: "Harbour shift",
    ships: SHIFT_SHIPS,
    maxOrderTier: 4,
    orderUnits: [3, 5],
    maxLines: 2,
    arrivalInterval: 2.0,
    tier2Chance: 0,
    tideSeconds: 30,
    startCrates: [1, 1],
    coinMult: SHIFT_COIN_MULT,
  };
}

/** The shift's orders. `seed` makes a different shift; the same seed gives the same ships. */
export function shiftOrders(seed = 1): Order[] {
  const base = shiftDay();
  const orders: Order[] = [];
  for (let i = 0; i < SHIFT_SHIPS; i++) {
    const ship = shiftShip(i);
    const order = generateOrders({ ...base, id: `shift-${seed}-${i}`, ships: 1, orderUnits: ship.units, maxOrderTier: ship.maxTier })[0]!;
    orders.push({ ...order, tide: ship.tide });
  }
  return orders;
}
