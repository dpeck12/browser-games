/**
 * Safe-area insets: the parts of the screen a notch, rounded corner or home bar can cover. Games keep every
 * button inside the safe rectangle by sizing the stage to it (see `Game`).
 *
 * Read from CSS, so it is the device's real value: `env(safe-area-inset-*)` (non-zero on notched phones when the page
 * asks for `viewport-fit=cover`, which `Game` does). The custom properties `--bg-safe-top|right|bottom|left` are an override
 * that wins when larger, so tests can pretend to be a notched phone without a notched phone.
 */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

let probe: HTMLElement | null = null;

function ensureProbe(): HTMLElement | null {
  if (probe && probe.isConnected) return probe;
  if (typeof document === "undefined" || !document.body) return null;
  const el = document.createElement("div");
  const side = (name: string) => `max(env(safe-area-inset-${name}, 0px), var(--bg-safe-${name}, 0px))`;
  el.style.cssText = `position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:${side("top")} ${side("right")} ${side("bottom")} ${side("left")}`;
  document.body.appendChild(el);
  probe = el;
  return el;
}

/** Current insets in CSS pixels. All zero where the browser reports none (desktop, un-notched phones). */
export function readInsets(): Insets {
  const el = ensureProbe();
  if (!el) return NO_INSETS;
  const cs = getComputedStyle(el);
  const px = (v: string): number => {
    const n = Number.parseFloat(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  return { top: px(cs.paddingTop), right: px(cs.paddingRight), bottom: px(cs.paddingBottom), left: px(cs.paddingLeft) };
}

/** Makes the page extend under the notch, so the insets above are reported (iOS ignores them otherwise). */
export function requestFullViewport(): void {
  if (typeof document === "undefined") return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (meta && !/viewport-fit\s*=\s*cover/.test(meta.content)) meta.content = `${meta.content}, viewport-fit=cover`;
}
