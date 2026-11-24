import { Game, PlaceholderScene } from "@bg/core";
import { createPortal } from "@bg/portal";

// Working title: "Floppy Knights". See docs/games/ for the plan.
const parent = document.getElementById("app");
if (!parent) throw new Error("#app element missing");

const game = new Game({ id: "ragdoll-duel", parent });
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
      title: "Floppy Knights",
      tagline: "Wobbly one-on-one duels against rivals that learned to fight.",
      accent: "#ff6b4a",
    },
    () => portal.gameplayStart(),
  ),
);
portal.loadingFinished();
