import type { BgApi, BgInteractive, BgRect, BgText } from "../../../packages/core/src/test-hook-types";

/**
 * The display-test hook (window.__bg) for a game with an HTML interface. Same
 * shape as packages/core/src/test-hook.ts, which this game cannot use because it
 * does not use @bg/core or Pixi. Reads the visible DOM instead of a Pixi scene.
 *
 * Installed only when VITE_PORTAL is unset; portal builds drop it
 * (scripts/check-portal-bundles.mjs checks that).
 *
 * The page has no design resolution, so its tap targets are measured in real CSS pixels
 * and reported as "design pixels" at 2x: a 44 px button (Apple's minimum) counts as 88,
 * the rule the other games use.
 */
const DESIGN_W = 1280;
const DESIGN_H = 720;

let screenName = "title";
let serial = 0;

/** Call when the visible screen changes. */
export function noteScreen(name: string): void {
  if (name === screenName) return;
  screenName = name;
  serial++;
}

function visible(el: Element): boolean {
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) {
    if (n.classList.contains("hidden")) return false;
    const s = getComputedStyle(n);
    if (s.display === "none" || s.visibility === "hidden") return false;
  }
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

const rectOf = (el: Element): BgRect => {
  const r = el.getBoundingClientRect();
  return { x: r.x, y: r.y, width: r.width, height: r.height };
};

export function installTestHook(): void {
  if (import.meta.env.VITE_PORTAL) return;
  const scale = () => window.innerWidth / DESIGN_W;
  const canvasRect = (): BgRect => {
    const c = document.querySelector("canvas");
    return c ? rectOf(c) : { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
  };

  const api: BgApi = {
    gameId: "wobble-wheels",
    insetAware: false,
    get scene() {
      return screenName;
    },
    get sceneSerial() {
      return serial;
    },
    blocked: false,
    get view() {
      const c = canvasRect();
      return { designWidth: DESIGN_W, designHeight: DESIGN_H, viewWidth: DESIGN_W, scale: scale(), area: c, canvas: c };
    },
    interactives(): BgInteractive[] {
      const out: BgInteractive[] = [];
      for (const b of document.querySelectorAll<HTMLButtonElement>("button")) {
        if (b.disabled || !visible(b)) continue;
        const r = rectOf(b);
        out.push({ ...r, label: (b.textContent ?? "").trim(), designWidth: r.width * 2, designHeight: r.height * 2 });
      }
      return out;
    },
    texts(): BgText[] {
      const out: BgText[] = [];
      for (const el of document.querySelectorAll<HTMLElement>("#ui *")) {
        if (el.childElementCount > 0 || !(el.textContent ?? "").trim() || !visible(el)) continue;
        out.push({ ...rectOf(el), text: (el.textContent ?? "").trim(), screenFontSize: parseFloat(getComputedStyle(el).fontSize) });
      }
      return out;
    },
    freeze() {},
    unfreeze() {},
  };
  window.__bg = api;
}
