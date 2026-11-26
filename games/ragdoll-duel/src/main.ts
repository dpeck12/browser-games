import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { Rectangle } from "pixi.js";
import { PlayScene, type PlayOptions } from "./play";
import { theme } from "./theme";

const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL options (stripped from production builds):
//   ?rival=2      start against rival 2 (1-based)
//   ?autoplay     your knight is driven by the hardest AI, to watch matches
//   ?thumbnail    render the square store thumbnail (?seed=N picks another moment);
//                 window.__thumbnail() returns it as a PNG data URL
const params = new URLSearchParams(location.search);

if (import.meta.env.DEV && params.has("thumbnail")) {
  await startThumbnail(parent);
} else {
  await startGame(parent);
}

async function startGame(parent: HTMLElement): Promise<void> {
  const options: PlayOptions = {};
  if (import.meta.env.DEV) {
    const rival = params.get("rival");
    if (rival) options.startRival = Number(rival) - 1;
    options.autoplay = params.has("autoplay");
  }

  const game = new Game({ id: "floppy-knights", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape" });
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
    onPortalMute: (muted: boolean) => audio.setPortalMuted(muted),
  });

  // Load the portal SDK in parallel; enable play once it's ready (see Gust).
  const portalReady = portal.init();
  await game.start();
  await loadThemeFonts(theme);
  const scene = new PlayScene(game, portal, audio, options);
  await game.scenes.switchTo(scene);
  await portalReady;
  portal.loadingFinished();
  scene.markReady();
}

async function startThumbnail(parent: HTMLElement): Promise<void> {
  const { ThumbnailScene, THUMB_SIZE } = await import("./thumbnail");
  parent.style.cssText = `width:${THUMB_SIZE}px;height:${THUMB_SIZE}px`;
  const thumb = new Game({ id: "floppy-knights-thumb", parent, background: theme.colors.bg, designWidth: THUMB_SIZE, designHeight: THUMB_SIZE });
  await thumb.start();
  await thumb.scenes.switchTo(new ThumbnailScene(thumb, Number(params.get("seed") ?? 3)));
  (window as unknown as { __thumbnail: () => Promise<string> }).__thumbnail = () =>
    thumb.app.renderer.extract.base64({
      target: thumb.app.stage,
      frame: new Rectangle(0, 0, THUMB_SIZE, THUMB_SIZE),
      resolution: 1,
    });
}

