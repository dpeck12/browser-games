/**
 * The session and daily shell's title text, built from the shared meta state. Pure logic.
 *
 * It takes a structural view of `Meta` (just the two reads it needs), so it does not depend on the rest of that
 * class and is easy to test with a plain object. The wording follows the meta rules: honest about the streak (it
 * says when a streak is at risk and when a grace day is holding it), never a countdown, never shaming.
 */
export interface MetaView {
  streak(): { count: number; grace: number; status: "none" | "played-today" | "at-risk" | "protected" | "broken" };
  daily(): { done: boolean; best: number };
}

export interface SessionSummary {
  streakLine: string;
  dailyLine: string;
  /** What the title's main button should lead with: today's challenge if it is still open, otherwise a normal round. */
  primary: "daily" | "play";
}

export interface SessionTextOptions {
  /** Name of the daily, for example "board", "quiz", "crossing". Default "challenge". */
  dailyName?: string;
  /** Show the best score on the daily line when it is done. Default true. */
  showBest?: boolean;
}

const days = (n: number): string => `${n} ${n === 1 ? "day" : "days"}`;

export function sessionSummary(meta: MetaView, opts: SessionTextOptions = {}): SessionSummary {
  const name = opts.dailyName ?? "challenge";
  const { count, grace, status } = meta.streak();
  const d = meta.daily();

  let streakLine: string;
  switch (status) {
    case "none":
    case "broken":
      streakLine = "Play today to start a streak";
      break;
    case "at-risk":
      streakLine = `Streak: ${days(count)}. Play today to keep it`;
      break;
    case "protected":
      streakLine = `Streak: ${days(count)}. A grace day is holding it${grace > 1 ? ` (${grace} left)` : ""}`;
      break;
    default:
      streakLine = `Streak: ${days(count)}`;
  }

  const dailyLine = d.done
    ? opts.showBest === false
      ? `Today's ${name} is done`
      : `Today's ${name} is done. Best ${d.best}`
    : `Today's ${name} is open`;

  return { streakLine, dailyLine, primary: d.done ? "play" : "daily" };
}
