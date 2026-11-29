import { darken, withAlpha } from "@bg/core/theme-helpers";
import { theme } from "../theme";

/**
 * The look of the DOM pages, from the theme's roles, shape language and fonts. The game is a text page over a canvas,
 * so it cannot use core's Pixi `Button`; the same roles are applied as CSS. Selectors start with `body` so they win
 * over the few plain rules in index.html.
 */
const { colors: c, shape: s, font: f } = theme;
const display = `"${f.display}", system-ui, sans-serif`;
const body = `"${f.body}", system-ui, sans-serif`;
const o = s.outline;

// Ink sketch: a hand-drawn corner is four unequal radii, so a box looks drawn rather than ruled. A second, fainter ring
// (box-shadow) is the sketched-twice outline, and hatching along a button's lower edge is its shading.
const wob = (r: number): string => `${r}px ${Math.round(r * 1.7)}px ${Math.round(r * 0.9)}px ${Math.round(r * 1.5)}px / ${Math.round(r * 1.5)}px ${Math.round(r * 0.9)}px ${Math.round(r * 1.7)}px ${r}px`;
const wobR = wob(s.radius);
const wobP = wob(s.panel);
const twice = `0 0 0 2px ${c.bg}, 0 0 0 3px ${withAlpha(c.ink, 0.45)}`;
const hatchBg = (ink: string): string => `repeating-linear-gradient(135deg, ${withAlpha(ink, 0.3)} 0 1.5px, transparent 1.5px 7px) bottom / 100% 36% no-repeat`;

export const css = `
body { color: ${c.text}; font-family: ${body}; font-weight: ${f.bodyWeight}; font-size: 18px; line-height: 1.4; }
body .hidden { display: none !important; }
body #ui { --shell-bg: transparent; --shell-ink: ${c.text}; --shell-accent: ${c.danger}; --shell-font: ${body}; }

body .screen { position: absolute; inset: 0; display: flex; flex-direction: column; box-sizing: border-box;
  padding: max(12px, env(safe-area-inset-top, 0px), var(--bg-safe-top, 0px)) max(16px, env(safe-area-inset-right, 0px), var(--bg-safe-right, 0px)) max(12px, env(safe-area-inset-bottom, 0px), var(--bg-safe-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px), var(--bg-safe-left, 0px)); }
body .center { align-items: center; justify-content: center; overflow: auto; }
body .card { display: flex; flex-direction: column; align-items: center; gap: 12px; box-sizing: border-box; width: 100%; max-width: 640px; max-height: 100%; overflow: auto;
  padding: 20px clamp(16px, 4vw, 36px); background: ${withAlpha(c.surface, 0.94)}; border: ${o}px solid ${c.ink}; border-radius: ${wobP}; box-shadow: ${twice}; }
body .card.wide { max-width: 760px; align-items: stretch; }
body h1 { margin: 0; font-family: ${display}; font-weight: ${f.displayWeight}; font-size: clamp(34px, 8vw, 64px); line-height: 1.05; color: ${c.accent}; text-align: center; letter-spacing: ${f.tracking}em; }
body h2 { margin: 0; font-family: ${display}; font-weight: ${f.displayWeight}; font-size: clamp(26px, 5vw, 38px); line-height: 1.1; color: ${c.text}; text-align: center; }
body h3 { margin: 8px 0 2px; font-family: ${display}; font-weight: ${f.displayWeight}; font-size: 20px; color: ${c.text}; }
body p { margin: 0; text-align: center; white-space: pre-line; }
body p.muted { color: ${c.textMuted}; font-size: 16px; }
body p.left { text-align: left; }

body button { font-family: ${display}; font-weight: ${f.displayWeight}; font-size: 20px; line-height: 1.1; min-height: 48px; min-width: 48px; padding: 0 22px; cursor: pointer;
  color: ${c.onPrimary}; background: ${hatchBg(c.ink)}, ${c.primary}; border: ${o}px solid ${c.ink}; border-radius: ${wobR}; box-shadow: ${twice}; }
body button:active { transform: translateY(2px); }
body button:focus-visible { outline: 3px solid ${c.accent}; outline-offset: 2px; }
body button.secondary { color: ${c.text}; background: ${hatchBg(c.ink)}, ${c.secondary}; }
body button.wide { width: min(360px, 100%); min-height: 56px; }
body button[disabled] { opacity: 0.5; cursor: default; }
body button[aria-pressed="true"] { background: ${hatchBg(c.ink)}, ${c.accent}; color: ${c.bg}; }
body .row { display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; }

body #mute { position: fixed; z-index: 6; top: max(8px, env(safe-area-inset-top, 0px), var(--bg-safe-top, 0px)); right: max(8px, env(safe-area-inset-right, 0px), var(--bg-safe-right, 0px)); font-size: 15px; padding: 0 14px; min-height: 48px; }

body #hud { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-height: 52px; padding-right: 130px; }
body #hud .pill { font-family: ${display}; font-weight: ${f.displayWeight}; font-size: 16px; padding: 6px 12px; background: ${withAlpha(c.surface, 0.94)}; border: ${o}px solid ${c.ink}; border-radius: ${wobR}; box-shadow: ${twice}; white-space: nowrap; }

body #play { display: grid; grid-template-columns: 1fr; grid-template-rows: auto clamp(120px, 24vh, 260px) 1fr; gap: 6px; }
body #hud { grid-column: 1 / -1; }
body #side p { text-align: left; }
body .shell__timer[hidden] { display: none; }
body #stage { min-height: 0; }
body #side { min-height: 0; display: flex; flex-direction: column; background: ${withAlpha(c.surface, 0.94)}; border: ${o}px solid ${c.ink}; border-radius: ${wobP}; box-shadow: ${twice}; overflow: hidden; }
@media (orientation: landscape) and (min-width: 640px) {
  body #play { grid-template-columns: 40% 1fr; grid-template-rows: auto 1fr; column-gap: 12px; }
  body #hud { grid-column: 1; grid-row: 1; padding-right: 0; }
  body #stage { grid-column: 1; grid-row: 2; }
  body #side { grid-column: 2; grid-row: 1 / span 2; }
  body #side #trust { padding-right: 132px; }
}
body #trust { display: flex; flex-wrap: wrap; gap: 4px 12px; padding: 8px 14px 0; font-size: 15px; }
body #trust .who { display: inline-flex; align-items: center; gap: 6px; color: ${c.textMuted}; }
body #trust .who.speaking { color: ${c.text}; font-weight: 800; }
body #trust .bar { display: inline-block; width: 44px; height: 8px; border: 2px solid ${c.ink}; border-radius: 6px; background: transparent; position: relative; overflow: hidden; }
body #trust .bar i { position: absolute; left: 0; top: 0; bottom: 0; background: ${c.accent}; }
body #trust .delta { color: ${c.accent}; font-weight: 800; }
body #hint { margin: 6px 14px 0; font-size: 16px; color: ${c.accent}; text-align: left; }
body #lamp { font-size: 16px; padding: 0 14px; }
body .actions { position: sticky; bottom: -20px; display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 8px 0 0; background: ${withAlpha(c.surface, 0.97)}; }
body #side .shell { min-height: 0; flex: 1; background: transparent; padding: 0; }
body #side .shell__stage { padding: 8px 14px; max-width: none; }
body #side .shell__choices { padding: 6px 14px calc(8px + env(safe-area-inset-bottom, 0px)); max-width: none; background: ${c.surface}; border-top: ${o}px solid ${c.ink}; }
body #side .shell__choice { min-height: 56px; font-family: ${body}; font-weight: 800; font-size: 18px; color: ${c.text}; background: ${c.bg}; border: ${o}px solid ${c.ink}; border-radius: ${wobR}; box-shadow: ${twice}; }
body #side .shell__choice[aria-disabled="true"] { opacity: 0.6; }
body #side .shell__choice[disabled] { opacity: 0.45; }
body #side .shell__speaker { font-family: ${display}; color: ${c.accent}; }
body #side .shell__timer { color: ${c.text}; font-size: 15px; }
body #side .shell__timer progress { accent-color: ${c.danger}; }

@media (max-height: 520px) {
  body .screen { padding-top: 6px; padding-bottom: 6px; }
  body .card { gap: 8px; padding: 10px clamp(16px, 4vw, 36px); }
  body h1 { font-size: clamp(28px, 9vh, 48px); }
  body .tagline { display: none; }
  body button.wide { min-height: 48px; }
  body #trust { font-size: 14px; gap: 2px 10px; padding-top: 6px; }
  body #trust .bar { width: 28px; }
  body #hint { margin-top: 2px; font-size: 15px; }
  body #side .shell__choices { gap: 6px; padding-top: 6px; }
  body #side .shell__choice { min-height: 48px; padding: 6px 14px; }
  body #lamp { margin: 0; }
  body .actions { bottom: -10px; }
}
body .list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; text-align: left; }
body .list li { padding: 8px 12px; border: 2px solid ${darken(c.surface, 0.3)}; border-radius: ${wobR}; background: ${c.bg}; font-size: 16px; }
body .list li.locked { color: ${c.textMuted}; }
body .list li b { font-family: ${display}; }
body pre.share { margin: 0; padding: 10px; border: 2px dashed ${c.ink}; border-radius: ${wobR}; white-space: pre-wrap; font: inherit; font-size: 16px; text-align: left; user-select: text; }
`;

export function applyStyle(): void {
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);
  document.documentElement.style.background = c.bg;
  document.body.style.background = c.bg;
}
