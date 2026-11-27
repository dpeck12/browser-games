import type { CrazyGamesSDK } from "./crazygames";
import type { GamePixSDK } from "./gamepix";
import type { Y8AdCall, Y8SDK } from "./y8";

/**
 * Test doubles for the CrazyGames, Poki, GamePix and Y8 SDK surfaces (issue #203).
 * Each fake is driven by a `Script` that says what the next ad does:
 *
 *   - "success"  the ad starts, plays and finishes (reward earned)
 *   - "skipped"  the ad starts and the player dismisses it (no reward)
 *   - "error"    the SDK reports an error and no ad starts
 *   - "never"    the SDK starts the ad, then never calls back (a silent SDK)
 *   - "no-fill"  the SDK has no ad to show; the break ends at once
 *
 * "Tab hidden during an ad" is a test concern, not an SDK one: the test fires
 * `visibilitychange` while a "never" or slow ad is open and checks the game
 * stays paused and muted until the ad ends. See sdk-fakes.test.ts.
 */
export type AdOutcome = "success" | "skipped" | "error" | "never" | "no-fill";

export interface Control {
  /** What the next ad does. Mutate between breaks. */
  outcome: AdOutcome;
  /** Calls the SDK saw, in order, e.g. ["gameplayStart", "ad:midgame"]. */
  calls: string[];
}

export function control(outcome: AdOutcome = "success"): Control {
  return { outcome, calls: [] };
}

/** A fake window.CrazyGames.SDK. */
export function fakeCrazyGames(c: Control, environment: CrazyGamesSDK["environment"] = "crazygames"): CrazyGamesSDK {
  let muteListener: ((s: { muteAudio: boolean }) => void) | null = null;
  const sdk: CrazyGamesSDK = {
    environment,
    init: async () => {
      c.calls.push("init");
    },
    game: {
      loadingStart: () => c.calls.push("loadingStart"),
      loadingStop: () => c.calls.push("loadingStop"),
      gameplayStart: () => c.calls.push("gameplayStart"),
      gameplayStop: () => c.calls.push("gameplayStop"),
      happytime: () => c.calls.push("happytime"),
      settings: { muteAudio: false },
      addSettingsChangeListener: (fn) => {
        muteListener = fn;
      },
    },
    ad: {
      requestAd(type, cb) {
        c.calls.push(`ad:${type}`);
        switch (c.outcome) {
          case "success":
            cb.adStarted();
            cb.adFinished();
            break;
          case "skipped":
            // CrazyGames has no skip event; a dismissed ad ends in adError.
            cb.adStarted();
            cb.adError({ code: "other", message: "dismissed" });
            break;
          case "error":
            cb.adError({ code: "adCooldown", message: "cooldown" });
            break;
          case "never":
            cb.adStarted();
            break;
          case "no-fill":
            cb.adError({ code: "unfilled", message: "no fill" });
            break;
        }
      },
    },
    data: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
  };
  // Lets a test flip the portal's own mute switch.
  (sdk as unknown as { setMute(m: boolean): void }).setMute = (m) => {
    sdk.game.settings.muteAudio = m;
    muteListener?.({ muteAudio: m });
  };
  return sdk;
}

/** A fake window.PokiSDK. */
export function fakePoki(c: Control) {
  return {
    init: async () => {
      c.calls.push("init");
    },
    gameLoadingFinished: () => c.calls.push("gameLoadingFinished"),
    gameplayStart: () => c.calls.push("gameplayStart"),
    gameplayStop: () => c.calls.push("gameplayStop"),
    async commercialBreak(onStart?: () => void): Promise<void> {
      c.calls.push("ad:commercial");
      if (c.outcome === "success" || c.outcome === "skipped") onStart?.();
      if (c.outcome === "never") {
        onStart?.();
        return new Promise<void>(() => {});
      }
    },
    async rewardedBreak(onStart?: () => void): Promise<boolean> {
      c.calls.push("ad:rewarded");
      if (c.outcome === "never") {
        onStart?.();
        return new Promise<boolean>(() => {});
      }
      if (c.outcome === "success") {
        onStart?.();
        return true;
      }
      if (c.outcome === "skipped") onStart?.();
      return false;
    },
  };
}

/** A fake window.GamePix. GamePix pauses the game itself, so `pause` fires before the ad promise settles. */
export function fakeGamePix(c: Control): GamePixSDK {
  const handlers: Record<string, () => void> = {};
  const run = async (kind: string): Promise<{ success: boolean }> => {
    c.calls.push(`ad:${kind}`);
    switch (c.outcome) {
      case "success":
        handlers.pause?.();
        return { success: true };
      case "skipped":
        handlers.pause?.();
        return { success: false };
      case "error":
        throw new Error("ad failed");
      case "never":
        handlers.pause?.();
        return new Promise<{ success: boolean }>(() => {});
      case "no-fill":
        return { success: false };
    }
  };
  return {
    lifecycle: {
      loading: () => {},
      loaded: async () => {
        c.calls.push("loaded");
        return {};
      },
      gameStart: () => {
        c.calls.push("gameStart");
        return true;
      },
    },
    events: {
      on(event, callback) {
        handlers[event] = callback;
        return undefined;
      },
    },
    ads: { interstitial: () => run("interstitial"), reward: () => run("reward") },
  };
}

/** A fake window.y8 (minimal SDK 2.0). */
export function fakeY8(c: Control): { sdk(): Y8SDK; emitReadyEvent(): void } {
  const sdk: Y8SDK = {
    init: () => {
      c.calls.push("init");
    },
    async showAd(call: Y8AdCall) {
      c.calls.push(`ad:${call.type}`);
      switch (c.outcome) {
        case "success":
          call.beforeAd?.();
          call.adViewed?.();
          call.afterAd?.();
          call.adBreakDone?.({ breakStatus: "viewed" });
          return;
        case "skipped":
          call.beforeAd?.();
          call.adDismissed?.();
          call.afterAd?.();
          call.adBreakDone?.({ breakStatus: "dismissed" });
          return;
        case "error":
          throw new Error("ad failed");
        case "never":
          call.beforeAd?.();
          return new Promise<void>(() => {});
        case "no-fill":
          call.adBreakDone?.({ breakStatus: "noAdPreloaded" });
          return;
      }
    },
  };
  return {
    sdk: () => sdk,
    emitReadyEvent: () => {
      // The driver waits for this window event; the test environment dispatches it.
      (globalThis as unknown as { window: EventTarget }).window.dispatchEvent(new Event("y8sdk.ready"));
    },
  };
}
