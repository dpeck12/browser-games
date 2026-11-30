import { RunBreaks, createPortal } from "@bg/portal";
import { audio, cue, music } from "./sfx";
import { isFrozen, playTarget, togglePause } from "./flow";
import { LEVELS, levelAt, rateRun } from "./levels";
import { Renderer } from "./render";
import { STEP, WobbleSim } from "./sim";
import { installTestHook, noteScreen } from "./test-hook";
import { applyUiTheme, loadFonts } from "./ui-style";

type Screen = "title" | "select" | "playing" | "paused" | "crashed" | "result";

const SAVE_KEY = "wobble-wheels-stars-v1";
const HINT_SECONDS = 5;
const CRASH_PAUSE = 0.9;

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} missing`);
  return el as T;
};

installTestHook();
// Theme the HTML menus and HUD, and load the theme fonts before anything is shown.
applyUiTheme();
await loadFonts();

const appEl = $("app");
const renderer = new Renderer(appEl);

let screen: Screen = "title";
let level = 0;
let sim = new WobbleSim(levelAt(0));
let held = false;
let adPlaying = false;
let tabHidden = typeof document !== "undefined" && document.visibilityState === "hidden";
let acc = 0;
let lastFrame = performance.now();
let crashTimer = 0;
/** Best stars per level, saved on this device only. */
let bestStars: number[] = loadStars();

const portal = createPortal({
  onAdStart: () => {
    adPlaying = true;
    audio.setAdPlaying(true);
    held = false;
  },
  onAdEnd: () => {
    adPlaying = false;
    audio.setAdPlaying(false);
    lastFrame = performance.now();
    acc = 0;
  },
});
const breaks = new RunBreaks(portal);
void portal.init().then(() => portal.loadingFinished());

const muteBtn = $("mute");
const syncMute = (): void => {
  muteBtn.textContent = audio.muted ? "Sound off" : "Sound on";
  muteBtn.setAttribute("aria-pressed", String(audio.muted));
};
const toggleMute = (): void => {
  audio.toggleMute();
  syncMute();
};
muteBtn.addEventListener("click", toggleMute);
syncMute();
document.addEventListener("click", (e) => {
  if (e.target instanceof HTMLElement && e.target.closest("button") && e.target !== muteBtn) cue("tap");
});

// Menus ------------------------------------------------------------------

$("play").addEventListener("click", async () => {
  if (playTarget(bestStars) === "level") startLevel(0);
  else show("select");
});
$("select-back").addEventListener("click", () => show("title"));
$("pause").addEventListener("click", () => setPaused(togglePause(screen) === "paused"));
$("pause-resume").addEventListener("click", () => setPaused(false));
// Home leaves the run for the course list. The portal was told gameplay stopped when the run paused.
$("pause-home").addEventListener("click", () => show("select"));
$("result-next").addEventListener("click", async () => {
  // A break comes before at most every second run. After an ad, land on the course list for a fresh tap.
  if (await breaks.beforeNextRun()) {
    show("select");
    return;
  }
  if (level + 1 < LEVELS.length) {
    startLevel(level + 1);
  } else {
    show("select");
  }
});
$("result-replay").addEventListener("click", async () => {
  if (await breaks.beforeNextRun()) {
    show("select");
    return;
  }
  startLevel(level);
});
$("result-menu").addEventListener("click", () => show("select"));

function buildLevelButtons(): void {
  const list = $("levels");
  list.innerHTML = "";
  LEVELS.forEach((lv, i) => {
    const unlocked = i === 0 || (bestStars[i - 1] ?? 0) > 0;
    const btn = document.createElement("button");
    btn.className = "level";
    btn.disabled = !unlocked;
    const stars = bestStars[i] ?? 0;
    const label = document.createElement("span");
    label.textContent = `${i + 1}. ${lv.name}`;
    const starText = document.createElement("span");
    starText.className = "stars";
    starText.textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    btn.append(label, starText);
    btn.addEventListener("click", () => startLevel(i));
    list.appendChild(btn);
  });
}

function show(next: Screen): void {
  screen = next;
  noteScreen(next);
  $("title").classList.toggle("hidden", next !== "title");
  $("select").classList.toggle("hidden", next !== "select");
  $("result").classList.toggle("hidden", next !== "result");
  $("pause-panel").classList.toggle("hidden", next !== "paused");
  const inRun = next === "playing" || next === "crashed" || next === "paused";
  $("hud").classList.toggle("hidden", !inRun);
  $("hint").classList.toggle("hidden", !inRun);
  $("pause").classList.toggle("hidden", !inRun || next === "paused");
  $("toast").classList.toggle("hidden", !(next === "crashed"));
  if (next === "select") buildLevelButtons();
  if (next === "paused") $("pause-level").textContent = $("hud-level").textContent;
  if (next === "playing") {
    $("hud-level").textContent = `${level + 1}. ${levelAt(level).name}`;
  }
}

/** Pause or resume the run in progress. No ad on either, and a resume carries on exactly where the run was. */
function setPaused(on: boolean): void {
  if (on) {
    if (togglePause(screen) !== "paused") return;
    held = false;
    show("paused");
    portal.gameplayStop();
  } else {
    if (screen !== "paused") return;
    held = false;
    acc = 0;
    lastFrame = performance.now();
    show("playing");
    if (!adPlaying && !tabHidden) portal.gameplayStart();
  }
}

// Running a level ----------------------------------------------------------

function startLevel(index: number): void {
  level = index;
  sim = new WobbleSim(levelAt(level));
  renderer.setLevel(levelAt(level));
  renderer.snapCamera(sim);
  acc = 0;
  show("playing");
  portal.gameplayStart();
  hintTimer = HINT_SECONDS;
  cue("start");
}

let hintTimer = 0;

function onCrash(): void {
  show("crashed");
  portal.gameplayStop();
  crashTimer = CRASH_PAUSE;
  cue("crash");
  $("toast").textContent = "Crash!";
}

function onFinish(): void {
  const lv = levelAt(level);
  const result = rateRun(lv, sim.finished, sim.time, sim.flips);
  bestStars[level] = Math.max(bestStars[level] ?? 0, result.stars);
  saveStars(bestStars);
  portal.gameplayStop();
  breaks.runEnded();
  cue("finish");

  const lines = [`Time ${sim.time.toFixed(1)} s (par ${lv.par} s) ${result.timeStar ? "✓" : "✗"}`];
  lines.push(`Flips ${sim.flips} (target ${lv.flipTarget}) ${result.stuntStar ? "✓" : "✗"}`);
  $("result-title").textContent = result.stars === 3 ? "Perfect!" : "Finish!";
  $("result-stars").textContent = "★".repeat(result.stars) + "☆".repeat(3 - result.stars);
  $("result-detail").textContent = lines.join("\n");
  $("result-next").textContent = level + 1 < LEVELS.length ? "Next course" : "Course list";
  show("result");
}

// Input --------------------------------------------------------------------

function isUi(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest("button, .panel") !== null;
}

window.addEventListener("pointerdown", (e) => {
  if (isUi(e.target)) return;
  held = true;
});
window.addEventListener("pointerup", () => (held = false));
window.addEventListener("pointercancel", () => (held = false));
window.addEventListener("blur", () => (held = false));
document.addEventListener("visibilitychange", () => {
  tabHidden = document.visibilityState === "hidden";
  held = false;
  lastFrame = performance.now();
  acc = 0;
  // A hidden tab opens the pause panel; coming back never resumes by itself.
  if (screen === "playing" && tabHidden) setPaused(true);
});
window.addEventListener("keydown", (e) => {
  if (e.code === "KeyM" && !e.repeat) toggleMute();
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) setPaused(togglePause(screen) === "paused");
  if (e.code === "Space" && !e.repeat) held = screen === "playing";
});
window.addEventListener("keyup", (e) => {
  if (e.code === "Space") held = false;
});

// Loop ---------------------------------------------------------------------

function frame(now: number): void {
  music.update(screen === "playing" && !isFrozen(adPlaying, tabHidden));
  const dt = Math.min((now - lastFrame) / 1000, 0.1);
  lastFrame = now;

  if (screen === "playing" && !isFrozen(adPlaying, tabHidden)) {
    acc += dt;
    while (acc >= STEP && screen === "playing") {
      sim.step({ held });
      acc -= STEP;
      if (sim.crashed) onCrash();
      else if (sim.finished) onFinish();
    }
    hintTimer = Math.max(0, hintTimer - dt);
    $("hint").style.opacity = hintTimer > 0 ? "1" : "0";
  }

  if (screen === "crashed" && !isFrozen(adPlaying, tabHidden)) {
    crashTimer -= dt;
    if (crashTimer <= 0) startLevel(level);
  }

  if (screen === "playing" || screen === "crashed") {
    $("hud-time").textContent = `${sim.time.toFixed(1)} s`;
    $("hud-flips").textContent = `Flips ${sim.flips}`;
  }

  renderer.sync(sim);
  renderer.render();
  requestAnimationFrame(frame);
}

// Saves --------------------------------------------------------------------

function loadStars(): number[] {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : null;
    if (Array.isArray(parsed)) return LEVELS.map((_, i) => Number(parsed[i]) || 0);
  } catch {
    // Private windows and blocked storage: play on with no saved stars.
  }
  return LEVELS.map(() => 0);
}

function saveStars(stars: number[]): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(stars));
  } catch {
    // Storage unavailable: stars last for this visit only.
  }
}

show("title");
requestAnimationFrame((t) => {
  lastFrame = t;
  requestAnimationFrame(frame);
});
