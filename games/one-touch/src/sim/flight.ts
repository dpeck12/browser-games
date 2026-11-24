import type { Bar, Gust, Level, Wall } from "./types";

/** Tuning. Everything that affects feel lives here. */
export const TUNING = {
  /** Vertical speed the kite eases toward while holding (negative = up). */
  riseSpeed: -330,
  /** Vertical speed the kite eases toward when released. */
  fallSpeed: 310,
  /** How quickly vertical speed reaches its target (per second). Higher = snappier. */
  response: 7,
  kiteRadius: 16,
  barThickness: 12,
} as const;

export const GROUND_Y = 680;
export const CEILING_Y = 0;
export const DEFAULT_START_Y = 360;

export type FlightStatus = "flying" | "crashed" | "finished";
export type CrashCause = "ground" | "wall" | "bar";

/** Plain data so the solver can copy it cheaply. */
export interface FlightState {
  x: number;
  y: number;
  vy: number;
  t: number;
  status: FlightStatus;
  cause?: CrashCause;
}

export function initialState(level: Level): FlightState {
  return { x: 0, y: level.startY ?? DEFAULT_START_Y, vy: 0, t: 0, status: "flying" };
}

/** Advance the kite by one fixed step. Mutates `s`. Deterministic. */
export function stepFlight(level: Level, s: FlightState, holding: boolean, dt: number): void {
  if (s.status !== "flying") return;
  const r = TUNING.kiteRadius;

  const target = holding ? TUNING.riseSpeed : TUNING.fallSpeed;
  s.vy += (target - s.vy) * Math.min(1, TUNING.response * dt);

  for (const h of level.hazards) {
    if (h.kind === "gust" && insideGust(h, s.x, s.y)) s.vy += h.force * dt;
  }

  s.y += s.vy * dt;
  s.x += level.speed * dt;
  s.t += dt;

  // The top of the sky is a soft limit, not a crash.
  if (s.y - r < CEILING_Y) {
    s.y = CEILING_Y + r;
    if (s.vy < 0) s.vy = 0;
  }
  if (s.y + r > GROUND_Y) {
    crash(s, "ground");
    return;
  }

  for (const h of level.hazards) {
    // Quick reject: hazards far from the kite horizontally.
    const left = h.kind === "bar" ? h.x - h.halfLength : h.x;
    const right = h.kind === "bar" ? h.x + h.halfLength : h.x + h.w;
    if (s.x + r < left - TUNING.barThickness || s.x - r > right + TUNING.barThickness) continue;

    if (h.kind === "wall" && hitsWall(h, s.x, s.y, s.t, r)) {
      crash(s, "wall");
      return;
    }
    if (h.kind === "bar" && hitsBar(h, s.x, s.y, s.t, r)) {
      crash(s, "bar");
      return;
    }
  }

  if (s.x >= level.length) s.status = "finished";
}

function crash(s: FlightState, cause: CrashCause): void {
  s.status = "crashed";
  s.cause = cause;
}

export function insideGust(g: Gust, x: number, y: number): boolean {
  return x >= g.x && x <= g.x + g.w && y >= g.top && y <= g.bottom;
}

/** Gap centre at time t. */
export function wallGapCenter(w: Wall, t: number): number {
  if (!w.amp || !w.period) return w.gapY;
  return w.gapY + w.amp * Math.sin((2 * Math.PI * t) / w.period + (w.phase ?? 0));
}

export function hitsWall(w: Wall, x: number, y: number, t: number, r: number): boolean {
  const c = wallGapCenter(w, t);
  const gapTop = c - w.gapH / 2;
  const gapBottom = c + w.gapH / 2;
  return (
    circleHitsRect(x, y, r, w.x, -10_000, w.w, gapTop + 10_000) ||
    circleHitsRect(x, y, r, w.x, gapBottom, w.w, 10_000)
  );
}

/** Bar end points at time t. */
export function barEnds(b: Bar, t: number): [number, number, number, number] {
  const a = (b.phase ?? 0) + b.speed * t;
  const dx = Math.cos(a) * b.halfLength;
  const dy = Math.sin(a) * b.halfLength;
  return [b.x - dx, b.y - dy, b.x + dx, b.y + dy];
}

export function hitsBar(b: Bar, x: number, y: number, t: number, r: number): boolean {
  const [x1, y1, x2, y2] = barEnds(b, t);
  const reach = r + TUNING.barThickness / 2;
  return pointSegmentDistSq(x, y, x1, y1, x2, y2) < reach * reach;
}

function circleHitsRect(cx: number, cy: number, r: number, rx: number, ry: number, rw: number, rh: number): boolean {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

function pointSegmentDistSq(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const vx = x2 - x1;
  const vy = y2 - y1;
  const len = vx * vx + vy * vy;
  const u = len === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / len));
  const dx = px - (x1 + u * vx);
  const dy = py - (y1 + u * vy);
  return dx * dx + dy * dy;
}
