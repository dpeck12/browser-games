import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene, type Autopilot } from "./play";
import { theme } from "./theme";
import { solve } from "./sim/solver";
import type { Board } from "./sim/grid";

// Wet Paint. Plan: docs/plan-itch-third-set.md
// Portals: itch.io first; others after the itch.io page is live.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL option (stripped from production builds): ?autopilot walks each level with the solver's route.
const params = new URLSearchParams(location.search);

const game = new Game({ id: "wet-paint", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape" });
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("step", "./sfx/step.ogg");
void audio.loadSample("undo", "./sfx/undo.ogg");
void audio.loadSample("win", "./sfx/win.ogg");
void audio.loadSample("stuck", "./sfx/stuck.ogg");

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

let autopilot: Autopilot | undefined;
if (import.meta.env.DEV && params.has("autopilot")) {
  let board: Board | null = null;
  let route: number[] | null = null;
  autopilot = (s) => {
    if (s.board !== board) {
      board = s.board;
      route = solve(s.board);
    }
    return route ? (route[s.path.length] ?? null) : null;
  };
}

const portalReady = portal.init();
await game.start();
await loadThemeFonts(theme);
await portalReady;
// Save backend first, so the scene reads its save from the portal's storage.
game.useSaveBackend(portal.saveBackend());
const scene = new PlayScene(game, portal, audio, autopilot);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
