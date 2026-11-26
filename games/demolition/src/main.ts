import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import { theme } from "./theme";

const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev only: ?level=7 jumps straight to a level (1-based).
let startLevel: number | undefined;
if (import.meta.env.DEV) {
  const level = new URLSearchParams(location.search).get("level");
  if (level) startLevel = Number(level) - 1;
}

const game = new Game({ id: "topple-crew", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape", actionKeys: [] });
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
const scene = new PlayScene(game, portal, audio, startLevel);
await game.scenes.switchTo(scene);
await portalReady;
portal.loadingFinished();
scene.markReady();
