import { goalFraction, type EndGoal } from "@bg/core";
import { MAP, otherMapsOpen } from "./map";
import type { Progress } from "./progress";

export interface EndGoalInput {
  progress: Pick<Progress, "winsByMap" | "bestWave" | "bestByMap">;
  /** Waves in the finished map (0 for Endless). */
  totalWaves: number;
  /** Whether the map is Endless. */
  endless: boolean;
  /** Waves cleared in the finished run. */
  wave: number;
  won: boolean;
  /** Record key of the finished map, for the Endless best. */
  recordKey: string;
}

/**
 * The end-of-run progress bar. Before the other maps are open it shows how close the best run is to winning
 * Crossroads (which opens them). In Endless it shows this run against the best. After a lost finite map it
 * shows how far the run got. After a win there is nothing left to chase on that map, so no bar.
 */
export function endGoal(i: EndGoalInput): EndGoal | null {
  if (!otherMapsOpen(i.progress)) {
    const total = MAP.waves.length;
    const best = Math.min(i.progress.bestWave, total);
    return { label: `Unlock new maps: best run ${best} / ${total} waves`, fraction: goalFraction(best, total) };
  }
  if (i.endless) {
    const best = Math.max(i.progress.bestByMap[i.recordKey] ?? 0, i.wave);
    return { label: i.wave >= best ? `New best: wave ${i.wave}` : `Wave ${i.wave} / best ${best}`, fraction: goalFraction(i.wave, best) };
  }
  if (i.won || i.totalWaves <= 0) return null;
  return { label: `Waves held: ${i.wave} / ${i.totalWaves}`, fraction: goalFraction(i.wave, i.totalWaves) };
}
