/**
 * What the game keeps between visits besides the shared meta (`meta.ts`): choices ever made (for "Roads not
 * taken"), oil banked from the daily reward, hints already shown, and the player's settings. Plain data with a
 * `sanitise` step, so a corrupt or newer save falls back to fresh and never reaches the game as the wrong shape.
 * The crossing in progress is stored separately (`crossing`, see `loadCrossing`), validated by the story engine.
 */
import type { SafeStorage } from "@bg/core/storage";
import type { Story } from "./data/types";
import { restoreCrossing, type CrossingState } from "./sim/story";

export const PROGRESS_VERSION = 1;
export const MAX_BANKED_OIL = 2;
export const TEXT_SCALES = [1, 1.25, 1.5] as const;

export interface Settings {
  textScale: (typeof TEXT_SCALES)[number];
  /** Timed choices on. Default on. */
  timed: boolean;
  /** Show scene text at once instead of typing it in. */
  instantText: boolean;
  /** No cross-fades or fog drift. Default: follows the system setting, read once in `main.ts`. */
  reduceMotion: boolean;
}

export interface Progress {
  v: typeof PROGRESS_VERSION;
  /** "sceneId:choiceId" for every choice ever made, across crossings. */
  seen: string[];
  /** Extra lamp oil for the next crossing, from the daily reward. At most MAX_BANKED_OIL. */
  oilBanked: number;
  /** Hints already shown. */
  hints: string[];
  settings: Settings;
}

export const defaultSettings = (reduceMotion = false): Settings => ({ textScale: 1, timed: true, instantText: false, reduceMotion });

export function freshProgress(reduceMotion = false): Progress {
  return { v: PROGRESS_VERSION, seen: [], oilBanked: 0, hints: [], settings: defaultSettings(reduceMotion) };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const strings = (v: unknown, max = 200): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, max) : []);

export function sanitiseProgress(raw: unknown, reduceMotion = false): Progress {
  const out = freshProgress(reduceMotion);
  if (!isRecord(raw) || raw.v !== PROGRESS_VERSION) return out;
  out.seen = [...new Set(strings(raw.seen))];
  const banked = raw.oilBanked;
  out.oilBanked = typeof banked === "number" && Number.isFinite(banked) ? Math.min(MAX_BANKED_OIL, Math.max(0, Math.floor(banked))) : 0;
  out.hints = [...new Set(strings(raw.hints, 20))];
  if (isRecord(raw.settings)) {
    const s = raw.settings;
    const scale = TEXT_SCALES.find((x) => x === s.textScale);
    if (scale) out.settings.textScale = scale;
    if (typeof s.timed === "boolean") out.settings.timed = s.timed;
    if (typeof s.instantText === "boolean") out.settings.instantText = s.instantText;
    if (typeof s.reduceMotion === "boolean") out.settings.reduceMotion = s.reduceMotion;
  }
  return out;
}

/** Every "scene:choice" the story has: the total behind "Roads not taken". */
export function allChoiceIds(story: Story): string[] {
  return Object.values(story.scenes).flatMap((s) => s.choices.map((c) => `${s.id}:${c.id}`));
}

/** How many of the story's choices the player has never made. Unknown ids in an old save are ignored. */
export function roadsNotTaken(story: Story, progress: Progress): { left: number; total: number } {
  const all = new Set(allChoiceIds(story));
  const seen = progress.seen.filter((id) => all.has(id)).length;
  return { left: all.size - seen, total: all.size };
}

export function markSeen(progress: Progress, id: string): boolean {
  if (progress.seen.includes(id)) return false;
  progress.seen.push(id);
  return true;
}

/** Add one measure of banked oil (the daily reward), up to the cap. Returns the new balance. */
export function bankOil(progress: Progress): number {
  progress.oilBanked = Math.min(MAX_BANKED_OIL, progress.oilBanked + 1);
  return progress.oilBanked;
}

/** Use all banked oil at the start of a crossing. Returns how much there was. */
export function takeBankedOil(progress: Progress): number {
  const n = progress.oilBanked;
  progress.oilBanked = 0;
  return n;
}

export class ProgressStore {
  progress: Progress;

  constructor(
    private readonly storage: SafeStorage,
    private readonly reduceMotion = false,
  ) {
    this.progress = sanitiseProgress(storage.get<unknown>("progress", null), reduceMotion);
  }

  save(): void {
    this.storage.set("progress", this.progress);
  }

  /** The saved crossing, or null when there is none or it does not fit the story (it is then removed). */
  loadCrossing(story: Story): CrossingState | null {
    const raw = this.storage.get<unknown>("crossing", null);
    if (raw === null) return null;
    const s = restoreCrossing(story, raw);
    if (!s) this.storage.remove("crossing");
    return s;
  }

  saveCrossing(state: CrossingState): void {
    this.storage.set("crossing", state);
  }

  clearCrossing(): void {
    this.storage.remove("crossing");
  }

  showHint(id: string): boolean {
    if (this.progress.hints.includes(id)) return false;
    this.progress.hints.push(id);
    this.save();
    return true;
  }
}
