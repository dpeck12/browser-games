import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import { theme } from "./theme";
import type { AutopilotAction } from "./sim/player";
import type { Farm } from "./sim/farm";

// Sprout Empire. Plan: docs/plan-itch-third-set.md
// Portals: itch.io first; others after the itch.io page is live.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "sprout-empire", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape" });
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("harvest", "./sfx/harvest.ogg");
void audio.loadSample("buy", "./sfx/buy.ogg");
void audio.loadSample("nobuy", "./sfx/nobuy.ogg");
void audio.loadSample("festival", "./sfx/festival.ogg");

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

// Dev-only URL option (stripped from production builds): ?autopilot plays the farm for you.
let autopilot: ((f: Farm) => AutopilotAction) | undefined;
if (import.meta.env.DEV && new URLSearchParams(location.search).has("autopilot")) {
  const { autopilotAction } = await import("./sim/player");
  autopilot = autopilotAction;
}

await portal.init();
// Some portals save through their own SDK. Must happen before the scene reads its save.
game.useSaveBackend(portal.saveBackend());
await game.start();
await loadThemeFonts(theme);
const scene = new PlayScene(game, portal, audio, autopilot);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
