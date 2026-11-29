import { loadThemeFonts } from "@bg/core/theme-helpers";
import { SafeStorage } from "@bg/core/storage";
import { RunBreaks, createPortal } from "@bg/portal";
import { createMeta } from "./meta";
import { ProgressStore } from "./progress";
import { FerryAudio } from "./sfx";
import { STORY } from "./sim/story";
import { installTestHook } from "./test-hook";
import { theme } from "./theme";
import { createApp, type App } from "./ui/app";
import { applyStyle } from "./ui/style";

// The Last Ferry. Design doc: docs/design-docs/last-ferry.md. A DOM page over a canvas, no game engine.
installTestHook();
applyStyle();

const ui = document.getElementById("ui");
const canvas = document.getElementById("bg");
if (!ui || !(canvas instanceof HTMLCanvasElement)) throw new Error("#ui or #bg missing");

const storage = new SafeStorage("last-ferry");
const audio = new FerryAudio(storage);

let app: App | null = null;
const portal = createPortal({
  onAdStart: () => app?.onAdStart(),
  onAdEnd: () => app?.onAdEnd(),
  onPortalMute: (muted: boolean) => audio.audio.setPortalMuted(muted),
});
const breaks = new RunBreaks(portal);

await Promise.all([portal.init(), loadThemeFonts(theme)]);
// Some portals save through their own SDK; localStorage elsewhere. Must happen before anything reads a save.
const backend = portal.saveBackend();
if (backend !== undefined) storage.useBackend(backend);

const reduceMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const store = new ProgressStore(storage, reduceMotion);
const meta = createMeta(storage, STORY);

app = createApp({ story: STORY, storage, meta, store, audio, portal, breaks, ui, canvas });
portal.loadingFinished();
