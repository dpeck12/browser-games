import { GuardedPortal, type PortalDriver } from "./guarded";
import { LocalDriver } from "./local";
import { PokiDriver } from "./poki";
import type { AdHooks } from "./types";

export type { Portal, AdHooks } from "./types";
export { GuardedPortal, type PortalDriver } from "./guarded";
export { LocalDriver } from "./local";
export { PokiDriver } from "./poki";

export type PortalName = "local" | "poki";

/**
 * Pick the portal for this build from the VITE_PORTAL env var
 * (`VITE_PORTAL=poki npm run build`). Defaults to the local stub.
 */
export function createPortal(hooks: AdHooks, name?: string): GuardedPortal {
  const chosen = (name ?? import.meta.env?.VITE_PORTAL ?? "local") as PortalName;
  const driver: PortalDriver = chosen === "poki" ? new PokiDriver() : new LocalDriver();
  return new GuardedPortal(driver, hooks);
}
