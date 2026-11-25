import { RING_COUNT, TUNING, angleDiff, shipSpeedFactor, touches, type Command, type Hazard, type OrbitState } from "./orbit";

const HORIZON = 1.6;
const STEP = 1 / 60;

/**
 * A simple look-ahead bot. For each ring it could head to, it projects the
 * hazards it can already see forward (they move on rails) and measures how
 * long the ship would survive there. It picks the safest ring, preferring to
 * stay put, then stardust. Used by `?autopilot` in dev and by tests to show
 * that spawn patterns leave a way through.
 */
export function botCommand(s: OrbitState): Command {
  let best = s.ring;
  let bestScore = -Infinity;
  for (let ring = 0; ring < RING_COUNT; ring++) {
    if (Math.abs(ring - s.ring) > 1) continue;
    const safe = survival(s, ring);
    let value = safe * 100;
    if (ring === s.ring) value += 5;
    value += dustBonus(s, ring);
    if (value > bestScore) {
      bestScore = value;
      best = ring;
    }
  }
  // Moving two rings is done one hop at a time; check the far ring too.
  for (const far of [s.ring - 2, s.ring + 2]) {
    if (far < 0 || far >= RING_COUNT) continue;
    const safe = survival(s, far);
    if (safe * 100 > bestScore + 20) {
      best = s.ring + Math.sign(far - s.ring);
      bestScore = safe * 100;
    }
  }
  return Math.sign(best - s.ring) as Command;
}

/** Seconds the ship survives (up to HORIZON) if it heads to `ring` now and stays. */
export function survival(s: OrbitState, ring: number): number {
  const hazards: Hazard[] = s.hazards.map((h) => ({ ...h }));
  let radius = s.radius;
  let angle = s.angle;
  for (let t = 0; t < HORIZON; t += STEP) {
    const goal = TUNING.ringRadii[ring]!;
    const move = TUNING.hopSpeed * STEP;
    radius = Math.abs(goal - radius) <= move ? goal : radius + Math.sign(goal - radius) * move;
    // Gravity wells slow the projected ship, as in stepOrbit.
    angle += TUNING.shipSpeed * shipSpeedFactor(angle, hazards) * STEP;
    for (const h of hazards) {
      h.age += STEP;
      if (h.age >= TUNING.telegraph) h.angle += h.speed * STEP;
      if (s.shield - t <= 0 && h.age < h.life && touches(radius, angle, h)) return t;
    }
  }
  return HORIZON;
}

function dustBonus(s: OrbitState, ring: number): number {
  let bonus = 0;
  for (const d of s.dust) {
    if (d.ring !== ring) continue;
    const ahead = angleDiff(d.angle, s.angle);
    if (ahead > 0 && ahead < 1.5) bonus += 10;
  }
  return bonus;
}
