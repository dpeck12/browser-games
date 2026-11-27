import type { Container } from "pixi.js";
import type { Game } from "./game";
import { BUTTON_LABEL, type BgApi, type BgInteractive, type BgRect, type BgText } from "./test-hook-types";

/**
 * Installs `window.__bg` (see test-hook-types.ts) for automated display tests.
 * Only when VITE_PORTAL is unset, so dev and default builds have it and every
 * portal build (`--mode itch`, ...) does not: Vite replaces the check at build
 * time and drops the code.
 */
interface TextLike {
  text: string;
  style: { fontSize?: number | string };
}

function isTextLike(n: unknown): n is TextLike {
  const t = n as Partial<TextLike>;
  return typeof t.text === "string" && typeof t.style === "object" && t.style !== null;
}

/** Walks visible display objects under `root`, parents before children. */
function* visibleNodes(root: Container): Generator<Container> {
  if (!root.visible || root.alpha <= 0.01) return;
  yield root;
  for (const child of root.children as Container[]) yield* visibleNodes(child);
}

function textOf(root: Container): string {
  const parts: string[] = [];
  for (const n of visibleNodes(root)) if (isTextLike(n) && n.text.trim()) parts.push(n.text.trim());
  return parts.join(" ");
}

export function installTestHook(game: Game): void {
  if (import.meta.env.VITE_PORTAL) return;
  if (typeof window === "undefined") return;

  const canvasRect = (): BgRect => {
    const r = game.app.canvas.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  };
  const toPage = (b: { x: number; y: number; width: number; height: number }): BgRect => {
    const c = canvasRect();
    return { x: c.x + b.x, y: c.y + b.y, width: b.width, height: b.height };
  };

  let frames = 0;
  game.app.ticker.add(() => {
    frames++;
  });

  window.__bg = {
    gameId: game.id,
    autoplay: {
      step() {
        const st = game.scenes.active?.autoplayStep();
        if (!st) return null;
        const k = game.stage.scale.x || 1;
        const at = (x: number, y: number) => toPage({ x: game.stage.position.x + x * k, y: game.stage.position.y + y * k, width: 0, height: 0 });
        const from = at(st.x, st.y);
        const to = st.toX !== undefined && st.toY !== undefined ? at(st.toX, st.toY) : null;
        return { x: from.x, y: from.y, toX: to?.x, toY: to?.y, hold: st.hold };
      },
    },
    get frames() {
      return frames;
    },
    get scene() {
      return game.scenes.active?.constructor.name ?? null;
    },
    get sceneSerial() {
      return game.scenes.switchCount;
    },
    get blocked() {
      return game.blocked;
    },
    get view() {
      const s = game.stage.scale.x;
      return {
        designWidth: game.designWidth,
        designHeight: game.designHeight,
        viewWidth: game.viewWidth,
        scale: s,
        area: toPage({ x: game.stage.position.x, y: game.stage.position.y, width: game.viewWidth * s, height: game.designHeight * s }),
        canvas: canvasRect(),
      };
    },
    interactives() {
      const scene = game.scenes.active;
      if (!scene) return [];
      const out: BgInteractive[] = [];
      for (const n of visibleNodes(scene.root)) {
        // Pixi-interactive nodes, or a container a game marked with `label = "button"`
        // (most games hit-test by hand, so they mark their button containers).
        const interactive = n.eventMode === "static" || n.eventMode === "dynamic";
        if (!interactive && n.label !== BUTTON_LABEL) continue;
        const b = n.getBounds();
        if (b.width < 1 || b.height < 1) continue;
        const s = game.stage.scale.x || 1;
        out.push({ ...toPage(b), label: textOf(n), designWidth: b.width / s, designHeight: b.height / s });
      }
      // Hit areas the scene reports itself (see Scene.tapTargets): design pixels to page pixels.
      const s = game.stage.scale.x || 1;
      for (const t of scene.tapTargets()) {
        if (t.w < 1 || t.h < 1) continue;
        const page = toPage({ x: game.stage.position.x + t.x * s, y: game.stage.position.y + t.y * s, width: t.w * s, height: t.h * s });
        out.push({ ...page, label: t.label ?? "", designWidth: t.w, designHeight: t.h });
      }
      return out;
    },
    freeze() {
      game.app.ticker.stop();
    },
    unfreeze() {
      game.app.ticker.start();
    },
    texts() {
      const scene = game.scenes.active;
      if (!scene) return [];
      const out: BgText[] = [];
      for (const n of visibleNodes(scene.root)) {
        if (!isTextLike(n) || !n.text.trim()) continue;
        const b = n.getBounds();
        const size = Number(n.style.fontSize ?? 0);
        // World scale of the text node (includes the stage scale and any parent scaling).
        const scale = Math.abs(n.worldTransform.a) || 1;
        out.push({ ...toPage(b), text: n.text.trim(), screenFontSize: size * scale });
      }
      return out;
    },
  };
}
