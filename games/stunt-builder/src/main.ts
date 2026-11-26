import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { Rectangle } from "pixi.js";
import { PlayScene } from "./play";
import { theme } from "./theme";

const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev only: ?thumbnail renders the square store thumbnail; window.__thumbnail() returns it as a PNG data URL.
if (import.meta.env.DEV && new URLSearchParams(location.search).has("thumbnail")) {
  await startThumbnail(parent);
} else {
  await startGame(parent);
}

async function startGame(parent: HTMLElement): Promise<void> {
  await loadThemeFonts(theme);
  const game = new Game({
    id: "scrapyard-climb",
    parent,
    background: theme.colors.bg,
    fit: "expand",
    orientation: "landscape",
    // No action keys: `input.held` must mean a finger/mouse press only, so its
    // screen side picks gas or brake. Keys are read individually in PlayScene.
    // (Listing â†/A here made them count as a press on the right side = gas.)
    actionKeys: [],
  });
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
  const scene = new PlayScene(game, portal, audio);
  await game.scenes.switchTo(scene);
  await portalReady;
  portal.loadingFinished();
  scene.markReady();
}

async function startThumbnail(parent: HTMLElement): Promise<void> {
  const { ThumbnailScene, THUMB_SIZE } = await import("./thumbnail");
  parent.style.cssText = `width:${THUMB_SIZE}px;height:${THUMB_SIZE}px`;
  const thumb = new Game({ id: "scrapyard-thumb", parent, designWidth: THUMB_SIZE, designHeight: THUMB_SIZE, background: theme.colors.bg });
  await thumb.start();
  await thumb.scenes.switchTo(new ThumbnailScene(thumb));
  (window as unknown as { __thumbnail: () => Promise<string> }).__thumbnail = () =>
    thumb.app.renderer.extract.base64({
      target: thumb.app.stage,
      frame: new Rectangle(0, 0, THUMB_SIZE, THUMB_SIZE),
      resolution: 1,
    });
}

