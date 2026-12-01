import { CrazyGamesDriver } from "./crazygames";
import { GameDistributionDriver } from "./gamedistribution";
import { GameMonetizeDriver } from "./gamemonetize";
import { GuardedPortal, type PortalDriver } from "./guarded";
import { GamePixDriver } from "./gamepix";
import { ItchDriver } from "./itch";
import { LocalDriver } from "./local";
import { PlaygamaDriver } from "./playgama";
import { PokiDriver } from "./poki";
import { StaticHostDriver } from "./static-host";
import { Y8Driver } from "./y8";
import type { AdHooks } from "./types";

export type { Portal, AdHooks, SaveBackend, LeaderboardEntry } from "./types";
export { GuardedPortal, type PortalDriver } from "./guarded";
export { RunBreaks } from "./run-breaks";
export { LocalDriver } from "./local";
export { PokiDriver } from "./poki";
export { CrazyGamesDriver } from "./crazygames";
export { GameDistributionDriver } from "./gamedistribution";
export { ItchDriver } from "./itch";
export { Y8Driver } from "./y8";
export { GameMonetizeDriver } from "./gamemonetize";
export { GamePixDriver } from "./gamepix";
export { PlaygamaDriver } from "./playgama";
export { StaticHostDriver } from "./static-host";

export type PortalName = "local" | "poki" | "crazygames" | "gamedistribution" | "itch" | "y8" | "gamepix" | "gamemonetize" | "playgama" | "fifthdoor" | "rosebud";

/**
 * The portal for this build, from the VITE_PORTAL env var set by each game's
 * build mode (`npm run build:crazygames` reads `.env.crazygames`).
 *
 * Vite replaces `import.meta.env.VITE_PORTAL` with a constant, so the other
 * branches and their drivers are dropped from the bundle. That matters:
 * portals reject builds that reference other portals or outside domains, and
 * each driver carries its SDK's URL.
 */
export function createPortal(hooks: AdHooks, driver?: PortalDriver): GuardedPortal {
  return new GuardedPortal(driver ?? buildDriver(), hooks);
}

function buildDriver(): PortalDriver {
  const portal = import.meta.env.VITE_PORTAL;
  if (portal === "poki") return new PokiDriver();
  if (portal === "crazygames") return new CrazyGamesDriver();
  if (portal === "gamedistribution") return new GameDistributionDriver();
  if (portal === "itch") return new ItchDriver();
  if (portal === "y8") return new Y8Driver();
  if (portal === "gamemonetize") return new GameMonetizeDriver();
  if (portal === "gamepix") return new GamePixDriver();
  if (portal === "playgama") return new PlaygamaDriver();
  if (portal === "fifthdoor" || portal === "rosebud") return new StaticHostDriver(portal);
  return new LocalDriver();
}

/** Driver by name, for tests and tools. Not used by games, so it is tree-shaken out. */
export function driverFor(name: string): PortalDriver {
  switch (name as PortalName) {
    case "poki":
      return new PokiDriver();
    case "crazygames":
      return new CrazyGamesDriver();
    case "gamedistribution":
      return new GameDistributionDriver("");
    case "itch":
      return new ItchDriver();
    case "y8":
      return new Y8Driver("", "");
    case "gamemonetize":
      return new GameMonetizeDriver("");
    case "gamepix":
      return new GamePixDriver();
    case "playgama":
      return new PlaygamaDriver();
    case "fifthdoor":
    case "rosebud":
      return new StaticHostDriver(name);
    default:
      return new LocalDriver();
  }
}
