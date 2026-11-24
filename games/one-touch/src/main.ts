import { Game, PlaceholderScene } from "@bg/core";
import { createPortal } from "@bg/portal";

// Working title: "Gust". See docs/games/ for the plan.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "one-touch", parent });
const portal = createPortal({
  onAdStart: () => (game.paused = true),
  onAdEnd: () => (game.paused = false),
});

await portal.init();
await game.start();
await game.scenes.switchTo(
  new PlaceholderScene(
    game,
    {
      title: "Gust",
      tagline: "Hold to rise, let go to fall. Ride the wind through the gaps.",
      accent: "#4ad0ff",
    },
    () => portal.gameplayStart(),
  ),
);
portal.loadingFinished();
