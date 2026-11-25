import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import { theme } from "./theme";

// Perfect Drop. Plan: docs/plan-itch-third-set.md
// Portals: itch.io first; others after the itch.io page is live.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "perfect-drop", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape" });
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("drop", "./sfx/drop.ogg");
void audio.loadSample("perfect", "./sfx/perfect.ogg");
void audio.loadSample("miss", "./sfx/miss.ogg");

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
// Dev-only URL option (stripped from production builds): ?autopilot drops blocks for you.
let autopilot: ((s: import("./sim/stack").StackState) => boolean) | undefined;
if (import.meta.env.DEV && new URLSearchParams(location.search).has("autopilot")) {
  const { autopilotShouldDrop } = await import("./sim/persona");
  autopilot = autopilotShouldDrop;
}
await portalReady;
await loadThemeFonts(theme);
// Some portals save through their own SDK; localStorage elsewhere.
// Must happen before the scene reads saves.
game.useSaveBackend(portal.saveBackend());
const scene = new PlayScene(game, portal, audio, autopilot);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
