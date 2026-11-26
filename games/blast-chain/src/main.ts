import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import { theme } from "./theme";

// Working title: "Blast Chain" (check it on itch.io search before the page goes up). Plan: docs/games/blast-chain.md
// Portals: itch.io first; others after the itch.io page is live.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "blast-chain", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape" });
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

// Dev-only: window.__blastSolve() plays the solver's answer for the board on screen.
if (import.meta.env.DEV) {
  (window as unknown as { __blastSolve: () => void }).__blastSolve = () => scene.devSolve();
}
