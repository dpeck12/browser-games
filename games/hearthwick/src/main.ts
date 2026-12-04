import { Game, GameAudio, loadThemeFonts } from "@bg/core";
import { createPortal } from "@bg/portal";
import { L, parseLayoutMode, resolveLayout, setLayout } from "./layout";
import { PlayScene } from "./play";
import { theme } from "./palette-theme";

// Hearthwick. Design doc: docs/design-docs/hearthwick.md. Portals: itch.io first; others after the itch.io page is live.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

// Layout (#318): landscape 1280x720 (wider on wide screens) or portrait 720 wide and 1280 to 1680 tall, chosen from the screen and live.
//   ?layout=landscape|portrait|auto   in the URL; auto follows rotation and resizes
//   VITE_HEARTHWICK_LAYOUT            what a build does with no URL option; unset is landscape for every build (see layout.ts)
// Landscape keeps the "turn your device sideways" screen on a phone held upright; portrait and auto do not need it.
const layoutMode = parseLayoutMode(new URLSearchParams(location.search).get("layout"), import.meta.env.VITE_HEARTHWICK_LAYOUT as string | undefined);
const game = new Game({
  id: "hearthwick",
  parent,
  background: theme.colors.bg,
  fit: "expand",
  orientation: layoutMode === "landscape" ? "landscape" : "any",
  designWidth: L.W,
  designHeight: L.H,
  // Called by Game before every fit with the canvas size: picks the layout for this screen shape, so the scene sees it in resize().
  designFor: (w, h) => {
    setLayout(resolveLayout(layoutMode, w, h));
    return { width: L.W, height: L.H };
  },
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

const portalReady = portal.init();
await game.start();
await loadThemeFonts(theme);
await portalReady;
// Some portals save through their own SDK; localStorage elsewhere. Must happen before the scene reads saves.
game.useSaveBackend(portal.saveBackend());
const scene = new PlayScene(game, portal, audio);
await game.scenes.switchTo(scene);
portal.loadingFinished();
scene.markReady();
