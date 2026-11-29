/**
 * The page: title, a crossing (stage, trust, text and choices), pause, ending, journal and settings. All rules live
 * in `sim/story.ts`, `meta.ts` and `progress.ts`; the text reveal, timer and choice locking live in the shared
 * text shell (`@bg/core/shell`). This file turns them into elements and wires the shared parts every shell must
 * keep: pause with Resume and Home, mute, RunBreaks for ads, the portal hooks and a save that survives bad storage.
 */
import { TextShell, mountTextShell, sessionSummary, type MountedTextShell } from "@bg/core/shell";
import type { Meta } from "@bg/core/meta";
import { Rng } from "@bg/core/rng";
import type { SafeStorage } from "@bg/core/storage";
import type { Portal, RunBreaks } from "@bg/portal";
import { PASSENGERS, PASSENGER_INFO, TRUST_MAX, OIL_START, type PassengerId, type Story } from "../data/types";
import { collectNote, endingId, recordCrossing, shareText, type CrossingResult } from "../meta";
import { MAX_BANKED_OIL, TEXT_SCALES, bankOil, markSeen, roadsNotTaken, takeBankedOil, type ProgressStore } from "../progress";
import type { FerryAudio } from "../sfx";
import {
  END_SCENE,
  canLook,
  choiceViews,
  choose,
  dailySetup,
  hasLook,
  look,
  newCrossing,
  sceneOf,
  type ChoiceView,
  type CrossingState,
} from "../sim/story";
import { noteFrame, noteScreen, setBot } from "../test-hook";
import { drawPage, type StageRect } from "./art";

type Screen = "title" | "play" | "paused" | "ending" | "journal" | "settings";
type Phase = "scene" | "reaction" | "act";

export interface AppDeps {
  story: Story;
  storage: SafeStorage;
  meta: Meta;
  store: ProgressStore;
  audio: FerryAudio;
  portal: Pick<Portal, "gameplayStart" | "gameplayStop">;
  breaks: Pick<RunBreaks, "beforeNextRun" | "runEnded">;
  ui: HTMLElement;
  canvas: HTMLCanvasElement;
}

export interface App {
  onAdStart(): void;
  onAdEnd(): void;
}

const ACT_TITLES: Record<number, string> = { 1: "Boarding", 2: "Mid-river", 3: "The far bank" };
const RUSH_SECONDS = 8;

type Props = { id?: string; class?: string; text?: string; type?: string };
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.id) e.id = props.id;
  if (props.class) e.className = props.class;
  if (props.text !== undefined) e.textContent = props.text;
  if (props.type && e instanceof HTMLButtonElement) e.type = "button";
  e.append(...kids);
  return e;
}
const button = (text: string, cls = "", id?: string): HTMLButtonElement => {
  const b = el("button", { text, class: cls, id });
  b.type = "button";
  return b;
};

export function createApp(d: AppDeps): App {
  const { story, meta, store, audio, portal, breaks, ui, canvas } = d;
  const progress = () => store.progress;

  let screen: Screen = "title";
  let phase: Phase = "scene";
  let cur: CrossingState = newCrossing(story);
  let lookExtra = "";
  let lastAct = 1;
  let userPaused = false;
  let adPaused = false;
  let flare = 0;
  let result: CrossingResult | null = null;
  let deltas: Partial<Record<PassengerId, number>> = {};
  let deltaTimer = 0;
  let busy = false;
  const botRng = new Rng(2430);

  // ---- Build the page ---------------------------------------------------------------------------------------
  const muteBtn = button("", "secondary", "mute");
  muteBtn.setAttribute("aria-label", "Sound");
  const syncMute = (): void => {
    muteBtn.textContent = audio.audio.muted ? "Sound off" : "Sound on";
    muteBtn.setAttribute("aria-pressed", String(audio.audio.muted));
  };
  muteBtn.addEventListener("click", () => {
    audio.audio.toggleMute();
    syncMute();
  });
  syncMute();
  document.body.append(muteBtn);

  // Title
  const titleScreen = el("div", { id: "title", class: "screen center" });
  const titleLines = el("p", { class: "muted" });
  const titleRoads = el("p", { class: "muted" });
  const titleWarn = el("p", { class: "muted" });
  const playBtn = button("Play", "wide");
  const newBtn = button("New crossing", "secondary");
  const dailyBtn = button("Daily crossing", "secondary");
  const journalBtn = button("Journal", "secondary");
  const settingsBtn = button("Settings", "secondary");
  titleScreen.append(
    el("div", { class: "card" }, el("h1", { text: "The Last Ferry" }), el("p", { class: "tagline", text: "Work the last night ferry across the river. Choose what to say, and how to spend the lamp oil." }), playBtn, el("div", { class: "row" }, newBtn, dailyBtn, journalBtn, settingsBtn), titleLines, titleRoads, titleWarn),
  );

  // Play
  const playScreen = el("div", { id: "play", class: "screen hidden" });
  const pauseBtn = button("Pause", "secondary", "pause");
  const lampBtn = button("", "secondary", "lamp");
  lampBtn.classList.add("hidden");
  const actLabel = el("span", { class: "pill", id: "act" });
  const oilLabel = el("span", { class: "pill", id: "oil" });
  const hud = el("div", { id: "hud" }, pauseBtn, actLabel, oilLabel, lampBtn);
  const stage = el("div", { id: "stage" });
  const trustRow = el("div", { id: "trust" });
  const hint = el("p", { id: "hint", class: "hidden" });
  const shellHost = el("div", { id: "shell-host" });
  shellHost.style.cssText = "display:flex;flex-direction:column;flex:1;min-height:0";
  const side = el("div", { id: "side" }, trustRow, hint, shellHost);
  playScreen.append(hud, stage, side);

  // Pause
  const pauseScreen = el("div", { id: "pause-screen", class: "screen center hidden" });
  pauseScreen.style.background = "rgba(0,0,0,0)";
  const resumeBtn = button("Resume", "wide");
  const restartBtn = button("Restart crossing", "secondary wide");
  const homeBtn = button("Home", "secondary wide");
  pauseScreen.append(el("div", { class: "card", id: "pause-card" }, el("h2", { text: "Paused" }), resumeBtn, restartBtn, homeBtn));
  pauseScreen.querySelector("#pause-card")?.setAttribute("role", "dialog");
  pauseScreen.querySelector("#pause-card")?.setAttribute("aria-label", "Paused");

  // Ending
  const endScreen = el("div", { id: "ending", class: "screen center hidden" });
  const endNumber = el("p", { class: "muted" });
  const endTitle = el("h2");
  const endText = el("p", { class: "left" });
  const endStats = el("p", { class: "muted" });
  const endLines = el("p", { class: "muted" });
  const sharePre = el("pre", { class: "share hidden" });
  const againBtn = button("Cross again", "wide");
  const endDailyBtn = button("Daily", "secondary");
  const endJournalBtn = button("Journal", "secondary");
  const shareBtn = button("Share result", "secondary");
  const endHomeBtn = button("Home", "secondary");
  endScreen.append(el("div", { class: "card wide" }, endNumber, endTitle, endText, endStats, endLines, sharePre, el("div", { class: "actions" }, againBtn, el("div", { class: "row" }, endDailyBtn, endJournalBtn, shareBtn, endHomeBtn))));

  // Journal
  const journalScreen = el("div", { id: "journal", class: "screen center hidden" });
  const journalBody = el("div");
  const journalBack = button("Back", "secondary");
  journalScreen.append(el("div", { class: "card wide" }, el("h2", { text: "Journal" }), journalBody, journalBack));

  // Settings
  const settingsScreen = el("div", { id: "settings", class: "screen center hidden" });
  const settingsBody = el("div", { class: "row" });
  const settingsBack = button("Back", "secondary");
  settingsScreen.append(el("div", { class: "card" }, el("h2", { text: "Settings" }), settingsBody, settingsBack));

  ui.append(titleScreen, playScreen, pauseScreen, endScreen, journalScreen, settingsScreen);

  // Keys: registered before the shell mounts, so a Continue that is ready is taken before the shell's own handler
  // (which completes unfinished text) runs on the same press.
  document.addEventListener("keydown", onKey);

  // ---- The text shell ---------------------------------------------------------------------------------------
  const shellOpts = {
    cps: 40,
    instant: progress().settings.instantText,
    timed: progress().settings.timed,
    onChoose: (sceneId: string, choiceId: string, how: "tap" | "key" | "timeout") => onChoose(sceneId, choiceId, how),
  };
  const shell = new TextShell(shellOpts);
  const mounted: MountedTextShell = mountTextShell(shellHost, shell, { textScale: progress().settings.textScale, timerLabel: "Time left" });

  // ---- Canvas -----------------------------------------------------------------------------------------------
  const ctx2d = canvas.getContext("2d");
  const t0 = performance.now();
  let lastDraw = 0;
  function draw(now: number): void {
    noteFrame();
    if (now - lastDraw >= 30 && ctx2d) {
      lastDraw = now;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cr = canvas.getBoundingClientRect();
      const w = cr.width;
      const h = cr.height;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      const motion = !progress().settings.reduceMotion;
      let rect: StageRect | null = null;
      let kind = sceneOf(story, cur)?.backdrop ?? "fog";
      let speaker: PassengerId | null = null;
      let oil = cur.oil;
      if (screen === "play" || screen === "paused") {
        const r = stage.getBoundingClientRect();
        rect = { x: r.x - cr.x, y: r.y - cr.y, w: r.width, h: r.height };
        const sc = sceneOf(story, cur);
        speaker = sc?.speaker && sc.speaker !== "narrator" ? sc.speaker : null;
      } else {
        // A framed picture behind the cards, with plain page colour at both edges.
        rect = { x: w * 0.04, y: h * 0.05, w: w * 0.92, h: h * 0.5 };
        kind = "bank";
        oil = OIL_START;
      }
      const flareLeft = Math.max(0, flare - now);
      drawPage(ctx2d, w, h, rect, { kind, oil, speaker, time: motion ? (now - t0) / 1000 : 0, flare: flareLeft / 1000 });
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  // ---- Screens ----------------------------------------------------------------------------------------------
  function show(next: Screen): void {
    screen = next;
    noteScreen(next);
    titleScreen.classList.toggle("hidden", next !== "title");
    playScreen.classList.toggle("hidden", next !== "play" && next !== "paused");
    pauseScreen.classList.toggle("hidden", next !== "paused");
    endScreen.classList.toggle("hidden", next !== "ending");
    journalScreen.classList.toggle("hidden", next !== "journal");
    settingsScreen.classList.toggle("hidden", next !== "settings");
    playScreen.inert = next === "paused";
    audio.music(next === "play");
    if (next === "title") refreshTitle();
  }

  function refreshTitle(): void {
    const saved = store.loadCrossing(story);
    playBtn.textContent = saved ? "Continue" : "Play";
    newBtn.classList.toggle("hidden", !saved);
    const s = sessionSummary(meta, { dailyName: "crossing" });
    titleLines.textContent = `${s.streakLine}\n${s.dailyLine}`;
    const r = roadsNotTaken(story, progress());
    titleRoads.textContent = r.left < r.total ? `Roads not taken: ${r.left} of ${r.total} choices` : "";
    titleWarn.textContent = d.storage.persistent ? "" : "Progress can't be saved in this browser";
    titleWarn.classList.toggle("hidden", d.storage.persistent);
  }

  // ---- A crossing -------------------------------------------------------------------------------------------
  function startCrossing(daily: boolean): void {
    store.clearCrossing();
    if (daily) {
      const seed = meta.daily().seed;
      const setup = dailySetup(seed);
      cur = newCrossing(story, { aboard: setup.aboard, oil: setup.oil, seed, daily: true });
    } else {
      const extra = takeBankedOil(progress());
      store.save();
      cur = newCrossing(story, { oil: OIL_START + extra });
    }
    store.saveCrossing(cur);
    enterCrossing();
  }

  function continueCrossing(): void {
    const saved = store.loadCrossing(story);
    if (!saved) return startCrossing(false);
    cur = saved;
    enterCrossing();
  }

  function enterCrossing(): void {
    userPaused = false;
    shell.resume();
    lookExtra = "";
    lastAct = sceneOf(story, cur)?.act ?? 1;
    show("play");
    portal.gameplayStart();
    showScene(false);
  }

  function nameOf(p: PassengerId): string {
    return PASSENGER_INFO[p].name;
  }

  function labelFor(v: ChoiceView): string {
    if (v.oil > 0) return v.disabled && v.reason === "oil" ? `${v.label} (no oil)` : `${v.label} (burns ${v.oil} oil)`;
    return v.label;
  }

  function showScene(instant: boolean): void {
    const scene = sceneOf(story, cur);
    if (!scene) return;
    phase = "scene";
    shellOpts.instant = instant || progress().settings.instantText;
    shellOpts.timed = progress().settings.timed;
    const views = choiceViews(story, cur);
    const text = scene.text + (lookExtra ? `\n\n${lookExtra}` : "");
    shell.showScene({
      id: scene.id,
      speaker: scene.speaker && scene.speaker !== "narrator" ? nameOf(scene.speaker) : undefined,
      text,
      choices: views.map((v) => ({ id: v.id, label: labelFor(v), destructive: v.destructive, disabled: v.disabled })),
      timedSeconds: scene.rush ? RUSH_SECONDS : undefined,
      defaultChoiceId: scene.defaultChoice,
    });
    updateHud();
    showHint(scene.id, !!scene.rush);
    const canL = hasLook(story, cur) && !cur.looked;
    lampBtn.classList.toggle("hidden", !canL);
    lampBtn.disabled = !canLook(story, cur);
    lampBtn.textContent = canLook(story, cur) ? "Look closer (-1 oil)" : "Look closer (no oil)";
    store.saveCrossing(cur);
  }

  function showHint(sceneId: string, rush: boolean): void {
    let text = "";
    if (sceneId === "dock" && store.showHint("choose")) text = "Tap a choice, or press 1 to 3.";
    else if ((sceneId === "lamp" || sceneId === "lamp_alt") && store.showHint("lamp")) text = `Spend oil to look closer. You have ${cur.oil}.`;
    else if (rush && store.showHint("rush")) text = "Tap to choose before the bar runs out, or say nothing.";
    hint.textContent = text;
    hint.classList.toggle("hidden", text === "");
  }

  function showReaction(scene: string, text: string): void {
    phase = "reaction";
    hint.classList.add("hidden");
    lampBtn.classList.add("hidden");
    shellOpts.instant = progress().settings.instantText;
    shell.showScene({ id: `${scene}~r`, text, choices: [{ id: "next", label: "Continue" }] });
  }

  function showAct(n: number): void {
    phase = "act";
    audio.cue("bell");
    shellOpts.instant = true;
    shell.showScene({ id: `act-${n}`, text: `Act ${n}\n${ACT_TITLES[n] ?? ""}`, choices: [{ id: "next", label: "Continue" }] });
    shellOpts.instant = progress().settings.instantText;
  }

  function updateHud(): void {
    const scene = sceneOf(story, cur);
    actLabel.textContent = `Act ${scene?.act ?? lastAct}`;
    oilLabel.textContent = `Oil ${cur.oil}`;
    const speaking = scene?.speaker && scene.speaker !== "narrator" ? scene.speaker : null;
    trustRow.replaceChildren(
      ...PASSENGERS.filter((p) => cur.aboard.includes(p)).map((p) => {
        const who = el("span", { class: `who${speaking === p ? " speaking" : ""}` }, el("span", { class: "name", text: `${nameOf(p)} ${cur.trust[p]}` }));
        const bar = el("span", { class: "bar" }, el("i"));
        (bar.firstElementChild as HTMLElement).style.width = `${(cur.trust[p] / TRUST_MAX) * 100}%`;
        who.append(bar);
        const dl = deltas[p];
        if (dl) who.append(el("span", { class: "delta", text: dl > 0 ? `+${dl}` : `${dl}` }));
        return who;
      }),
    );
  }

  function flashDeltas(): void {
    window.clearTimeout(deltaTimer);
    deltaTimer = window.setTimeout(() => {
      deltas = {};
      updateHud();
    }, 1200);
  }

  function onChoose(sceneId: string, choiceId: string, how: "tap" | "key" | "timeout"): void {
    if (screen !== "play") return;
    if (phase === "reaction") return afterReaction();
    if (phase === "act") return afterAct();
    if (sceneId !== cur.scene) return;
    takeChoice(choiceId, how);
  }

  function takeChoice(choiceId: string, how: "tap" | "key" | "timeout"): void {
    const scene = sceneOf(story, cur);
    if (!scene) return;
    const out = choose(story, cur, choiceId);
    if (!out) {
      showScene(true);
      return;
    }
    if (markSeen(progress(), `${scene.id}:${choiceId}`)) store.save();
    audio.cue("tap");
    const lines: string[] = [];
    if (how === "timeout") lines.push("The time ran out.");
    lines.push(out.reaction);
    deltas = {};
    for (const e of out.events) {
      if (e.kind === "trust") {
        deltas[e.who] = (deltas[e.who] ?? 0) + e.delta;
        lines.push(`${nameOf(e.who)} trust ${e.delta > 0 ? "+" : ""}${e.delta} (now ${e.value} of ${TRUST_MAX})`);
        audio.cue(e.delta > 0 ? "trustUp" : "trustDown");
      } else if (e.kind === "oil") {
        lines.push(e.delta < 0 ? `Lamp oil ${e.delta} (${e.value} left)` : `Lamp oil +${e.delta} (${e.value} now)`);
      } else if (e.kind === "note") {
        const n = story.notes[e.id];
        const c = collectNote(meta, e.id);
        if (n && c.isNew) {
          lines.push(`New note: ${n.title}`);
          audio.cue("note");
        }
      }
    }
    flashDeltas();
    lookExtra = "";
    // The state moves on now, so the numbers on screen are the new ones; the reaction text says what changed.
    cur = out.state;
    if (cur.scene !== END_SCENE) store.saveCrossing(cur);
    showReaction(scene.id, lines.join("\n"));
    updateHud();
  }

  function afterReaction(): void {
    if (cur.scene === END_SCENE) return finish();
    const act = sceneOf(story, cur)?.act ?? lastAct;
    if (act !== lastAct) {
      lastAct = act;
      updateHud();
      showAct(act);
      return;
    }
    showScene(false);
  }

  function afterAct(): void {
    showScene(false);
  }

  function doLook(): void {
    if (phase !== "scene" || screen !== "play") return;
    const r = look(story, cur);
    if (!r) return;
    cur = r.state;
    audio.cue("lamp");
    flare = performance.now() + 1000;
    const extra: string[] = [r.text];
    for (const e of r.events) {
      if (e.kind === "note") {
        const n = story.notes[e.id];
        const c = collectNote(meta, e.id);
        if (n && c.isNew) {
          extra.push(`New note: ${n.title}`);
          audio.cue("note");
        }
      }
    }
    lookExtra = extra.join("\n");
    showScene(true);
  }

  function finish(): void {
    store.clearCrossing();
    portal.gameplayStop();
    breaks.runEnded();
    const res = recordCrossing(meta, story, cur);
    const reward = meta.claimReward();
    if (reward !== null) {
      bankOil(progress());
      store.save();
      res.lines.push(`Daily reward: 1 extra lamp oil for your next crossing (you can hold ${MAX_BANKED_OIL})`);
    }
    result = res;
    const ending = cur.ending ? story.endings[cur.ending] : undefined;
    endNumber.textContent = `Ending ${res.endingsFound} of ${Object.keys(story.endings).length}${res.newEnding ? " (new)" : ""}`;
    endTitle.textContent = ending?.title ?? "";
    endText.textContent = ending?.text ?? "";
    const rd = roadsNotTaken(story, progress());
    const sess = sessionSummary(meta, { dailyName: "crossing" });
    endStats.textContent = `Passengers ashore: ${res.ashore}\nNotes this crossing: ${res.notesThisCrossing}\nRoads not taken: ${rd.left} of ${rd.total}\n${sess.streakLine}\n${sess.dailyLine}`;
    endLines.textContent = res.lines.join("\n");
    endLines.classList.toggle("hidden", res.lines.length === 0);
    sharePre.classList.add("hidden");
    audio.cue("ending");
    show("ending");
  }

  // ---- Pause ------------------------------------------------------------------------------------------------
  function setPaused(on: boolean): void {
    if (on === userPaused) return;
    if (on && screen !== "play") return;
    userPaused = on;
    if (on) {
      shell.pause();
      portal.gameplayStop();
      show("paused");
    } else {
      show("play");
      if (!adPaused) shell.resume();
      portal.gameplayStart();
    }
  }

  async function afterEnding(daily: boolean): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      // A break comes before at most every second crossing. After an ad, land on the title for a fresh tap.
      if (await breaks.beforeNextRun()) {
        show("title");
        return;
      }
      startCrossing(daily);
    } finally {
      busy = false;
    }
  }

  // ---- Journal and settings ---------------------------------------------------------------------------------
  function buildJournal(): void {
    const endings = Object.values(story.endings).map((e) => {
      const have = meta.has(endingId(e.id));
      return el("li", { class: have ? "" : "locked" }, have ? el("b", { text: e.title }) : el("b", { text: "Not yet seen" }), have ? ` ${e.text}` : "");
    });
    const notes = Object.values(story.notes).map((n) => {
      const have = meta.has(n.id);
      return el("li", { class: have ? "" : "locked" }, have ? el("b", { text: n.title }) : el("b", { text: "Not yet found" }), have ? ` ${n.text}` : "");
    });
    const ach = meta.achievements().map((a) => el("li", { class: a.unlocked ? "" : "locked" }, el("b", { text: a.def.title }), a.unlocked ? " done" : ` ${Math.round(a.progress * 100)}%`));
    const cp = meta.collectionProgress();
    journalBody.replaceChildren(
      el("p", { class: "muted", text: `${cp.have} of ${cp.total} endings and notes found` }),
      el("h3", { text: `Endings (${endings.filter((li) => !li.classList.contains("locked")).length} of ${endings.length})` }),
      el("ul", { class: "list" }, ...endings),
      el("h3", { text: `Notes (${notes.filter((li) => !li.classList.contains("locked")).length} of ${notes.length})` }),
      el("ul", { class: "list" }, ...notes),
      el("h3", { text: "Achievements" }),
      el("ul", { class: "list" }, ...ach),
    );
  }

  let journalReturn: Screen = "title";
  function openJournal(from: Screen): void {
    journalReturn = from;
    buildJournal();
    show("journal");
  }

  function buildSettings(): void {
    const s = progress().settings;
    const toggle = (label: string, on: boolean, set: (v: boolean) => void): HTMLButtonElement => {
      const b = button(`${label}: ${on ? "on" : "off"}`, "secondary");
      b.setAttribute("aria-pressed", String(on));
      b.addEventListener("click", () => {
        set(!on);
        store.save();
        buildSettings();
      });
      return b;
    };
    const sizes = TEXT_SCALES.map((n) => {
      const b = button(`Text ${Math.round(n * 100)}%`, "secondary");
      b.setAttribute("aria-pressed", String(s.textScale === n));
      b.addEventListener("click", () => {
        s.textScale = n;
        mounted.setTextScale(n);
        store.save();
        buildSettings();
      });
      return b;
    });
    settingsBody.replaceChildren(
      ...sizes,
      toggle("Timed choices", s.timed, (v) => {
        s.timed = v;
      }),
      toggle("Instant text", s.instantText, (v) => {
        s.instantText = v;
      }),
      toggle("Reduced motion", s.reduceMotion, (v) => {
        s.reduceMotion = v;
      }),
    );
  }

  // ---- Wiring -----------------------------------------------------------------------------------------------
  playBtn.addEventListener("click", () => {
    audio.cue("tap");
    if (store.loadCrossing(story)) continueCrossing();
    else startCrossing(false);
  });
  newBtn.addEventListener("click", () => startCrossing(false));
  dailyBtn.addEventListener("click", () => startCrossing(true));
  journalBtn.addEventListener("click", () => openJournal("title"));
  settingsBtn.addEventListener("click", () => {
    buildSettings();
    show("settings");
  });
  journalBack.addEventListener("click", () => show(journalReturn));
  settingsBack.addEventListener("click", () => show("title"));
  pauseBtn.addEventListener("click", () => setPaused(true));
  resumeBtn.addEventListener("click", () => setPaused(false));
  restartBtn.addEventListener("click", () => {
    userPaused = false;
    startCrossing(cur.daily);
  });
  homeBtn.addEventListener("click", () => {
    userPaused = false;
    shell.resume();
    portal.gameplayStop();
    show("title");
  });
  lampBtn.addEventListener("click", doLook);
  againBtn.addEventListener("click", () => void afterEnding(false));
  endDailyBtn.addEventListener("click", () => void afterEnding(true));
  endJournalBtn.addEventListener("click", () => openJournal("ending"));
  endHomeBtn.addEventListener("click", () => show("title"));
  shareBtn.addEventListener("click", () => {
    if (!result) return;
    const text = shareText(meta, result, Object.keys(story.endings).length);
    sharePre.textContent = text;
    sharePre.classList.remove("hidden");
    void navigator.clipboard?.writeText(text).catch(() => undefined);
  });

  function onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (screen === "play" || screen === "paused") {
      if (e.code === "KeyP" || e.key === "Escape") {
        e.preventDefault();
        setPaused(!userPaused);
        return;
      }
    }
    if (screen !== "play" || userPaused) return;
    if (e.code === "KeyL" && lampBtn.offsetParent !== null && !lampBtn.disabled) {
      e.preventDefault();
      doLook();
      return;
    }
    if ((e.key === "Enter" || e.key === " ") && phase !== "scene" && document.activeElement === document.body) {
      if (shell.snapshot().revealDone && shell.choose(0, "key")) e.preventDefault();
    }
  }

  // ---- Bot for the shared autoplay spec ---------------------------------------------------------------------
  const centre = (b: Element | null | undefined): { x: number; y: number } | null => {
    if (!b) return null;
    const r = b.getBoundingClientRect();
    return r.width === 0 ? null : { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  };
  const byText = (re: RegExp): HTMLButtonElement | undefined => Array.from(document.querySelectorAll<HTMLButtonElement>("#ui button")).find((b) => b.offsetParent !== null && re.test(b.textContent ?? ""));
  setBot(() => {
    if (screen === "title") return centre(byText(/^(continue|play)$/i));
    if (screen === "ending") return centre(byText(/^cross again$/i));
    if (screen === "paused") return centre(byText(/^resume$/i));
    if (screen !== "play") return centre(byText(/^back$/i));
    const buttons = Array.from(shellHost.querySelectorAll<HTMLButtonElement>(".shell__choice"));
    const snap = shell.snapshot();
    if (!snap.choicesActive) return centre(buttons[0]);
    const ok = snap.choices.filter((c) => !c.disabled && !c.destructive);
    const pick = ok.length ? botRng.pick(ok) : snap.choices[0];
    return centre(buttons[pick?.index ?? 0]);
  });

  show("title");
  noteScreen("title");

  return {
    onAdStart() {
      adPaused = true;
      shell.pause();
      audio.audio.setAdPlaying(true);
    },
    onAdEnd() {
      adPaused = false;
      audio.audio.setAdPlaying(false);
      if (!userPaused) shell.resume();
    },
  };
}

