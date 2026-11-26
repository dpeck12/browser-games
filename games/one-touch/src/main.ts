import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { Rectangle } from "pixi.js";
import { PlayScene } from "./play";
import type { Level } from "./sim/types";
import { theme } from "./theme";

const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options (stripped from production builds):
//   ?level=7     jump straight to a level (1-based)
//   ?autopilot   fly each level with the solver's winning path
//   ?thumbnail   render the square store thumbnail; window.__thumbnail() returns it as a PNG data URL
const params = new URLSearchParams(location.search);

if (import.meta.env.DEV && params.has("thumbnail")) {
  await startThumbnail(parent);
} else {
  await startGame(parent);
}

async function startGame(parent: HTMLElement): Promise<void> {
  const game = new Game({ id: "gust", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape" });
  const audio = new GameAudio(game.storage);
  const portal = createPortal({
    onAdStart: () => {
      game.paused = true;
      audio.setAdPlaying(true);
    },
    onAdEnd: () => {
      game.paused = false;
      audio.setAdPlaying(false);
    },
    // A portal can mute the game itself (CrazyGames, Poki); the audio must follow.
    onPortalMute: (muted: boolean) => audio.setPortalMuted(muted),
  });

  let startLevel: number | undefined;
  let autopilot: ((level: Level) => boolean[]) | undefined;
  if (import.meta.env.DEV) {
    const level = params.get("level");
    if (level) startLevel = Number(level) - 1;
    if (params.has("autopilot")) {
      const { solve } = await import("./sim/solver");
      autopilot = (lv) => solve(lv).path;
    }
  }

  // Load the portal SDK (and its ad scripts) in parallel with the game, so the
  // game is on screen as soon as our own files arrive. Play is enabled once the
  // SDK is ready, because gameplay events must follow loadingFinished.
  const portalReady = portal.init();
  await game.start();
  await loadThemeFonts(theme);
  const scene = new PlayScene(game, portal, audio, startLevel, autopilot);
  await game.scenes.switchTo(scene);
  await portalReady;
  portal.loadingFinished();
  scene.markReady();
}

async function startThumbnail(parent: HTMLElement): Promise<void> {
  const { ThumbnailScene, THUMB_SIZE } = await import("./thumbnail");
  parent.style.cssText = `width:${THUMB_SIZE}px;height:${THUMB_SIZE}px`;
  const thumb = new Game({ id: "gust-thumb", parent, designWidth: THUMB_SIZE, designHeight: THUMB_SIZE });
  await thumb.start();
  await thumb.scenes.switchTo(new ThumbnailScene(thumb));
  (window as unknown as { __thumbnail: () => Promise<string> }).__thumbnail = () =>
    thumb.app.renderer.extract.base64({
      target: thumb.app.stage,
      frame: new Rectangle(0, 0, THUMB_SIZE, THUMB_SIZE),
      resolution: 1,
    });
}
