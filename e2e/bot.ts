import type { Page } from "@playwright/test";
import type { BgText } from "../packages/core/src/test-hook-types";
import { analyseScreen } from "./helpers";

/**
 * Shared pieces for the specs that drive a real, built game with synthetic input: monkey.spec.ts (#200),
 * autoplay.spec.ts (#202) and soak.spec.ts (#206).
 */

/** Small seeded generator (mulberry32). Same seed, same sequence, so a failure replays exactly. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The seed for a game: MONKEY_SEED (set once by playwright.long.config.ts, so every worker agrees; set it yourself to replay
 * a failure) mixed with the game's name, so each game gets its own sequence. Always printed by the spec.
 */
export function pickSeed(game = ""): number {
  const base = Number(process.env.MONKEY_SEED ?? 0) >>> 0;
  let h = 2166136261;
  for (const ch of game) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (base ^ h) >>> 0;
}

export const START_RE = /^(play|start|tap to (play|start|begin|fight)|new game|begin|go|quick run|today's puzzle|drive|continue|next|ok|got it|skip)\b/i;
export const RETRY_RE = /^(retry|try again|play again|again|restart|replay|new run|rematch|next level|continue)\b/i;
/** Text that shows on a finished run (lost or won). */
export const END_RE = /(game over|try again|play again|you win|you won|victory|defeat|level (complete|cleared)|results?|crashed|wiped out|time'?s up|run over|failed|well done|new best)/i;

const KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "Enter", "KeyW", "KeyA", "KeyS", "KeyD", "KeyZ", "KeyX", "Escape"];

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function texts(page: Page): Promise<BgText[]> {
  return page.evaluate(() => window.__bg?.texts() ?? []);
}

export async function playArea(page: Page): Promise<Area> {
  const a = await page.evaluate(() => window.__bg?.view.area ?? null);
  const vp = page.viewportSize() ?? { width: 800, height: 450 };
  return a && a.width > 10 && a.height > 10 ? a : { x: 0, y: 0, width: vp.width, height: vp.height };
}

/** Clicks the centre of the first visible text matching `re`. Returns false when none is on screen. */
export async function tapText(page: Page, re: RegExp): Promise<boolean> {
  const t = (await texts(page)).find((x) => re.test(x.text.replace(/\s+/g, " ").trim()));
  if (!t) return false;
  await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
  return true;
}

export type Action = "tap" | "double-tap" | "drag" | "hold" | "key" | "keys" | "blur" | "resize" | "rotate" | "multi";

/** One random input. `weights` biases the mix. Mouse events are enough: Pixi maps them to pointer events. */
export async function randomAction(
  page: Page,
  rand: () => number,
  opts: { allowDisruptions: boolean; base: { width: number; height: number } },
): Promise<Action> {
  const area = await playArea(page);
  const px = () => area.x + rand() * area.width;
  const py = () => area.y + rand() * area.height;
  const roll = rand();
  let kind: Action;
  if (roll < 0.34) kind = "tap";
  else if (roll < 0.44) kind = "double-tap";
  else if (roll < 0.62) kind = "drag";
  else if (roll < 0.7) kind = "hold";
  else if (roll < 0.82) kind = "key";
  else if (roll < 0.88) kind = "keys";
  else if (roll < 0.92) kind = "multi";
  else if (opts.allowDisruptions && roll < 0.95) kind = "blur";
  else if (opts.allowDisruptions && roll < 0.98) kind = "resize";
  else if (opts.allowDisruptions) kind = "rotate";
  else kind = "tap";

  switch (kind) {
    case "tap":
      await page.mouse.click(px(), py());
      break;
    case "double-tap":
      await page.mouse.dblclick(px(), py());
      break;
    case "drag": {
      await page.mouse.move(px(), py());
      await page.mouse.down();
      const steps = 2 + Math.floor(rand() * 6);
      for (let i = 0; i < steps; i++) await page.mouse.move(px(), py(), { steps: 2 });
      await page.mouse.up();
      break;
    }
    case "hold": {
      await page.mouse.move(px(), py());
      await page.mouse.down();
      await page.waitForTimeout(150 + rand() * 900);
      await page.mouse.up();
      break;
    }
    case "key":
      await page.keyboard.press(KEYS[Math.floor(rand() * KEYS.length)]!);
      break;
    case "keys": {
      // A burst, as if a key is mashed.
      const k = KEYS[Math.floor(rand() * KEYS.length)]!;
      for (let i = 0; i < 5; i++) await page.keyboard.press(k, { delay: 10 });
      break;
    }
    case "multi":
      // Two buttons down at once is the closest a mouse gets to multi-touch; also fires pointerdown twice.
      await page.mouse.move(px(), py());
      await page.mouse.down({ button: "left" });
      await page.mouse.down({ button: "right" });
      await page.mouse.up({ button: "right" });
      await page.mouse.up({ button: "left" });
      break;
    case "blur":
      // The tab loses focus and is hidden (an incoming call, a tab switch), then comes back.
      await page.evaluate(async () => {
        const hide = (hidden: boolean) => {
          Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
          Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hidden ? "hidden" : "visible") });
          document.dispatchEvent(new Event("visibilitychange"));
          window.dispatchEvent(new Event(hidden ? "blur" : "focus"));
        };
        hide(true);
        await new Promise((r) => setTimeout(r, 300));
        hide(false);
      });
      break;
    case "resize": {
      const f = 0.6 + rand() * 0.8;
      await page.setViewportSize({ width: Math.round(opts.base.width * f), height: Math.round(opts.base.height * (0.6 + rand() * 0.8)) });
      break;
    }
    case "rotate":
      await page.setViewportSize({ width: opts.base.height, height: opts.base.width });
      await page.waitForTimeout(200);
      await page.setViewportSize({ width: opts.base.width, height: opts.base.height });
      break;
  }
  return kind;
}

export async function frames(page: Page): Promise<number | null> {
  return page.evaluate(() => window.__bg?.frames ?? null);
}

/** Share of the screen that differs from its background colour (see helpers.analyseScreen). ~0 means blank. */
export async function contentShare(page: Page): Promise<number> {
  const shot = await page.screenshot();
  return (await analyseScreen(page, shot)).contentShare;
}
