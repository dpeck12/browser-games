import type { EnemyKind } from "./sim/arena";
import { theme } from "./theme";

const T = theme.colors;
const M = theme.materials;

/**
 * Enemy colours by type, all bright against the near-black ground. Shapes differ too (see play.ts): bat is a
 * winged diamond, brute a big disc, dasher a triangle, boss is huge. Keyed by every sim kind, so adding a kind to
 * ENEMY_KINDS without styling it is a type error (and a test failure).
 */
export const ENEMY: Record<EnemyKind, string> = {
  bat: M.crystal!,
  brute: T.danger,
  dasher: M.water!,
  boss: M.fire!,
};
