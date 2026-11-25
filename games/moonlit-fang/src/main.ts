import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene, type Autopilot } from "./play";
import { theme } from "./theme";

// Moonlit Fang. Plan: docs/plan-itch-third-set.md
// Portals: itch.io first; others after the itch.io page is live.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Dev-only URL option (stripped from production builds): ?autopilot flies the fang for you.
const params = new URLSearchParams(location.search);

const game = new Game({ id: "moonlit-fang", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape" });
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("hop", "./sfx/hop.ogg");
void audio.loadSample("drop", "./sfx/drop.ogg");
void audio.loadSample("moon", "./sfx/moon.ogg");
void audio.loadSample("over", "./sfx/over.ogg");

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
  const { autopilotAction } = await import("./sim/persona");
  autopilot = autopilotAction;
}

await portal.init();
// The scene reads its save in the constructor, so the portal's save backend must be in place first.
game.useSaveBackend(portal.saveBackend());
await game.start();
await loadThemeFonts(theme);
const scene = new PlayScene(game, portal, audio, autopilot);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
