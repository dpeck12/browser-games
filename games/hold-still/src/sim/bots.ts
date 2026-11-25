import { W, H, choose, newRun, step, type MetaBonus, type State } from "./arena";

/** A bot decides a move direction from the state. Used by tests and the dev-only autopilot. */
export type Player = (s: State) => [number, number];

/** Where the pack is: unit vector pointing from the nearest threats towards the player, or null if none close. */
function flee(s: State, radius: number): [number, number] | null {
  let fx = 0;
  let fy = 0;
  let any = false;
  for (const e of s.enemies) {
    const dx = s.player.x - e.x;
    const dy = s.player.y - e.y;
    const d = Math.hypot(dx, dy);
    if (d < radius) {
      const w = (radius - d) / radius;
      fx += (dx / (d || 1)) * w;
      fy += (dy / (d || 1)) * w;
      any = true;
    }
  }
  if (!any) return null;
  // Push off the walls so it does not pin itself in a corner.
  const m = 120;
  if (s.player.x < m) fx += (m - s.player.x) / m;
  if (s.player.x > W - m) fx -= (s.player.x - (W - m)) / m;
  if (s.player.y < m) fy += (m - s.player.y) / m;
  if (s.player.y > H - m) fy -= (s.player.y - (H - m)) / m;
  const l = Math.hypot(fx, fy) || 1;
  return [fx / l, fy / l];
}

/** Each entry makes a fresh bot, because some keep a little state between steps. */
export const PLAYERS: Record<string, () => Player> = {
  /** Never moves. */
  stander: () => () => [0, 0],
  /** Never stops: always runs away from the pack (circles the middle when nothing is near). */
  runner: () => (s) => flee(s, 400) ?? [Math.cos(s.t), Math.sin(s.t)],
  /**
   * Stands and shoots; when something gets within 58 px it runs until the pack is 100 px away, then stands again.
   * The gap between the two radii matters: with one radius the bot flickers at the edge and never gets a shot off.
   */
  kiter: () => {
    let fleeing = false;
    return (s) => {
      let nearest = Infinity;
      for (const e of s.enemies) nearest = Math.min(nearest, Math.hypot(e.x - s.player.x, e.y - s.player.y));
      if (nearest < 58) fleeing = true;
      else if (nearest > 100) fleeing = false;
      if (fleeing) return flee(s, 100) ?? [0, 0];
      // Safe: fetch the nearest gem if there is one, otherwise stand and shoot.
      let gx = 0;
      let gy = 0;
      let gd = 400;
      for (const g of s.gems) {
        const d = Math.hypot(g.x - s.player.x, g.y - s.player.y);
        if (d < gd) {
          gd = d;
          gx = (g.x - s.player.x) / d;
          gy = (g.y - s.player.y) / d;
        }
      }
      return gd < 400 && nearest > 150 ? [gx, gy] : [0, 0];
    };
  },
};

/** Plays one full run with a bot. The bot picks the first offered upgrade it prefers. */
export function playRun(seed: number, bot: Player, meta?: MetaBonus): State {
  const s = newRun(seed, meta);
  const prefer = ["shots", "rate", "damage", "nova", "heart", "pierce", "speed", "magnet"];
  let guard = 60 * 200;
  while (!s.over && guard-- > 0) {
    if (s.choices.length > 0) {
      const pick = prefer.find((p) => s.choices.includes(p as never)) ?? s.choices[0]!;
      choose(s, pick as never);
    }
    const [mx, my] = bot(s);
    step(s, mx, my);
    s.events.length = 0;
  }
  return s;
}

export const median = (a: number[]): number => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;
