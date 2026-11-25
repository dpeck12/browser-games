import { FixedStep } from "@bg/core";

/**
 * Holds a command until a fixed step consumes it, so a render frame that runs
 * zero steps doesn't drop a tap. The newest non-zero command wins.
 */
export class CommandBuffer {
  private pending = 0;

  /** Queue `cmd` (ignored when 0), run the fixed steps, and return the render alpha. */
  advance<C extends number>(fixed: FixedStep, cmd: C, dt: number, step: (cmd: C, stepDt: number) => void): number {
    if (cmd !== 0) this.pending = cmd;
    return fixed.advance(dt, (stepDt) => {
      const c = this.pending as C;
      this.pending = 0; // consumed by the first step that runs
      step(c, stepDt);
    });
  }

  clear(): void {
    this.pending = 0;
  }
}
