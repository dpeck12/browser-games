import { describe, expect, it } from "vitest";
import { GuardedPortal, type PortalDriver } from "./guarded";

const driver = (): PortalDriver => ({
  name: "fake",
  hasAds: true,
  init: async () => {},
  loadingFinished: () => {},
  gameplayStart: () => {},
  gameplayStop: () => {},
  commercialBreak: async (onStart) => onStart(),
  rewardedBreak: async (onStart) => {
    onStart();
    return true;
  },
});
const hooks = { onAdStart: () => {}, onAdEnd: () => {} };

describe("GuardedPortal.onGameplay", () => {
  it("reports one start and one stop per run, never twice in a row", () => {
    const p = new GuardedPortal(driver(), hooks);
    const seen: string[] = [];
    p.onGameplay((e) => seen.push(e));
    p.gameplayStop();
    p.gameplayStart();
    p.gameplayStart();
    p.gameplayStop();
    p.gameplayStop();
    expect(seen).toEqual(["start", "stop"]);
  });

  it("reports the stop that an ad forces", async () => {
    const p = new GuardedPortal(driver(), hooks);
    const seen: string[] = [];
    p.onGameplay((e) => seen.push(e));
    p.gameplayStart();
    await p.commercialBreak();
    expect(seen).toEqual(["start", "stop"]);
  });

  it("a listener that throws never reaches the game", () => {
    const p = new GuardedPortal(driver(), hooks);
    p.onGameplay(() => {
      throw new Error("boom");
    });
    expect(() => {
      p.gameplayStart();
      p.gameplayStop();
    }).not.toThrow();
  });
});
