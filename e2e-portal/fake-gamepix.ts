import type { BrowserContext, Page } from "@playwright/test";

/**
 * A stand-in for the GamePix SDK (https://integration.gamepix.com/sdk/v3/gamepix.sdk.js), served to the page by
 * Playwright instead of the real one. It has the same surface as `GamePixSDK` in packages/portal/src/gamepix.ts:
 * lifecycle.loading/loaded/gameStart, events.on("pause" | "resume"), ads.interstitial()/reward().
 *
 * `ad` says what the next ad does:
 *   success   pause event, 400 ms, resume event, { success: true }
 *   no-fill   same, but { success: false }
 *   error     no pause event, { success: false } at once
 *   never     pause event and then silence (a stuck SDK)
 * `missing` serves nothing, so the page sees a failed script load (an ad blocker, a network drop).
 *
 * Every SDK call is recorded in `window.__gpCalls` of the frame that loaded it, in order.
 */
export type AdMode = "success" | "no-fill" | "error" | "never";

export const GAMEPIX_SDK_URL = "https://integration.gamepix.com/sdk/v3/gamepix.sdk.js";

export function fakeGamePixSource(ad: AdMode): string {
  return `(function () {
  var mode = ${JSON.stringify(ad)};
  var calls = (window.__gpCalls = []);
  var listeners = { pause: [], resume: [] };
  function run(kind) {
    return new Promise(function (resolve) {
      calls.push("ad:" + kind);
      if (mode === "error") { resolve({ success: false, message: "fake error" }); return; }
      window.__gpAdOpen = true;
      listeners.pause.forEach(function (f) { f(); });
      if (mode === "never") return;
      setTimeout(function () {
        window.__gpAdOpen = false;
        listeners.resume.forEach(function (f) { f(); });
        resolve({ success: mode === "success" });
      }, 400);
    });
  }
  window.GamePix = {
    lifecycle: {
      loading: function (p) { calls.push("loading"); },
      loaded: function () { calls.push("loaded"); return Promise.resolve(); },
      gameStart: function () { calls.push("gameStart"); return true; }
    },
    events: { on: function (e, cb) { if (listeners[e]) listeners[e].push(cb); calls.push("on:" + e); return function () {}; } },
    ads: { interstitial: function () { return run("interstitial"); }, reward: function () { return run("reward"); } }
  };
})();
`;
}

export interface Network {
  /** Hosts other than the local server that the game asked for (and were refused). The SDK host is not listed. */
  external: string[];
}

/**
 * Routes the SDK URL to the fake (or fails it), and refuses every other request that leaves the local server,
 * recording it. A portal build must be self-contained, so a font or script fetched from a CDN is a finding.
 */
export async function installNetwork(context: BrowserContext, ad: AdMode | "missing"): Promise<Network> {
  const net: Network = { external: [] };
  await context.route(
    (url) => url.hostname !== "127.0.0.1",
    (route) => {
      const url = route.request().url();
      if (url === GAMEPIX_SDK_URL) {
        if (ad === "missing") return route.abort("failed");
        return route.fulfill({ status: 200, contentType: "text/javascript", body: fakeGamePixSource(ad) });
      }
      net.external.push(url);
      return route.abort("failed");
    },
  );
  return net;
}

export async function sdkCalls(page: Page): Promise<string[]> {
  const frame = page.frame({ url: /\/game\// });
  if (!frame) return [];
  return frame.evaluate(() => (window as unknown as { __gpCalls?: string[] }).__gpCalls ?? []);
}
