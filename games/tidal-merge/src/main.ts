import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import { theme } from "./theme";

// Working title: "Tidal Merge" (check it on itch.io search before the page goes up). Plan: docs/games/tidal-merge.md
// Portals: itch.io first; others after the itch.io page is live.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "tidal-merge", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape" });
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

const portalReady = portal.init();
await game.start();
await portalReady;
await loadThemeFonts(theme);
// Some portals save through their own SDK; localStorage elsewhere. Must happen before the scene reads saves.
game.useSaveBackend(portal.saveBackend());
const scene = new PlayScene(game, portal, audio);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();

// Dev-only: ?bot plays with the "aim" bot so a whole game can be watched or screenshotted.
if (import.meta.env.DEV && new URLSearchParams(location.search).has("bot")) scene.enableBot();
