/**
 * Ad decisions for the day-end flow, kept pure so they can be tested.
 *
 * CrazyGames rules (docs/crazygames-checklist.md):
 *  - rewarded ads are optional and stay at once per session;
 *  - midgame ads only at natural breaks, never after a loss, never chained to a rewarded ad.
 */

export interface RewardOfferInput {
  /** Coins earned on the day just won. */
  coins: number;
  /** True once the offer has been shown in this session (used or skipped). */
  offeredThisSession: boolean;
  /**
   * This win is the player's very first cleared day. The offer waits until a later win, so a new player goes
   * straight into day 2 instead of meeting an ad offer first (#261). Defaults to false.
   */
  firstClear?: boolean;
}

/**
 * Offer 'Double today's coins' at most once per session, only when there is something to double, and not on a
 * player's first-ever cleared day. A skipped first clear does not use up the session's offer.
 */
export function shouldOfferReward(i: RewardOfferInput): boolean {
  return i.coins > 0 && !i.offeredThisSession && !i.firstClear;
}

export interface MidgameInput {
  won: boolean;
  /** The player tapped the rewarded button at this day end (watched, failed or cancelled). */
  rewardedAttemptedThisBreak: boolean;
}

/** Midgame ad: only after a win, and never in the same break as a rewarded ad. */
export function shouldShowMidgame(i: MidgameInput): boolean {
  return i.won && !i.rewardedAttemptedThisBreak;
}
