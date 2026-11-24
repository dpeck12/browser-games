import { DIFFICULTY_PRESETS, Opponent, type Difficulty, type Policy } from "@bg/ai";
import type { Rng } from "@bg/core";
import type { Phase } from "./fighter";
import type { Action, Match } from "./match";

/** Index order matches the Opponent's action indices. */
export const ACTIONS: readonly Action[] = ["idle", "swing", "brace"];

/** Torso gap at which a swing can land, and where an incoming swing becomes a threat. */
export const SWING_RANGE = 1.75;
export const THREAT_RANGE = 1.95;

const PHASE_CODE: Record<Phase, number> = { none: 0, windup: 1, strike: 2, recover: 3 };

/**
 * What an AI knight sees, as a fixed-length vector (also the input format for
 * a trained policy later):
 *  0 gap between torsos (m)
 *  1 own balance (0..1)
 *  2 opponent swing phase (0 none, 1 windup, 2 strike, 3 recover)
 *  3 opponent bracing (0/1)
 *  4 own swing ready (0/1)
 *  5 opponent balance (0..1)
 */
export function observe(m: Match, me: 0 | 1): Float32Array {
  const self = m.fighters[me];
  const opp = m.fighters[me === 0 ? 1 : 0];
  return Float32Array.from([
    Math.abs(self.position.x - opp.position.x),
    self.balance,
    PHASE_CODE[opp.phase],
    opp.bracing ? 1 : 0,
    self.canSwing ? 1 : 0,
    opp.balance,
  ]);
}

export interface Style {
  /** Chance of swinging when a swing is available and in range. */
  aggression: number;
  /** Chance of bracing against an incoming swing or when wobbly. */
  caution: number;
}

/**
 * Hand-written rival behaviour, used until (and unless) a trained policy
 * replaces it. `caution` buys smarter timing, not just more blocking:
 * cautious rivals block incoming swings they can't beat and punish the
 * opening after an opponent's swing.
 */
export function ruleBasedPolicy(style: Style, random: () => number): Policy {
  return (o) => {
    const [gap = 0, balance = 1, oppPhase = 0, oppBracing = 0, ready = 0, oppBalance = 1] = o;
    const inRange = gap < SWING_RANGE;
    const threatened = (oppPhase === 1 || oppPhase === 2) && gap < THREAT_RANGE;

    // Opponent just swung and is recovering: the best moment to hit back.
    if (ready && inRange && oppPhase === 3 && random() < Math.min(1, style.aggression + style.caution * 0.5)) return 1;

    if (threatened) {
      // Trade blows sometimes; otherwise block if careful enough.
      if (ready && inRange && oppPhase === 1 && random() < style.aggression * (1 - style.caution) * 0.6) return 1;
      if (random() < style.caution) return 2;
      return 0;
    }

    if (ready && inRange) {
      // Careful rivals don't waste swings on a bracing opponent; everyone presses a wobbling one.
      if (oppBracing && random() < style.caution * 0.7) return 0;
      const eager = style.aggression + (oppBalance < 0.4 ? 0.25 : 0) - (balance < 0.3 ? style.caution * 0.3 : 0);
      if (random() < eager) return 1;
    }
    return 0;
  };
}

export interface Rival {
  name: string;
  /** One-line personality shown before the fight. */
  motto: string;
  color: string;
  difficulty: Difficulty;
  style: Style;
}

export const RIVALS: Rival[] = [
  {
    name: "Sir Wobble",
    motto: "Swings first, thinks never.",
    color: "#7bc96f",
    difficulty: DIFFICULTY_PRESETS.easy,
    style: { aggression: 0.55, caution: 0.15 },
  },
  {
    name: "Lady Flop",
    motto: "Patient. Annoyingly patient.",
    color: "#c58cf0",
    difficulty: DIFFICULTY_PRESETS.medium,
    style: { aggression: 0.7, caution: 0.55 },
  },
  {
    name: "Baron Noodle",
    motto: "Undefeated in the pillow arts.",
    color: "#f0b35a",
    difficulty: DIFFICULTY_PRESETS.hard,
    style: { aggression: 0.9, caution: 0.75 },
  },
];

export function createRivalAI(rival: Rival, rng: Rng): Opponent {
  const random = () => rng.next();
  return new Opponent(ACTIONS.length, rival.difficulty, random, ruleBasedPolicy(rival.style, random));
}
