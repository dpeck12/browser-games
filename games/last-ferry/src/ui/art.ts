import { darken, materialOf, mix, withAlpha } from "@bg/core/theme-helpers";
import type { PassengerId, Scene } from "../data/types";
import { OIL_START } from "../data/types";
import { theme } from "../theme";

/**
 * The stage art, drawn on one full-page canvas behind the text: flat paper cut-out layers with ink outlines, built
 * only from theme colours. The fog is the oil: every measure burned makes the fog thicker (0.1 each, 0.4 at none)
 * and the lamp's glow smaller, so the resource reads without a number.
 */
export interface StageRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface StageOptions {
  kind: Scene["backdrop"];
  oil: number;
  speaker: PassengerId | null;
  /** Seconds, for the slow drift of the fog and water. 0 when motion is reduced. */
  time: number;
  /** 0 to 1: the lamp flare after looking closer. */
  flare: number;
}

const c = theme.colors;
const m = (name: string): string => materialOf(theme, name);

/** Fog opacity for a given oil: 0.1 per measure burned, 0.4 at none, plus a thin base layer. */
export function fogAlpha(oil: number): number {
  const used = Math.min(OIL_START, Math.max(0, OIL_START - oil));
  return 0.08 + 0.1 * used;
}

export function drawPage(ctx: CanvasRenderingContext2D, width: number, height: number, stage: StageRect | null, o: StageOptions): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, width, height);
  if (!stage || stage.w < 40 || stage.h < 40) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(stage.x, stage.y, stage.w, stage.h);
  ctx.clip();
  drawStage(ctx, stage, o);
  ctx.restore();
}

function drawStage(ctx: CanvasRenderingContext2D, r: StageRect, o: StageOptions): void {
  const { x, y, w, h } = r;
  const horizon = y + h * 0.58;

  // Sky
  const sky = ctx.createLinearGradient(0, y, 0, horizon);
  sky.addColorStop(0, mix(c.secondary, c.bg, 0.35));
  sky.addColorStop(1, c.bg);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  // Far bank, nearer on the last act
  const bankH = o.kind === "bank" ? h * 0.22 : h * 0.12;
  ctx.fillStyle = mix(c.bg, c.ink, 0.28);
  ctx.beginPath();
  ctx.moveTo(x, horizon);
  for (let i = 0; i <= 8; i++) {
    const px = x + (w * i) / 8;
    const bump = Math.sin(i * 2.1 + 1) * 0.35 + (i % 2 === 0 ? 0.2 : -0.1);
    ctx.lineTo(px, horizon - bankH * (0.6 + bump));
  }
  ctx.lineTo(x + w, horizon);
  ctx.closePath();
  ctx.fill();
  if (o.kind === "bank") {
    [m("gold"), m("water"), m("fire")].forEach((col, i) => {
      const lx = x + w * (0.3 + i * 0.2);
      const ly = horizon - bankH * 0.7;
      ctx.fillStyle = withAlpha(col, 0.35);
      ctx.beginPath();
      ctx.ellipse(lx, ly, h * 0.045, h * 0.045, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(lx, ly, h * 0.02, h * 0.02, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  if (o.kind === "dock") {
    ctx.fillStyle = darken(m("wood"), 0.2);
    for (let i = 0; i < 4; i++) ctx.fillRect(x + w * (0.05 + i * 0.07), horizon - h * 0.2, w * 0.018, h * 0.32);
    ctx.fillRect(x, horizon - h * 0.2, w * 0.3, h * 0.03);
  }

  // River with slow ripples
  const river = ctx.createLinearGradient(0, horizon, 0, y + h);
  river.addColorStop(0, mix(m("water"), c.bg, 0.45));
  river.addColorStop(1, mix(m("water"), c.ink, 0.25));
  ctx.fillStyle = river;
  ctx.fillRect(x, horizon, w, y + h - horizon);
  ctx.strokeStyle = withAlpha(c.text, 0.14);
  ctx.lineWidth = Math.max(1.5, h * 0.008);
  for (let row = 0; row < 5; row++) {
    const ry = horizon + ((y + h - horizon) * (row + 0.6)) / 5.4;
    ctx.beginPath();
    for (let px = 0; px <= w; px += 6) {
      const yy = ry + Math.sin(px * 0.035 + row * 1.7 + o.time * 0.8) * (2 + row);
      if (px === 0) ctx.moveTo(x + px, yy);
      else ctx.lineTo(x + px, yy);
    }
    ctx.stroke();
  }

  // Foreground by scene kind
  if (o.kind === "wheel") {
    const cx = x + w * 0.28;
    const cy = y + h * 0.55;
    const rad = h * 0.26;
    ctx.strokeStyle = c.ink;
    ctx.fillStyle = m("wood");
    ctx.lineWidth = Math.max(3, h * 0.025);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * rad * 1.15, cy + Math.sin(a) * rad * 1.15);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad, rad, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad * 0.22, rad * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (o.kind === "cabin") {
    ctx.fillStyle = darken(m("wood"), 0.15);
    ctx.fillRect(x, y + h * 0.18, w, h * 0.82);
    ctx.fillStyle = withAlpha(c.ink, 0.25);
    for (let i = 1; i < 6; i++) ctx.fillRect(x, y + h * 0.18 + (h * 0.82 * i) / 6, w, 2);
    ctx.fillStyle = mix(m("water"), c.bg, 0.6);
    ctx.fillRect(x + w * 0.62, y + h * 0.3, w * 0.28, h * 0.3);
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + w * 0.62, y + h * 0.3, w * 0.28, h * 0.3);
  } else if (o.kind !== "water") {
    // The rail: ink posts and a bar along the bottom of the stage
    ctx.fillStyle = c.ink;
    const railY = y + h * 0.82;
    ctx.fillRect(x, railY, w, Math.max(4, h * 0.03));
    for (let px = x + w * 0.04; px < x + w; px += w * 0.12) ctx.fillRect(px, railY, Math.max(3, w * 0.012), h * 0.18);
  }

  // The lamp: its glow shrinks as the oil runs down
  const lampX = x + w * (o.kind === "cabin" ? 0.15 : 0.12);
  const lampY = y + h * 0.28;
  const strength = Math.min(1, 0.25 + (0.75 * Math.max(0, o.oil)) / OIL_START) + o.flare * 0.5;
  const glow = h * (0.18 + 0.32 * strength);
  const g = ctx.createRadialGradient(lampX, lampY, 0, lampX, lampY, glow);
  g.addColorStop(0, withAlpha(m("gold"), 0.75));
  g.addColorStop(1, withAlpha(m("gold"), 0));
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = c.ink;
  ctx.fillRect(lampX - 2, y, 4, lampY - y - h * 0.03);
  ctx.fillStyle = m("gold");
  ctx.beginPath();
  ctx.ellipse(lampX, lampY, h * 0.035, h * 0.035, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Portrait of whoever is speaking
  if (o.speaker) drawPortrait(ctx, o.speaker, x + w * 0.72, y + h, h * 0.62);

  // Fog: a base wash plus drifting bands, thicker as the oil runs out
  const fog = fogAlpha(o.oil) + (o.kind === "fog" ? 0.22 : 0);
  ctx.fillStyle = withAlpha(c.bg, Math.min(0.85, fog));
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 3; i++) {
    const bx = x + ((i * 0.37 + o.time * 0.015) % 1.2) * w - w * 0.1;
    ctx.fillStyle = withAlpha(c.bg, Math.min(0.6, fog * 0.9));
    ctx.beginPath();
    ctx.ellipse(bx, y + h * (0.45 + i * 0.18), w * 0.35, h * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A flat ink silhouette with one thing that tells the passenger apart: nurse cap, top hat, bobble hat, hood, long hair. */
export function drawPortrait(ctx: CanvasRenderingContext2D, who: PassengerId, cx: number, baseY: number, size: number): void {
  const s = who === "ilse" ? size * 0.78 : size;
  ctx.save();
  ctx.fillStyle = c.ink;
  ctx.strokeStyle = c.ink;
  const shoulders = s * 0.62;
  const headR = s * 0.15;
  const headY = baseY - s * 0.82;
  // shoulders
  ctx.beginPath();
  ctx.ellipse(cx, baseY, shoulders / 2, s * 0.42, 0, Math.PI, 0);
  ctx.fill();
  // neck and head
  ctx.fillRect(cx - headR * 0.35, headY + headR * 0.6, headR * 0.7, headR * 1.2);
  ctx.beginPath();
  ctx.ellipse(cx, headY, headR, headR, 0, 0, Math.PI * 2);
  ctx.fill();
  const accent = mix(c.bg, c.surface, 0.5);
  switch (who) {
    case "maren": // nurse cap
      ctx.fillStyle = accent;
      ctx.fillRect(cx - headR * 0.9, headY - headR * 1.45, headR * 1.8, headR * 0.75);
      ctx.fillStyle = c.danger;
      ctx.fillRect(cx - headR * 0.12, headY - headR * 1.38, headR * 0.24, headR * 0.5);
      break;
    case "teodor": // top hat
      ctx.fillRect(cx - headR * 0.8, headY - headR * 2.3, headR * 1.6, headR * 1.4);
      ctx.fillRect(cx - headR * 1.4, headY - headR * 1.0, headR * 2.8, headR * 0.28);
      break;
    case "ilse": // bobble hat
      ctx.beginPath();
      ctx.ellipse(cx, headY - headR * 0.4, headR * 1.05, headR * 1.05, 0, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, headY - headR * 1.6, headR * 0.28, headR * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case "obadiah": // hood and pipe
      ctx.beginPath();
      ctx.ellipse(cx, headY - headR * 0.1, headR * 1.35, headR * 1.35, 0, Math.PI * 0.95, Math.PI * 0.05, false);
      ctx.fill();
      ctx.lineWidth = Math.max(3, headR * 0.2);
      ctx.beginPath();
      ctx.moveTo(cx + headR * 0.4, headY + headR * 0.55);
      ctx.lineTo(cx + headR * 1.7, headY + headR * 0.9);
      ctx.stroke();
      break;
    case "vesper": // long hair
      ctx.beginPath();
      ctx.ellipse(cx - headR * 1.0, headY + headR * 1.3, headR * 0.55, headR * 1.8, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + headR * 1.0, headY + headR * 1.3, headR * 0.55, headR * 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
  }
  ctx.restore();
}
