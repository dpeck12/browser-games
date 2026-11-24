import { Game, PlaceholderScene } from "@bg/core";
import { createPortal } from "@bg/portal";

// Working title: "Isle Rivals". See docs/games/ for the plan.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "territory", parent });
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
      title: "Isle Rivals",
      tagline: "Send your troops across the islands. Outsmart rulers who adapt.",
      accent: "#5bd16a",
    },
    () => portal.gameplayStart(),
  ),
);
portal.loadingFinished();
