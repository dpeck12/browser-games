import { canDeliver, type DayState } from "./sim/dock";

/** The delivery lesson (Playgama 3.1.3) runs on day 1 only, for a player who has not cleared a day and not yet delivered. */
export function shouldTeachDelivery(dayIndex: number, unlocked: number, taught: boolean): boolean {
  return dayIndex === 0 && unlocked === 0 && !taught;
}

/** First visible crate the ship wants, for the ghost hand to drag onto the ship; -1 when there is none yet. */
export function deliverableSlot(s: DayState): number {
  for (let i = 0; i < s.slots.length; i++) {
    if (s.slots[i] && !(s.fog[i]! > 0) && canDeliver(s, i)) return i;
  }
  return -1;
}
