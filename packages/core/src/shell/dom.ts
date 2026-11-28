/**
 * DOM binding for the text-first shell. It draws a snapshot of a `TextShell` into a page and forwards taps and
 * keys to it. All the rules live in `text-shell.ts` (which has the tests); this file only turns them into elements.
 *
 * Accessibility built in:
 * - choices are real `button` elements, in order, so a keyboard and a screen reader reach them;
 * - the scene text sits in an `aria-live="polite"` region and is announced when the scene changes, not letter by
 *   letter (the live region is filled with the full text, the visible text types in);
 * - the timer is a `progress` element with a text label, never colour alone;
 * - text scale is a CSS variable the player's setting changes, and the layout reflows because it is flow content;
 * - the choice area is pinned to the bottom so choices never scroll out of sight.
 *
 * Colours and fonts come from CSS custom properties the game sets on the root (`--shell-bg`, `--shell-ink`,
 * `--shell-accent`, `--shell-font`), so each game keeps its own look.
 *
 * Not covered by unit tests (the test environment has no DOM). It is typechecked, and the games that use it are
 * covered by the display tests.
 */
import type { TextShell, TextShellSnapshot } from "./text-shell";

export interface MountOptions {
  /** 1, 1.25 or 1.5. */
  textScale?: number;
  /** Label for the timer, for example "Time left". */
  timerLabel?: string;
  /** Label shown on a destructive choice that is armed. */
  confirmLabel?: string;
  /** Label for a destructive choice, appended in text so meaning is not carried by colour alone. */
  destructiveMark?: string;
}

export interface MountedTextShell {
  root: HTMLElement;
  setTextScale(scale: number): void;
  render(): void;
  destroy(): void;
}

const STYLE = `
.shell{min-height:100%;display:flex;flex-direction:column;background:var(--shell-bg,#fff);color:var(--shell-ink,#111);
font-family:var(--shell-font,Georgia,serif);font-size:calc(18px * var(--shell-scale,1));line-height:1.45;
padding:env(safe-area-inset-top) env(safe-area-inset-right) 0 env(safe-area-inset-left)}
.shell__stage{flex:1;min-height:0;overflow:auto;padding:16px;max-width:720px;width:100%;margin:0 auto;box-sizing:border-box}
.shell__speaker{font-weight:700;margin:0 0 4px}
.shell__text{margin:0;white-space:pre-wrap}
.shell__timer{display:flex;align-items:center;gap:8px;margin:8px 0}
.shell__timer progress{flex:1;height:12px}
.shell__choices{position:sticky;bottom:0;display:flex;flex-direction:column;gap:8px;padding:8px 16px calc(8px + env(safe-area-inset-bottom));
max-width:720px;width:100%;margin:0 auto;box-sizing:border-box;background:var(--shell-bg,#fff)}
.shell__choice{min-height:56px;padding:12px 16px;text-align:left;font:inherit;color:inherit;background:transparent;
border:2px solid var(--shell-ink,#111);border-radius:10px;cursor:pointer}
.shell__choice[disabled]{opacity:.45;cursor:default}
.shell__choice[data-armed="true"]{border-color:var(--shell-accent,#b8402f);border-width:4px}
.shell__choice:focus-visible{outline:3px solid var(--shell-accent,#b8402f);outline-offset:2px}
`;

export function mountTextShell(root: HTMLElement, shell: TextShell, opts: MountOptions = {}): MountedTextShell {
  const doc = root.ownerDocument;
  const style = doc.createElement("style");
  style.textContent = STYLE;
  root.append(style);

  const wrap = doc.createElement("div");
  wrap.className = "shell";
  const stage = doc.createElement("div");
  stage.className = "shell__stage";
  const speaker = doc.createElement("p");
  speaker.className = "shell__speaker";
  const text = doc.createElement("p");
  text.className = "shell__text";
  text.setAttribute("aria-hidden", "true");
  const live = doc.createElement("p");
  live.className = "shell__live";
  live.setAttribute("aria-live", "polite");
  // Visually hidden but read by screen readers: the whole scene, once.
  live.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap";
  const timerRow = doc.createElement("div");
  timerRow.className = "shell__timer";
  timerRow.hidden = true;
  const timerLabel = doc.createElement("label");
  const bar = doc.createElement("progress");
  bar.max = 1;
  timerRow.append(timerLabel, bar);
  stage.append(speaker, text, live, timerRow);

  const choices = doc.createElement("div");
  choices.className = "shell__choices";
  choices.setAttribute("role", "group");
  wrap.append(stage, choices);
  root.append(wrap);

  let scale = opts.textScale ?? 1;
  wrap.style.setProperty("--shell-scale", String(scale));
  let lastScene: string | null = null;
  let lastChoiceKey = "";
  let raf = 0;
  let last = 0;

  const label = (c: TextShellSnapshot["choices"][number]): string => {
    const mark = c.destructive ? ` ${c.armed ? (opts.confirmLabel ?? "(tap again to confirm)") : (opts.destructiveMark ?? "(final)")}` : "";
    return `${c.key}. ${c.label}${mark}`;
  };

  function render(): void {
    const s = shell.snapshot();
    speaker.textContent = s.speaker ?? "";
    speaker.hidden = !s.speaker;
    text.textContent = s.text;
    if (s.sceneId !== lastScene) {
      lastScene = s.sceneId;
      // Cleared on a new scene; filled once, with the whole text, when the reveal completes (below). A screen
      // reader then hears the scene once instead of letter by letter.
      live.textContent = "";
    }
    if (s.revealDone && live.textContent === "") live.textContent = s.text;

    const key = s.choices.map((c) => `${c.id}:${c.armed}:${c.disabled}`).join("|") + `|${s.sceneId}`;
    if (key !== lastChoiceKey) {
      lastChoiceKey = key;
      choices.replaceChildren(
        ...s.choices.map((c) => {
          const b = doc.createElement("button");
          b.type = "button";
          b.className = "shell__choice";
          b.textContent = label(c);
          b.dataset.armed = String(c.armed);
          b.disabled = c.disabled;
          b.addEventListener("click", () => {
            shell.choose(c.index, "tap");
            render();
          });
          return b;
        }),
      );
    }
    for (const b of Array.from(choices.children) as HTMLButtonElement[]) b.setAttribute("aria-disabled", String(!s.choicesActive));

    if (s.timer) {
      timerRow.hidden = false;
      timerLabel.textContent = `${opts.timerLabel ?? "Time left"}: ${Math.ceil(s.timer.remaining)}`;
      bar.value = s.timer.fraction;
    } else {
      timerRow.hidden = true;
    }
  }

  function frame(now: number): void {
    const dt = last === 0 ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    shell.tick(dt);
    render();
    raf = root.ownerDocument.defaultView?.requestAnimationFrame(frame) ?? 0;
  }

  const onKey = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (shell.pressKey(e.key)) {
      e.preventDefault();
      render();
    }
  };
  const onVisibility = (): void => {
    if (doc.hidden) shell.pause();
    else shell.resume();
  };
  doc.addEventListener("keydown", onKey);
  doc.addEventListener("visibilitychange", onVisibility);
  raf = root.ownerDocument.defaultView?.requestAnimationFrame(frame) ?? 0;

  return {
    root: wrap,
    setTextScale(n: number) {
      scale = Math.min(2, Math.max(0.75, n));
      wrap.style.setProperty("--shell-scale", String(scale));
    },
    render,
    destroy() {
      if (raf) root.ownerDocument.defaultView?.cancelAnimationFrame(raf);
      doc.removeEventListener("keydown", onKey);
      doc.removeEventListener("visibilitychange", onVisibility);
      wrap.remove();
      style.remove();
    },
  };
}
