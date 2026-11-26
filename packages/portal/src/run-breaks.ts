import type { Portal } from "./types";

/**
 * When to show a commercial break in a run-based game (a game that ends, then
 * offers "Play again"). Rules: never before the player's first run is over,
 * at most one break every `every` finished runs, and never twice within
 * `minGapMs`. A failed ad never blocks play. Portals apply their own limits on
 * top, so this only decides when the game asks.
 */
export class RunBreaks {
  private runs = 0;
  private lastBreak = Number.NEGATIVE_INFINITY;

  constructor(
    private readonly portal: Pick<Portal, "commercialBreak">,
    private readonly every = 2,
    private readonly minGapMs = 90_000,
    private readonly now: () => number = () => Date.now(),
  ) {}

  /** Call when a run finishes. */
  runEnded(): void {
    this.runs++;
  }

  /** True when the next "Play again" should be preceded by a break. */
  get due(): boolean {
    return this.runs > 0 && this.runs % this.every === 0 && this.now() - this.lastBreak >= this.minGapMs;
  }

  /**
   * Call from the tap on "Play again", before the new run starts. Resolves true
   * if an ad really played, so the game can wait for a fresh tap before the run.
   */
  async beforeNextRun(): Promise<boolean> {
    if (!this.due) return false;
    this.lastBreak = this.now();
    try {
      return await this.portal.commercialBreak();
    } catch {
      return false;
    }
  }
}
