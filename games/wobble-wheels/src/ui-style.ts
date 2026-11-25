import { theme } from "./theme";

/**
 * Themed look for the DOM menus and HUD declared in index.html.
 * This game draws its UI with HTML (not Pixi), so it cannot use the core Button; the same
 * theme roles, shape language and font rules are applied here as CSS instead.
 * Selectors start with `body` so they win over the plain rules in index.html.
 */

const { colors: c, materials: m, shape: s, font: f } = theme;

/** Darken a #rrggbb colour by a fraction (0..1), for button lips. Mirrors core `darken`. */
function darken(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (shift: number): number => Math.round(((n >> shift) & 255) * (1 - amount));
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

/** #rrggbb to an rgba() string, for translucent overlays. */
function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const display = `"${f.display}", system-ui, sans-serif`;
const body = `"${f.body}", system-ui, sans-serif`;
const o = s.outline;
const lip = s.lip;
const btnH = "clamp(52px, 12vh, 88px)";

const css = `
body, html, #app { background: ${c.bg}; }
body #ui { color: ${c.text}; font-family: ${body}; font-weight: ${f.bodyWeight}; }
body .panel { background: ${alpha(c.bg, 0.85)}; gap: 0; }
body .card {
  display: flex; flex-direction: column; align-items: center; gap: clamp(8px, 2vh, 18px);
  box-sizing: border-box; max-width: min(640px, 94vw); max-height: 96vh; overflow: auto;
  padding: clamp(14px, 3vh, 30px) clamp(18px, 4vw, 44px) clamp(18px, 3vh, 30px);
  background: ${c.surface}; border: ${o}px solid ${c.ink}; border-radius: ${s.panel}px;
  box-shadow: 0 ${lip}px 0 ${darken(c.surface, 0.3)};
}
body h1 { font-family: ${display}; font-weight: ${f.displayWeight}; font-size: clamp(40px, 9vw, 88px); line-height: 1; color: ${c.accent}; text-shadow: none; letter-spacing: ${f.tracking}em; text-align: center; }
body h2 { font-family: ${display}; font-weight: ${f.displayWeight}; font-size: clamp(30px, 6vw, 52px); line-height: 1.05; color: ${c.text}; text-align: center; }
body p { font-family: ${body}; font-weight: ${f.bodyWeight}; font-size: clamp(18px, 3.2vw, 30px); line-height: 1.25; color: ${c.text}; white-space: pre-line; }
body button {
  font-family: ${display}; font-weight: ${f.displayWeight}; font-size: clamp(22px, 4vw, 40px); line-height: 1;
  min-height: ${btnH}; min-width: min(300px, 80vw); padding: 0 28px;
  color: ${c.onPrimary}; background: ${c.primary}; border: ${o}px solid ${c.ink}; border-radius: ${s.radius}px;
  box-shadow: 0 ${lip}px 0 ${darken(c.primary, 0.35)}; margin-bottom: ${lip}px;
}
body button:active { transform: translateY(${Math.round(lip / 2)}px); box-shadow: 0 ${Math.round(lip / 2)}px 0 ${darken(c.primary, 0.35)}; }
body button.secondary { color: ${c.text}; background: ${c.secondary}; box-shadow: 0 ${lip}px 0 ${darken(c.secondary, 0.35)}; }
body .levels { gap: clamp(8px, 1.6vh, 16px); width: min(480px, 84vw); margin-bottom: ${lip}px; }
body button.level {
  display: flex; justify-content: space-between; align-items: center; width: 100%; min-width: 0; min-height: clamp(52px, 11vh, 76px);
  font-size: clamp(22px, 3.6vw, 32px); text-align: left; padding: 0 22px;
  border: ${o}px solid ${c.ink}; color: ${c.text}; background: ${c.bg}; box-shadow: 0 ${lip}px 0 ${darken(c.surface, 0.3)}; margin-bottom: 0;
}
body button.level:disabled { opacity: 0.45; box-shadow: none; transform: none; }
body .stars { color: ${m.gold}; font-size: clamp(26px, 4vw, 40px); letter-spacing: 2px; }
body #result-stars { font-size: clamp(40px, 8vw, 72px); line-height: 1; }
body #hud { font-family: ${display}; font-weight: ${f.displayWeight}; font-size: clamp(16px, 2.6vw, 26px); text-shadow: none; padding: 12px 130px 0 14px; align-items: flex-start; }
body #hud .pill { white-space: nowrap; flex-shrink: 0; }
body #hud #hud-level { flex-shrink: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
body #hud .pill { background: ${c.surface}; border: 3px solid ${c.ink}; border-radius: ${s.radius}px; padding: 4px clamp(8px, 1.6vw, 16px); color: ${c.text}; }
body #toast { font-family: ${display}; font-weight: ${f.displayWeight}; font-size: clamp(44px, 9vw, 88px); color: ${c.danger}; text-shadow: none; -webkit-text-stroke: 0; paint-order: stroke fill; -webkit-text-stroke: ${o}px ${c.ink}; }
body #hint { left: 50%; right: auto; transform: translateX(-50%); width: max-content; max-width: 92vw; bottom: 16px; padding: 6px 18px; transition: opacity 0.4s;
  font-family: ${body}; font-weight: ${f.bodyWeight}; font-size: clamp(18px, 2.4vw, 24px); color: ${c.text}; text-shadow: none;
  background: ${c.surface}; border: 3px solid ${c.ink}; border-radius: ${s.radius}px; }
body #pause { top: 12px; right: 12px; min-width: 0; min-height: 44px; padding: 0 18px; font-size: clamp(18px, 2.4vw, 24px); border-width: 3px; border-radius: ${s.radius}px; margin: 0;
  color: ${c.text}; background: ${c.secondary}; box-shadow: 0 4px 0 ${darken(c.secondary, 0.35)}; }
`;

/** Put the panel contents inside a themed card, and add the stylesheet. Call once at start-up. */
export function applyUiTheme(): void {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);
  document.querySelectorAll<HTMLElement>(".panel").forEach((panel) => {
    const card = document.createElement("div");
    card.className = "card";
    card.append(...Array.from(panel.childNodes));
    panel.appendChild(card);
  });
}

/** Load the theme fonts. Never rejects and waits at most `timeoutMs`, like core `loadThemeFonts`. */
export async function loadFonts(timeoutMs = 3000): Promise<void> {
  if (typeof FontFace === "undefined") return;
  const loads = f.files.map(async (file) => {
    const face = new FontFace(file.family, `url(${file.url}) format("woff2")`, { weight: String(file.weight) });
    await face.load();
    document.fonts.add(face);
  });
  const all = Promise.allSettled(loads).then(() => undefined);
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs));
  await Promise.race([all, timeout]);
}
