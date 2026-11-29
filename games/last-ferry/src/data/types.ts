/**
 * The shape of the story data. Scenes, endings and notes are plain data; `src/sim/story.ts` is the only code that
 * reads them to decide what happens, and it has no DOM, Pixi or clock.
 */
export const PASSENGERS = ["maren", "teodor", "ilse", "obadiah", "vesper"] as const;
export type PassengerId = (typeof PASSENGERS)[number];

export const PASSENGER_INFO: Record<PassengerId, { name: string; role: string }> = {
  maren: { name: "Maren", role: "a nurse with a locked case" },
  teodor: { name: "Teodor", role: "a bailiff with a list" },
  ilse: { name: "Ilse", role: "a child travelling alone" },
  obadiah: { name: "Obadiah", role: "an old smuggler" },
  vesper: { name: "Vesper", role: "a stranger who knows your name" },
};

/** Trust runs from 0 to 5 and starts at 2. Conditions only ever test the thresholds in TRUST_THRESHOLDS. */
export const TRUST_MIN = 0;
export const TRUST_MAX = 5;
export const TRUST_START = 2;
export const TRUST_THRESHOLDS = [3, 4] as const;
export const OIL_START = 4;

/** A condition on the crossing state. Pure data, so the walker and the content lint can read it. */
export type Cond =
  | { t: "flag"; id: string }
  | { t: "not"; c: Cond }
  | { t: "and"; cs: Cond[] }
  | { t: "or"; cs: Cond[] }
  /** Trust of one passenger is at least `min` (3 or 4 only). */
  | { t: "trust"; who: PassengerId; min: 3 | 4 }
  /** At least `n` of the passengers aboard have trust of 3 or more. */
  | { t: "trusted"; n: number }
  /** The ferry has drifted at least `min` times. */
  | { t: "drifts"; min: number }
  | { t: "oil"; min: number }
  /** The passenger is aboard (always true in a normal crossing). */
  | { t: "aboard"; who: PassengerId };

export interface Effects {
  trust?: Partial<Record<PassengerId, number>>;
  /** Flags to set (stable ids, lower case). A flag that starts with `note-` is a collected note. */
  flags?: string[];
  drift?: boolean;
  /** Lamp oil gained (a crate opened). */
  oil?: number;
}

export type Next = string | { if?: Cond; to: string }[];

export interface Choice {
  id: string;
  /** Seven words or fewer. */
  label: string;
  /** One line of consequence shown after the choice. */
  reaction: string;
  to: Next;
  effects?: Effects;
  /** Only offered when this holds (for example an option found by looking closer). */
  show?: Cond;
  /** Offered but greyed out unless this holds. */
  needs?: Cond;
  /** Lamp oil this choice burns. The choice is greyed out when there is not enough oil. */
  oil?: number;
  /** Needs a second tap (hand over the list, throw the cargo). */
  destructive?: boolean;
  /** True for the one choice per scene that costs nothing and needs nothing: the soft-lock guard. */
  free?: boolean;
}

export interface Look {
  text: string;
  flags?: string[];
}

export interface Scene {
  id: string;
  act: 1 | 2 | 3;
  speaker?: PassengerId | "narrator";
  text: string;
  choices: Choice[];
  look?: Look;
  /** An optional 8 second timer; at 0 the choice named by `defaultChoice` is taken. */
  rush?: boolean;
  defaultChoice?: string;
  /** A scene the ferry only crosses with this lamp: choices burn oil. */
  fog?: boolean;
  /** Skip this scene when the passenger is not aboard (the daily crossing), going to `skipTo` instead. */
  requires?: PassengerId;
  skipTo?: Next;
  /** Short backdrop key for the stage art. */
  backdrop: "dock" | "deck" | "fog" | "cabin" | "wheel" | "bank" | "water";
}

export interface Ending {
  id: string;
  title: string;
  /** 1 (poor) to 5 (the best), used in the daily score. */
  value: 1 | 2 | 3 | 4 | 5;
  text: string;
  /** The ferry's lamp colour on the ending screen. */
  tint: "gold" | "red" | "teal" | "grey" | "white";
}

export interface Note {
  id: string;
  title: string;
  text: string;
}

export interface Story {
  start: string;
  scenes: Record<string, Scene>;
  endings: Record<string, Ending>;
  notes: Record<string, Note>;
}
