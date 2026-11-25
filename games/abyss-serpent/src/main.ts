import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { PlayScene } from "./play";
import { theme } from "./theme";
import type { Dir, SerpentState } from "./sim/serpent";

// Abyss Serpent. Plan: docs/plan-itch-third-set.md
// Portals: itch.io first; others after the itch.io page is live.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "abyss-serpent", parent, background: theme.colors.bg, fit: "expand", orientation: "landscape" });
const audio = new GameAudio(game.storage);
// Kenney Interface Sounds (CC0). Synth sounds are the fallback if a file fails to load.
void audio.loadSample("eat", "./sfx/eat.ogg");
void audio.loadSample("turn", "./sfx/turn.ogg");
void audio.loadSample("floor", "./sfx/floor.ogg");
void audio.loadSample("death", "./sfx/death.ogg");
void audio.loadSample("relic", "./sfx/relic.ogg");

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

// Dev-only URL option (stripped from production builds): ?autopilot lets the bot play and click through the menus.
let autopilot: ((s: SerpentState) => Dir | null) | undefined;
if (import.meta.env.DEV && new URLSearchParams(location.search).has("autopilot")) {
  const { chooseDir } = await import("./sim/bot");
  autopilot = chooseDir;
}

await loadThemeFonts(theme);
await portal.init();
// Point saves at the portal's backend before the scene reads them.
game.useSaveBackend(portal.saveBackend());
await game.start();
const scene = new PlayScene(game, portal, audio, autopilot);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
