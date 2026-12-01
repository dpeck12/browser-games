import { Button as CoreButton, EndPanel, FixedStep, Rng, MuteButton, SPACE, Scene, TeachOverlay, bodyStyle, displayFamily, displayStyle, drawPanel, endLayout, itchLinks, openLink, type AutoplayStep, type ButtonKind, type Game, type GameAudio, type TapTarget } from "@bg/core";
import { RunBreaks, type Portal } from "@bg/portal";
import { Container, Graphics, Text } from "pixi.js";
import { deliverableSlot, shouldTeachDelivery } from "./teach-plan";
import { theme } from "./theme";
import { DockSound } from "./sound";
import { shouldOfferReward, shouldShowMidgame } from "./ad-flow";
import { dayKey } from "./date";
import { DAYS } from "./days";
import { endGoal } from "./goal";
import { addBonusCoins, dayCleared, liveDailyStreak, loadProgress, recordDailyWin, recordLoss, recordPlay, recordRush, recordWin, saveProgress, type Progress, recordShift, shiftUnlocked } from "./progress";
import { RUSH_COIN_MULT, dailyConfig, rushOf } from "./modes";
import { nextDayLine } from "./next-day";
import { shiftDay, shiftOrders } from "./shift";
import { DockView, inDiscardZone, inShipZone, slotAt, slotCenter } from "./render";
import { L, layoutKey } from "./layout";
import { UPGRADES, anyAffordable, balance, buyUpgrade, canAfford, firstBuyOffer, isMaxed, levelOf, nextCost, type UpgradeId } from "./upgrades";
import { canDeliver, DISCARD, deliver, discard, initialState, merge, move, stepDay, SLOT_COUNT, TUNING, type DayState } from "./sim/dock";
import { afterFailedAct, dirOfKey, isTap, moveCursor, resolveTap, startCursor, type Act, type DockTarget } from "./selection";
import { prefersReducedMotion } from "./motion";
import type { Policy } from "./sim/bots";
import type { DayConfig } from "./sim/types";

/**
 * title     title screen with Play and a day picker
 * ready     day laid out, waiting for a tap to start (after Play's ad, or any ad)
 * playing   simulation running; drags merge, move and deliver crates
 * paused    paused overlay, tap to resume
 * dayEnd    day won or lost; on a win the reward offer comes first, then Next day
 * upgrades  the dock upgrade shop (from the title or a day-end screen); coins only, no ads
 * busy      waiting on an ad; ignores input
 */
type Mode = "title" | "ready" | "playing" | "paused" | "dayEnd" | "upgrades" | "busy";

/** Playgama forbids the Esc key (rule 1.5.2); pause stays on P and the pause button. */
const NO_ESCAPE = import.meta.env.VITE_PORTAL === "playgama";
/** Keys that move the keyboard cursor over the dock (#308). */
const ARROW_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"] as const;

const { colors } = theme;

/**
 * Day-end screens (#238): the panel sits on the right so the ship (x 75 to 455) stays visible on the left under a light
 * dimmer (in portrait, #286, it sits on the lower part and the ship stays above it). Button width comes from `endLayout`,
 * the stack is pinned to the panel's bottom with `SPACE.l` below it, and both buttons of a pair share one width. The
 * panel's rectangle is `END_PANEL` in layout.ts. The layout can change while the game runs (#290), so these read `L` each time.
 */
const endCx = (): number => L.END_PANEL.x + L.END_PANEL.w / 2;
const END_BTN_W = endLayout(theme, 2).buttons[0]!.w;
/** The rewarded pair ("Double today's coins" and "No thanks") needs a wider pair than the standard one. */
const END_REWARD_BTN_W = 460;
const endBtn2Y = (): number => L.END_PANEL.y + L.END_PANEL.h - SPACE.l - theme.shape.buttonHeight / 2;
const endBtn1Y = (): number => endBtn2Y() - theme.shape.buttonHeight - SPACE.s;
/** Day-end dimmer: light enough to see the ship through it (the title and pause keep the full dimmer). */
const END_DIM_ALPHA = 0.4;
const ITCH = import.meta.env.VITE_PORTAL === "itch";
/** Centre of the end-screen buttons: panel centre, or the left of the panel on itch where the Rate and More games links take the right. */
const endButtonX = (w: number): number => (ITCH && !L.LINKS_AS_ROW ? L.END_PANEL.x + SPACE.l + w / 2 : endCx());
/** Title of a day-end overlay and the day result's body: fixed offsets from the panel top (landscape: y 144 and 316.8). */
const endTitleY = (): number => L.END_PANEL.y + L.END_TITLE_DY;
const endBodyY = (): number => L.END_PANEL.y + L.END_BODY_DY;

/**
 * A button that can switch between the theme's primary and secondary looks (core Button fixes its kind at creation, so
 * both are built and one is shown). `rect` is its tap target in design units.
 */
class Btn {
  readonly root = new Container();
  readonly rect: { x: number; y: number; w: number; h: number };
  /** Label as shown, for tap targets. */
  text = "";
  private readonly variants: Record<ButtonKind, CoreButton>;

  constructor(private readonly baseW: number) {
    this.variants = { primary: new CoreButton(theme, "", "primary", baseW), secondary: new CoreButton(theme, "", "secondary", baseW) };
    this.root.addChild(this.variants.primary.root, this.variants.secondary.root);
    this.rect = { x: 0, y: 0, w: baseW, h: theme.shape.buttonHeight };
  }

  /** Moves the button, as it is (label, kind and width kept), so its centre is (cx, cy). */
  move(cx: number, cy: number): void {
    this.rect.x = cx - this.rect.w / 2;
    this.rect.y = cy - this.rect.h / 2;
    for (const v of Object.values(this.variants)) v.place(cx, cy);
  }

  /** Shows the button with `label`, centred on (cx, cy). `w` overrides the width for this call only (default: the width it was built with). */
  set(label: string, cx: number, cy: number, kind: ButtonKind, video: boolean, w: number = this.baseW): void {
    this.text = label;
    this.root.visible = true;
    this.rect.w = w;
    this.rect.x = cx - this.rect.w / 2;
    this.rect.y = cy - this.rect.h / 2;
    for (const k of ["primary", "secondary"] as const) {
      const v = this.variants[k];
      v.setWidth(w);
      v.root.visible = k === kind;
      v.setText(label);
      v.place(cx, cy);
      v.setVideoIcon(video && k === kind);
    }
  }
}

export class PlayScene extends Scene {
  private readonly progress: Progress;
  private readonly fixed = new FixedStep();
  private readonly view = new DockView();
  private readonly sound: DockSound;
  private dayIndex: number;
  /** The day being played: the campaign day, its Rush version, or the daily harbour. */
  private cfg!: DayConfig;
  /** Date key while the daily harbour is the day being played, else null. */
  private daily: string | null = null;
  /** True when the day being played is the Rush version. */
  private rush = false;
  private state!: DayState;
  private mode: Mode = "title";
  private time = 0;
  private sdkReady = false;
  /** Coins from the day just finished, for the rewarded double. */
  private lastCoins = 0;
  private rewardUsed = false;
  /** Rewarded offer shown already this session (once per session, per the CrazyGames checklist). */
  private rewardOffered = false;
  /** The rewarded button was tapped at this day end: no midgame ad in the same break. */
  private rewardAttempted = false;
  /** When a midgame ad may be asked for: never before the first day ends, every second day end, 90 s apart (#187). */
  private readonly breaks: RunBreaks;
  private pressOnPause = false;
  private pressOnMute = false;
  /** Day-end win screen: the rewarded offer is shown alone; Next day (the ad break) comes after. */
  private rewardStage = false;
  /** The upgrade offered with one tap on the won day's end screen, or null (#259). */
  private spendOffer: UpgradeId | null = null;
  /** Day 1 hint stays up until the first merge. */
  private teachMerge = false;
  /** Time (scene seconds) when a one-off day tip hides, or 0 for none. */
  private tipUntil = 0;
  private readonly mute: MuteButton;
  /** Ghost-hand demo of the first merge on day 1; shown once per device. */
  private readonly teach: TeachOverlay;
  /** Day 1, after the first merge: ghost-hand demo of delivering a crate to the ship; shown once per device. */
  private readonly teachShip: TeachOverlay;
  /** Day 1 delivery hint stays up until the first delivery. */
  private teachDeliver = false;
  /** Day-end extras: progress towards the next dock upgrade, and (itch only) Rate and More games links. */
  private readonly end: EndPanel;
  private pressOnSkip = false;
  /** Where the current pointer press began, for telling a tap from a drag (#308); null when no press is in play. */
  private pressStart: { x: number; y: number } | null = null;

  private readonly hud = new Container();
  // Header text (#237): 36 and 40 design units, well over the 31-unit minimum, so it still reads at 852x393 (about 19 and 21 px).
  private readonly dayText = new Text({ text: "", style: displayStyle(theme, 36) });
  private readonly shipText = new Text({ text: "", style: bodyStyle(theme, 40, { fill: colors.textMuted }) });
  private readonly coinText = new Text({ text: "", style: displayStyle(theme, 36, { fill: colors.accent }) });
  private readonly pauseButton = new Graphics();
  private readonly pauseRect = { x: L.W - 100, y: 8, w: 88, h: 88 };
  private readonly hint = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center", wordWrap: true, wordWrapWidth: L.HINT.wrap }) });
  /** Surface plate behind the hint so it reads over both the water and the planks. */
  private readonly hintPlate = new Graphics();
  private hintPlateFor = "";

  private readonly overlay = new Container();
  /** Which screen the overlay is showing, so a layout change can lay that one out again. */
  private overlayKind: "none" | "title" | "pause" | "dayEnd" | "other" = "none";
  /** The stage shape the scene is laid out for (see `layoutKey`). */
  private laidOut = layoutKey(L);
  /** Lines of the day-end preview text (landscape moves the body up by half a line for each). */
  private previewLines = 0;
  private readonly overlayDim = new Graphics();
  private readonly overlayPanel = new Graphics();
  private readonly overlayTitle = new Text({ text: "", style: displayStyle(theme, theme.scale.title, { fill: colors.accent }) });
  private readonly overlayBody = new Text({ text: "", style: bodyStyle(theme, theme.scale.body, { align: "center", lineHeight: 42, ...(L.BODY_WRAP ? { wordWrap: true, wordWrapWidth: L.BODY_WRAP } : {}) }) });
  private readonly primary: Btn;
  private readonly secondary: Btn;
  private readonly prevDay: Btn;
  private readonly nextDay: Btn;
  /** The upgrade shop: a full-screen layer above the overlay. */
  private readonly shop = new Container();
  private readonly shopDim = new Graphics();
  private readonly shopPanel = new Graphics();
  private readonly shopTitle = new Text({ text: "Dock upgrades", style: displayStyle(theme, theme.scale.heading, { fill: colors.accent }) });
  private readonly shopCoins = new Text({ text: "", style: displayStyle(theme, 34, { fill: colors.accent }) });
  private readonly shopRows = UPGRADES.map(() => ({
    name: new Text({ text: "", style: displayStyle(theme, 36) }),
    desc: new Text({ text: "", style: bodyStyle(theme, theme.scale.caption, { fill: colors.textMuted }) }),
    pips: new Graphics(),
  }));
  private readonly buyButtons: Btn[];
  private readonly shopBack: Btn;
  private readonly upgradesButton: Btn;
  private readonly rushButton: Btn;
  private readonly dailyButton: Btn;
  private readonly shiftButton: Btn;
  /** Harbour shift (#262): an endless run, started from the title. */
  private shift = false;
  private shiftSeed = 1;
  /** Where the shop was opened from, so Back returns there. */
  private shopFrom: "title" | "dayEnd" = "title";

  private readonly onVisibility = () => {
    if (document.hidden && this.mode === "playing") this.pause();
  };

  constructor(
    game: Game,
    private readonly portal: Portal,
    private readonly audio: GameAudio,
    startDay?: number,
  ) {
    super(game);
    this.breaks = new RunBreaks(portal);
    this.progress = loadProgress(game.storage);
    this.rush = this.progress.rushOn;
    this.dayIndex = clampDay(startDay ?? this.progress.unlocked);
    this.mute = new MuteButton(audio, 88);
    this.sound = new DockSound(audio);
    this.view.cue = (c) => this.sound.cue(c);
    this.end = new EndPanel(theme);
    // quietSkip (#236): Skip is a small soft pill, so the order sign and the ship are the first read.
    this.teach = new TeachOverlay(game.storage, "first-merge", { color: colors.text, textColor: colors.text, panelColor: colors.surface, fontFamily: displayFamily(theme), quietSkip: true });
    this.teachShip = new TeachOverlay(game.storage, "first-delivery", { color: colors.text, textColor: colors.text, panelColor: colors.surface, fontFamily: displayFamily(theme), quietSkip: true });
    this.primary = new Btn(340);
    this.secondary = new Btn(520);
    this.prevDay = new Btn(88);
    this.nextDay = new Btn(88);
    this.upgradesButton = new Btn(300);
    this.rushButton = new Btn(300);
    this.dailyButton = new Btn(300);
    this.shiftButton = new Btn(300);
    this.buyButtons = UPGRADES.map(() => new Btn(320));
    this.shopBack = new Btn(260);
    this.buildHud();
    // Mute sits above the overlay so it works on the title, pause and day-end screens.
    this.root.addChild(this.view.root, this.hud, this.overlay, this.shop, this.mute.root);
  }

  override enter(): void {
    document.addEventListener("visibilitychange", this.onVisibility);
    this.loadDay(this.dayIndex);
    this.showTitle();
  }

  override exit(): void {
    document.removeEventListener("visibilitychange", this.onVisibility);
  }

  /** Call once the portal SDK is initialised; enables Play. */
  markReady(): void {
    this.sdkReady = true;
    if (this.mode === "title") this.showTitle();
  }

  /** Autoplay test hook: the sensible-player bot's next drag, in design pixels (see Scene.autoplayStep). */
  override autoplayStep(): AutoplayStep | null {
    if (this.mode !== "playing" || this.state.status !== "playing") return null;
    const a = this.autoplayPolicy?.(this.state, this.botRng);
    if (!a) return null;
    if (a.kind === "merge") {
      const from = slotCenter(a.from);
      const to = slotCenter(a.to);
      return { x: from.x, y: from.y, toX: to.x, toY: to.y, hold: 60 };
    }
    const from = slotCenter(a.slot);
    return { x: from.x, y: from.y, toX: L.SHIP_ZONE.x + L.SHIP_ZONE.w / 2, toY: L.SHIP_ZONE.y + L.SHIP_ZONE.h / 2, hold: 60 };
  }

  private readonly botRng = new Rng(1);
  /** Set by main.ts in non-portal builds only, so the bot is not in a portal bundle. */
  autoplayPolicy: Policy | null = null;

  override tapTargets(): TapTarget[] {
    const out: TapTarget[] = [];
    const add = (b: Btn): void => void out.push({ ...b.rect, label: b.text });
    if (this.hud.visible && this.mode === "playing") out.push({ ...this.pauseRect, label: "pause" });
    if (this.mode === "title") {
      add(this.primary);
      if (this.prevDay.root.visible) add(this.prevDay);
      if (this.nextDay.root.visible) add(this.nextDay);
      for (const b of [this.rushButton, this.dailyButton, this.upgradesButton]) if (b.root.visible) add(b);
    } else if (this.mode === "paused") {
      add(this.primary);
      add(this.secondary);
    } else if (this.mode === "dayEnd") {
      add(this.primary);
      if (this.secondary.root.visible) add(this.secondary); // the reward offer, or Upgrades
    } else if (this.mode === "upgrades") {
      add(this.shopBack);
      for (const b of this.buyButtons) add(b);
    }
    return out;
  }

  update(dt: number): void {
    this.time += dt;
    this.sound.update(dt, this.mode);
    const input = this.game.input;
    const p = this.game.toDesign(input.pointer.x, input.pointer.y);
    if (this.game.blocked && this.mode === "playing") this.pause();

    // A new press (pointer or key) starts clean; only a pointer press can land on a button.
    if (input.pressed) this.pressOnPause = this.pressOnMute = this.pressOnSkip = false;
    if (input.pointerPressed) {
      this.pressOnSkip = this.teach.skipContains(p) || this.teachShip.skipContains(p);
      if (this.pressOnSkip) {
        this.teach.skip();
        this.teachShip.skip();
      }
      this.pressOnPause = this.hud.visible && hit(this.pauseRect, p);
      this.pressOnMute = this.mute.contains(p);
      if (this.pressOnMute) this.mute.toggle();
    }
    if (input.wasPressed("KeyM")) this.mute.toggle();
    const pausePressed = (!NO_ESCAPE && input.wasPressed("Escape")) || input.wasPressed("KeyP") || (input.pressed && this.pressOnPause);
    const tap = input.pressed && !this.pressOnPause && !this.pressOnMute && !this.pressOnSkip;
    let dropAt: { x: number; y: number } | null = null;
    // A selection or cursor only lives while the day is running (#308).
    if (this.mode !== "playing" && (this.view.selected !== null || this.view.cursor !== null)) this.view.selected = this.view.cursor = null;
    const enter = input.wasPressed("Enter");

    switch (this.mode) {
      case "title":
        if (this.sdkReady && enter && !this.pressOnMute) {
          void this.play();
          break;
        }
        if (!this.sdkReady || !input.pressed || this.pressOnMute) break;
        if (hit(this.primary.rect, p) || (this.isFirstRun() && hit(L.TITLE_CARD, p))) void this.play();
        else if (this.prevDay.root.visible && hit(this.prevDay.rect, p)) this.pickDay(-1);
        else if (this.nextDay.root.visible && hit(this.nextDay.rect, p)) this.pickDay(1);
        else if (this.upgradesButton.root.visible && hit(this.upgradesButton.rect, p)) this.openShop("title");
        else if (this.rushButton.root.visible && hit(this.rushButton.rect, p)) this.toggleRush();
        else if (this.dailyButton.root.visible && hit(this.dailyButton.rect, p)) void this.playDaily();
        else if (this.shiftButton.root.visible && hit(this.shiftButton.rect, p)) void this.playShift();
        break;

      case "ready":
        if (tap || enter) this.startDay();
        break;

      case "playing":
        if (pausePressed) {
          this.cancelDrag();
          this.pause();
          break;
        }
        dropAt = this.handleDrag(p);
        this.handleKeys();
        // The selected crate is gone (merged away, fogged, day over): drop the selection.
        if (this.view.selected !== null && !this.canPick(this.view.selected)) this.view.selected = null;
        this.fixed.advance(dt, (step) => stepDay(this.state, step));
        if (this.state.status !== "playing") this.endDay();
        break;

      case "paused":
        // Resume and Home are the only buttons (GamePix rejected a pause menu with no way home). A stray tap does not
        // resume, so a player aiming at Home never restarts play by accident. P and Esc still resume.
        if (pausePressed && !this.pressOnPause) this.resume();
        else if (tap && hit(this.primary.rect, p)) this.resume();
        else if (tap && hit(this.secondary.rect, p)) this.goHome();
        break;

      case "dayEnd": {
        // Enter does what the big primary button does, so a keyboard player can carry on.
        if (enter && !this.pressOnMute) {
          if (this.rewardStage) this.showNextStage();
          else void this.continueAfterDay();
          break;
        }
        if (!input.pressed || this.pressOnMute) break;
        const link = this.end.linkAt(p);
        if (link) {
          openLink(link);
          break;
        }
        if (this.rewardStage) {
          if (hit(this.primary.rect, p)) this.showNextStage();
          else if (this.secondary.root.visible && hit(this.secondary.rect, p)) void this.claimReward();
        } else if (hit(this.primary.rect, p)) void this.continueAfterDay();
        else if (this.secondary.root.visible && hit(this.secondary.rect, p)) {
          if (this.shift) this.goHome();
          else if (this.spendOffer) this.buySpendOffer();
          else this.openShop("dayEnd");
        }
        break;
      }

      case "upgrades":
        if ((!NO_ESCAPE && input.wasPressed("Escape")) || (input.pressed && !this.pressOnMute && hit(this.shopBack.rect, p))) this.closeShop();
        else if (input.pressed && !this.pressOnMute) this.tapShop(p);
        break;

      case "busy":
        break;
    }

    this.updateTeach(dt);
    this.view.consume(this.state, dropAt);
    this.view.titleDemo = this.mode === "title";
    this.view.draw(this.state, this.mode === "playing" || this.mode === "dayEnd" ? dt : 0, this.time);
    this.updateHud();
  }

  // --- dragging ---------------------------------------------------------

  /**
   * Press on a crate to pick it up; let go on a crate, an empty slot or the ship. A press that barely moves is a tap (#308):
   * it selects the crate (or, with one selected, merges, moves or delivers it), so a drag is never needed.
   */
  private handleDrag(p: { x: number; y: number }): { x: number; y: number } | null {
    const input = this.game.input;
    const view = this.view;
    // Pointer presses only: a Space or Enter press has no pointer position and must not start a drag.
    if (input.pointerPressed && !this.pressOnPause && !this.pressOnMute && !this.pressOnSkip) {
      this.pressStart = { x: p.x, y: p.y };
      view.cursor = null;
      const slot = slotAt(p.x, p.y);
      if (slot >= 0 && this.state.slots[slot]) view.drag = { slot, x: p.x, y: p.y };
    }
    if (!view.drag) {
      // A press that began on an empty slot, the ship or open water: a tap when let go close to where it began.
      if (this.pressStart && !input.held) this.finishPress(p);
      return null;
    }
    view.drag.x = p.x;
    view.drag.y = p.y;
    // The crate can vanish under the finger only if the day ended; drop it then.
    if (!this.state.slots[view.drag.slot]) {
      view.drag = null;
      this.pressStart = null;
      return null;
    }
    if (input.held) return null;

    const from = view.drag.slot;
    view.drag = null;
    if (this.finishPress(p)) return null;
    const to = this.targetAt(p);
    const act: Act | null = to.kind === "none" || (to.kind === "slot" && to.slot === from) ? null : { from, to };
    if (!(act && this.runAct(act))) view.snapBack(from, p.x, p.y);
    return p;
  }

  /** What is under a design-space point: the overboard pad, the ship, a slot or open water. */
  private targetAt(p: { x: number; y: number }): DockTarget {
    if (DISCARD.enabled && inDiscardZone(p.x, p.y)) return { kind: "discard" };
    if (inShipZone(p.x, p.y)) return { kind: "ship" };
    const slot = slotAt(p.x, p.y);
    return slot >= 0 ? { kind: "slot", slot } : { kind: "none" };
  }

  /** The pointer is up. A tap (little movement since the press) goes to the select logic; returns true when it was one. */
  private finishPress(p: { x: number; y: number }): boolean {
    const start = this.pressStart;
    this.pressStart = null;
    if (!start || !isTap(p.x - start.x, p.y - start.y)) return false;
    this.applyTarget(this.targetAt(p));
    return true;
  }

  /** A crate that can be picked up: there is one in the slot and fog is not hiding it. */
  private readonly canPick = (slot: number): boolean => (this.state.slots[slot] ?? 0) > 0 && (this.state.fog[slot] ?? 0) <= 0;

  /** Selection step shared by taps and keys: select, deselect, or run the move on the sim (and re-select after a refusal). */
  private applyTarget(target: DockTarget): void {
    const view = this.view;
    const r = resolveTap(view.selected, target, this.canPick);
    view.selected = r.selected;
    if (!r.act) return;
    if (this.runAct(r.act)) return;
    view.selected = afterFailedAct(r.act, this.canPick);
    // A small wobble says "not that": the crate is nudged and slides back (skipped under reduced motion).
    if (!view.reducedMotion) {
      const c = slotCenter(r.act.from);
      view.snapBack(r.act.from, c.x + 14, c.y);
    }
  }

  /** Runs a merge, move, delivery or discard on the sim, with the day 1 hints; false when the sim refused it. */
  private runAct(act: Act): boolean {
    const s = this.state;
    const from = act.from;
    if (act.to.kind === "discard" && !canDeliver(s, from)) {
      // Overboard (#308): the pad sits in the ship zone but never takes a crate the ship wants.
      const done = discard(s, from);
      if (done) this.sound.play("move");
      return done;
    }
    if (act.to.kind === "discard" || act.to.kind === "ship") {
      const done = deliver(s, from);
      if (done) {
        if (this.teachDeliver) {
          this.teachDeliver = false;
          this.hint.visible = false;
        }
        this.teachShip.markTaught();
      }
      return done;
    }
    const target = act.to.slot;
    if (target === from) return false;
    if (merge(s, from, target)) {
      this.teachMerge = false;
      this.hint.visible = false;
      this.teach.markTaught();
      // Next lesson: the goal is to deliver cargo to the ship.
      if (this.teachDeliver) {
        this.hint.text = "Drag cargo a ship wants onto the ship to fill its order";
        this.hint.visible = true;
      }
      return true;
    }
    if (move(s, from, target)) {
      this.sound.play("move");
      return true;
    }
    return false;
  }

  /**
   * Keyboard play (#308): arrows move a cursor over the dock (the first key press only shows it), Enter or Space picks up and puts
   * down like a tap, D sends the selected crate (or the one under the cursor) to the ship. P, M and Esc are handled in update().
   */
  private handleKeys(): void {
    const input = this.game.input;
    const view = this.view;
    const s = this.state;
    let dir: ReturnType<typeof dirOfKey> = null;
    for (const code of ARROW_KEYS) if (input.wasPressed(code)) dir = dirOfKey(code);
    const pick = input.wasPressed("Enter") || input.wasPressed("Space");
    const send = input.wasPressed("KeyD");
    if (dir === null && !pick && !send) return;
    const open = (i: number): boolean => !s.blocked[i];
    if (view.cursor === null) {
      view.cursor = view.selected ?? startCursor(SLOT_COUNT, this.canPick, open);
      if (dir !== null) return;
    }
    if (dir !== null) view.cursor = moveCursor(view.cursor, dir, TUNING.cols, TUNING.rows, open);
    else if (pick) this.applyTarget({ kind: "slot", slot: view.cursor });
    else if (send) {
      if (view.selected === null && this.canPick(view.cursor)) view.selected = view.cursor;
      this.applyTarget({ kind: "ship" });
    }
  }

  private cancelDrag(): void {
    this.view.drag = null;
    this.pressStart = null;
  }

  // --- flow -------------------------------------------------------------

  private loadDay(index: number): void {
    this.dayIndex = clampDay(index);
    const base = DAYS[this.dayIndex]!;
    // Rush only applies to a day that has been cleared; the daily harbour overrides both.
    this.rush = this.rush && dayCleared(this.progress, base.id);
    this.cfg = this.shift ? shiftDay() : this.daily ? dailyConfig(this.daily) : this.rush ? (rushOf(base) ?? base) : base;
    this.state = initialState(this.cfg, this.shift ? shiftOrders(this.shiftSeed) : undefined, this.progress.upgrades);
    this.view.setHarbour(this.cfg.harbour ?? 0);
    this.view.reset();
    this.view.selected = this.view.cursor = null;
    this.view.reducedMotion = prefersReducedMotion();
    this.pressStart = null;
    this.fixed.reset();
  }

  private pickDay(delta: number): void {
    this.loadDay(Math.max(0, Math.min(this.progress.unlocked, this.dayIndex + delta)));
    this.showTitle();
  }

  private showTitle(): void {
    this.mode = "title";
    this.layoutTitle();
  }

  /** Sets up and lays out the title card (also after a layout change, with the mode left alone). */
  private layoutTitle(): void {
    const day = DAYS[this.dayIndex]!;
    const today = dayKey(new Date());
    const streak = liveDailyStreak(this.progress, today);
    const dailyLine = this.progress.dailyDone[today] !== undefined ? `Daily Harbour done today${streak > 1 ? ` · ${streak} day streak` : ""}` : streak > 0 ? `Daily Harbour: ${streak} day streak to keep` : "Daily Harbour: today's orders, 1.5x coins";
    // First launch (#263): 68 of 99 Playgama launches never played. A new player has nothing to choose, so the card is
    // the title, one line and one big Play; any tap on the card starts day 1. Daily, Upgrades and Rush appear later.
    const firstRun = this.isFirstRun();
    this.showOverlay("Merge Dock", firstRun ? "Merge matching crates,\nthen drag them onto the ship." : `Ships sail on the tide, ready or not.\nMerge crates fast. Don't let the dock fill.\n\nCampaign: day ${this.dayIndex + 1} of ${DAYS.length} · ${day.name}${this.rush ? "  ·  RUSH x" + RUSH_COIN_MULT : ""}\n${dailyLine}`);
    // Title layout (#235): the card sits on the dock side so the harbour, the ship with its order sign and the tide bar
    // stay in view on the left, and the screen is not dimmed. Landscape: card x 540 to 1240, y 88 to 696 (below the sun, inside
    // the 24 unit edge), centre 890. Portrait (#286): the card is the bottom 608 units, so the harbour stays above it.
    // Every y below is an offset from the card top (landscape: 88).
    const card = L.TITLE_CARD;
    const cx = card.x + card.w / 2;
    const top = card.y;
    this.overlayKind = "title";
    this.overlayDim.visible = false;
    drawPanel(this.overlayPanel.clear(), theme, card.x, card.y, card.w, card.h);
    this.overlayTitle.position.set(cx, top + 52);
    this.overlayBody.x = cx;
    this.overlayBody.y = top + 200;
    this.setButton(this.primary, this.sdkReady ? (firstRun ? "Play" : `Play day ${this.dayIndex + 1}`) : "Loading…", cx, top + (firstRun ? 382 : 354), false, "primary");
    this.secondary.root.visible = false;
    if (firstRun) {
      this.prevDay.root.visible = this.nextDay.root.visible = this.dailyButton.root.visible = this.upgradesButton.root.visible = this.rushButton.root.visible = this.shiftButton.root.visible = false;
      return;
    }
    this.setButton(this.prevDay, "‹", cx - 250, top + 354, false, "secondary");
    this.setButton(this.nextDay, "›", cx + 250, top + 354, false, "secondary");
    // After setButton, which makes a button visible: arrows show only where there is a day to go to.
    this.prevDay.root.visible = this.dayIndex > 0;
    this.nextDay.root.visible = this.dayIndex < this.progress.unlocked;
    // Row 1: Daily and Upgrades. Row 2 (only on a cleared day): Rush.
    const cleared = dayCleared(this.progress, day.id);
    const afford = anyAffordable(this.progress);
    this.setButton(this.dailyButton, "Daily Harbour", cx - 170, top + 454, false, "secondary");
    this.setButton(this.upgradesButton, afford ? "Upgrades!" : "Upgrades", cx + 170, top + 454, false, afford ? "primary" : "secondary");
    if (cleared) this.setButton(this.rushButton, this.rush ? "Rush: ON" : "Rush: off", cx, top + 556, false, this.rush ? "primary" : "secondary");
    else this.rushButton.root.visible = false;
    // The harbour shift (#262) opens once day 2 is cleared; it sits beside Rush, or alone in the middle.
    if (shiftUnlocked(this.progress)) {
      const best = this.progress.bestShift;
      this.setButton(this.shiftButton, best > 0 ? `Shift · best ${best}` : "Harbour shift", cleared ? cx + 170 : cx, top + 556, false, "secondary");
      if (cleared) this.setButton(this.rushButton, this.rush ? "Rush: ON" : "Rush: off", cx - 170, top + 556, false, this.rush ? "primary" : "secondary");
    } else this.shiftButton.root.visible = false;
  }

  /** A brand-new player: no day played or cleared, and not in a special mode. */
  private isFirstRun(): boolean {
    return this.dayIndex === 0 && this.progress.unlocked === 0 && !this.rush && Object.keys(this.progress.plays).length === 0;
  }

  private toggleRush(): void {
    this.rush = !this.rush;
    this.progress.rushOn = this.rush;
    saveProgress(this.game.storage, this.progress);
    this.loadDay(this.dayIndex);
    this.showTitle();
  }

  /** Starts today's daily harbour from the title screen (the same pre-roll as Play). */
  private async playDaily(): Promise<void> {
    this.mode = "busy";
    const gated = await this.portal.playBreak();
    this.daily = dayKey(new Date());
    this.toReady(gated);
  }

  /** Starts a harbour shift from the title (the same pre-roll as Play and Daily). */
  private async playShift(): Promise<void> {
    this.mode = "busy";
    const gated = await this.portal.playBreak();
    this.shift = true;
    this.daily = null;
    this.shiftSeed = 1 + (Date.now() % 1000003);
    this.toReady(gated);
  }

  private async play(): Promise<void> {
    this.mode = "busy";
    // GameDistribution's pre-roll; a no-op on other portals.
    const gated = await this.portal.playBreak();
    this.toReady(gated);
  }

  /** Lay out the day. Starts at once, unless an ad just played: then wait for a tap. */
  private toReady(afterAd: boolean): void {
    this.loadDay(this.dayIndex);
    this.overlay.visible = false;
    if (!afterAd) {
      this.startDay();
      return;
    }
    this.mode = "ready";
    this.hint.text = "Tap to start: the ship leaves when the tide runs out";
    this.hint.visible = true;
  }

  private startDay(): void {
    this.mode = "playing";
    this.teachMerge = this.dayIndex === 0 && !this.shift;
    this.hint.text = "Drag a crate onto a matching one to merge it";
    this.hint.visible = this.teachMerge;
    // Players who already cleared day 1 do not need the delivery lesson again.
    if (this.progress.unlocked > 0) this.teachShip.markTaught();
    this.teachDeliver = shouldTeachDelivery(this.dayIndex, this.progress.unlocked, this.teachShip.progress.taught);
    // One-off tips when a new idea first appears: tea (first day with a second cargo line) and fog.
    this.tipUntil = 0;
    const day = this.cfg;
    const earlier = this.daily || this.rush ? DAYS : DAYS.slice(0, this.dayIndex);
    const tip = this.shift ? "Harbour shift: ships keep coming, a little faster each time. How many can you fill?" : this.rush ? "Rush: shorter tides and faster crates, double coins." : this.daily ? "Daily harbour: the same orders for everyone today. 1.5x coins and a streak bonus." : day.second && !earlier.some((d) => d.second) ? "New cargo: tea chests only match tea. Fish stay with fish." : day.fog && !earlier.some((d) => d.fog) ? "Fog: new crates stay hidden for a moment before you can use them." : "";
    if (tip && !this.teachMerge) {
      this.hint.text = tip;
      this.hint.visible = true;
      this.tipUntil = this.time + 8;
    }
    this.fixed.reset();
    if (!this.daily && !this.rush && !this.shift) recordPlay(this.progress, DAYS[this.dayIndex]!.id);
    this.portal.gameplayStart();
  }

  private endDay(): void {
    this.cancelDrag();
    this.sound.play("day");
    this.portal.gameplayStop();
    const day = DAYS[this.dayIndex]!;
    const s = this.state;
    const special = this.daily !== null || this.rush || this.shift;
    this.rewardUsed = false;
    this.rewardAttempted = false;
    this.breaks.runEnded();
    this.lastCoins = s.coins;
    this.previewLines = 0;
    if (s.status === "won") {
      // The player's very first cleared day goes straight to Next day, with no ad offer in the way (#261).
      const firstClear = !special && Object.keys(this.progress.bestCoins).length === 0;
      let best = false;
      let extra = "";
      if (this.daily) {
        const w = recordDailyWin(this.progress, this.daily, s.coins);
        best = w.first;
        extra = w.first ? `\nDaily streak: ${w.streak} day${w.streak === 1 ? "" : "s"} · +${w.bonus} bonus coins` : "\nAlready cleared today: no streak bonus";
      } else if (this.rush) {
        best = recordRush(this.progress, day.id, s.coins);
        extra = `\nRush x${RUSH_COIN_MULT}`;
      } else best = recordWin(this.progress, day.id, this.dayIndex, DAYS.length, s.coins);
      const last = !special && this.dayIndex === DAYS.length - 1;
      // Leads into the next campaign day (#258): where the player is and what is new.
      const preview = special ? "" : nextDayLine(this.dayIndex);
      this.previewLines = preview ? 1 : 0;
      this.showOverlay(
        this.daily ? "Daily clear!" : this.rush ? "Rush clear!" : last ? "Harbour done!" : "Day clear!",
        `${this.cfg.name}: all ${s.orders.length} ships sailed full.\n+${s.coins} coins${best ? " · best yet" : ""}${extra}${preview ? `\n${preview}` : ""}`,
        false,
        colors.positive,
        true,
      );
      this.rewardStage = shouldOfferReward({ coins: s.coins, offeredThisSession: this.rewardOffered, firstClear });
      if (this.rewardStage) {
        // Rewarded offer alone first, once per session; the Next day button only appears afterwards.
        this.rewardOffered = true;
        this.setButton(this.secondary, "Double today's coins", endButtonX(END_REWARD_BTN_W), endBtn1Y(), this.portal.hasAds, "primary", END_REWARD_BTN_W);
        this.setButton(this.primary, "No thanks", endButtonX(END_REWARD_BTN_W), endBtn2Y(), false, "secondary", END_REWARD_BTN_W);
      } else {
        this.showNextStage();
      }
    } else {
      if (!special) recordLoss(this.progress, day.id, s.lossReason ?? "dock-full");
      this.showOverlay(
        s.lossReason === "ship-missed" ? "Missed the tide" : "Dock full",
        s.lossReason === "ship-missed"
          ? `A ship sailed without its cargo.\nShips filled: ${s.shipsDone} of ${s.orders.length}`
          : `No room for the next crate. Merge early to keep space.\nShips filled: ${s.shipsDone} of ${s.orders.length}`,
        false,
        colors.danger,
        true,
      );
      this.rewardStage = false;
      if (this.shift) this.endShift(s.shipsDone, s.coins);
      else {
        this.setButton(this.primary, "Try again", endButtonX(END_BTN_W), endBtn1Y(), false, "primary", END_BTN_W);
        this.showSpendButton();
      }
    }
    this.placeEndBody();
    this.showEnd();
    this.prevDay.root.visible = this.nextDay.root.visible = this.upgradesButton.root.visible = this.rushButton.root.visible = this.dailyButton.root.visible = this.shiftButton.root.visible = false;
    saveProgress(this.game.storage, this.progress);
    this.mode = "dayEnd";
  }

  /**
   * The day-end body is centred on its y: one more line moves the top up by half a line (42 px) to keep clear of the goal bar.
   * Portrait (#286) wraps long lines, so it counts the lines it really has (the result text is 2 lines in the basic case).
   */
  private placeEndBody(): void {
    const extraLines = L.BODY_WRAP ? Math.max(0, Math.round(this.overlayBody.height / 42) - 2) : this.previewLines;
    this.overlayBody.y = endBodyY() - extraLines * 21;
  }

  /** A harbour shift ended (it always ends by losing): bank its coins, keep the best, offer another shift or the title. */
  private endShift(ships: number, coins: number): void {
    const best = recordShift(this.progress, ships, coins);
    this.showOverlay(
      "Shift over",
      `${ships} ship${ships === 1 ? "" : "s"} filled${best ? " · best shift yet" : ""}
+${coins} coins
Best shift: ${this.progress.bestShift} ships`,
      false,
      colors.accent,
      true,
    );
    this.setButton(this.primary, "Another shift", endButtonX(END_BTN_W), endBtn1Y(), false, "primary", END_BTN_W);
    this.setButton(this.secondary, "Back to title", endButtonX(END_BTN_W), endBtn2Y(), false, "secondary", END_BTN_W);
  }

  /** Day-end extras under the result text: the upgrade goal, and (itch only) links in a column on the right of the panel. */
  private showEnd(): void {
    this.end.show(endGoal(this.progress), ITCH ? itchLinks("merge-dock") : []);
    const goalBottom = this.end.placeGoal(endCx(), endBodyY() + 74);
    if (L.LINKS_AS_ROW) {
      // Portrait (#286): the links sit side by side under the goal bar, above the buttons.
      this.end.placeLinks(endCx(), goalBottom + 24, "row");
      return;
    }
    // 270 is the width of a core link button; the column's top lines up with the first button.
    this.end.placeLinks(L.END_PANEL.x + L.END_PANEL.w - SPACE.l - 135, endBtn1Y() - theme.shape.buttonHeight / 2, "column");
  }

  /** Leave the reward offer: show the Next day button alone. */
  private showNextStage(): void {
    this.rewardStage = false;
    const special = this.daily !== null || this.rush || this.shift;
    const last = this.dayIndex === DAYS.length - 1;
    this.setButton(this.primary, special ? "Back to title" : last ? "Play day 1" : "Next day", endButtonX(END_BTN_W), endBtn1Y(), false, "primary", END_BTN_W);
    this.showSpendButton();
  }

  /** The Upgrades button on day-end screens, with a badge when something can be bought. */
  private showSpendButton(): void {
    // After a cleared campaign day, a player with nothing bought yet gets one tap to buy Slower tide (#259).
    const special = this.daily !== null || this.rush || this.shift;
    this.spendOffer = this.state.status === "won" && !special ? firstBuyOffer(this.progress) : null;
    if (this.spendOffer) {
      const def = UPGRADES.find((u) => u.id === this.spendOffer)!;
      this.setButton(this.secondary, `Buy ${def.name}  ${def.levels[0]!.cost}`, endButtonX(END_BTN_W), endBtn2Y(), false, "secondary", END_BTN_W);
      return;
    }
    this.setButton(this.secondary, anyAffordable(this.progress) ? "Upgrades  NEW" : "Upgrades", endButtonX(END_BTN_W), endBtn2Y(), false, "secondary", END_BTN_W);
  }

  /** One tap, no ad: buy the offered first upgrade and say so; the button turns into Upgrades. */
  private buySpendOffer(): void {
    const id = this.spendOffer;
    if (!id || !buyUpgrade(this.progress, id)) return;
    saveProgress(this.game.storage, this.progress);
    this.sound.play("pop");
    this.overlayBody.text += `\nBought ${UPGRADES.find((u) => u.id === id)!.name}: ships wait 10% longer`;
    this.showSpendButton();
  }

  private async continueAfterDay(): Promise<void> {
    this.mode = "busy";
    const won = this.state.status === "won";
    const special = this.daily !== null || this.rush || this.shift;
    if (won && !special) this.dayIndex = this.dayIndex + 1 >= DAYS.length ? 0 : this.dayIndex + 1;
    // A won Rush day or daily harbour goes back to the title; the daily is over for today.
    if (won && special) this.daily = null;
    // The next day loads under the overlay and the midgame ad is part of that transition (a
    // natural break). Skipped after a loss and whenever the rewarded button was tapped in this break.
    this.loadDay(this.dayIndex);
    let gated = false;
    // RunBreaks decides when (and never lets an ad failure block play).
    if (shouldShowMidgame({ won, rewardedAttemptedThisBreak: this.rewardAttempted })) gated = await this.breaks.beforeNextRun();
    if (won && special) {
      this.loadDay(this.dayIndex);
      this.showTitle();
    } else this.toReady(gated);
  }

  private async claimReward(): Promise<void> {
    if (this.rewardUsed) return;
    this.mode = "busy";
    this.rewardAttempted = true;
    let granted = false;
    try {
      granted = await this.portal.rewardedBreak();
    } catch {
      granted = false;
    }
    if (granted) {
      this.rewardUsed = true;
      if (this.daily || this.rush) this.progress.coins += this.lastCoins;
      else addBonusCoins(this.progress, DAYS[this.dayIndex]!.id, this.lastCoins);
      saveProgress(this.game.storage, this.progress);
      this.overlayBody.text += `\nDoubled: +${this.lastCoins} more`;
    }
    // Rewarded used or declined by the ad: now the Next day button.
    this.showNextStage();
    this.mode = "dayEnd";
  }

  private pause(): void {
    this.mode = "paused";
    this.portal.gameplayStop();
    this.layoutPause();
  }

  /** The pause menu (also after a layout change, with the mode left alone). */
  private layoutPause(): void {
    const { OX, OY, W } = L;
    this.showOverlay("Paused", `${this.shift ? "Harbour shift" : this.daily ? "Daily harbour" : "Day " + (this.dayIndex + 1) + " · " + this.cfg.name}`, true);
    // Designed on the 1280x720 stage; in portrait (#286) the whole menu is shifted down to the stage centre (OX, OY).
    drawPanel(this.overlayPanel.clear(), theme, 340 + OX, 70 + OY, 600, 500);
    this.overlayBody.y = 720 * 0.37 + OY;
    this.prevDay.root.visible = this.nextDay.root.visible = this.upgradesButton.root.visible = this.rushButton.root.visible = this.dailyButton.root.visible = this.shiftButton.root.visible = false;
    this.setButton(this.primary, "Resume", W / 2, 720 * 0.55 + OY, false, "primary");
    this.setButton(this.secondary, "Home", W / 2, 720 * 0.72 + OY, false, "secondary");
  }

  /** Pause menu, Home: abandon this day's run and go back to the title screen. */
  private goHome(): void {
    this.daily = null;
    this.shift = false;
    this.loadDay(this.dayIndex);
    this.showTitle();
  }

  private resume(): void {
    // No ad here: in this set, ads only play on end-of-day buttons.
    this.overlay.visible = false;
    this.mode = "playing";
    this.fixed.reset();
    this.portal.gameplayStart();
  }

  /** Day 1: show a ghost hand dragging one crate onto its twin, until the first merge or Skip. */
  private updateTeach(dt: number): void {
    this.updateTeachShip(dt);
    if (this.mode !== "playing" || !this.teachMerge || this.teach.progress.taught) {
      this.teach.root.visible = false;
      return;
    }
    const pair = this.matchingPair();
    if (!pair) {
      this.teach.root.visible = false;
      return;
    }
    const from = slotCenter(pair[0]);
    const to = slotCenter(pair[1]);
    const cur = this.teach.progress.step;
    if (!this.teach.active || !cur || cur.kind !== "drag" || cur.from.x !== from.x || cur.from.y !== from.y || cur.to.x !== to.x || cur.to.y !== to.y) {
      this.teach.start([{ kind: "drag", from, to }]);
    }
    this.teach.root.visible = true;
    // Not while the player is already dragging a crate.
    if (this.view.drag) this.teach.root.visible = false;
    this.teach.update(dt);
  }

  /** Day 1, once the first merge is done: a ghost hand drags a crate a ship wants onto the ship zone, until the first delivery or Skip. */
  private updateTeachShip(dt: number): void {
    const overlay = this.teachShip;
    if (this.mode !== "playing" || !this.teachDeliver || this.teachMerge || overlay.progress.taught) {
      overlay.root.visible = false;
      return;
    }
    const s = this.state;
    const slot = deliverableSlot(s);
    if (slot < 0) {
      overlay.root.visible = false;
      return;
    }
    const from = slotCenter(slot);
    const to = { x: L.SHIP_ZONE.x + L.SHIP_ZONE.w / 2, y: L.SHIP_ZONE.y + L.SHIP_ZONE.h / 2 };
    const cur = overlay.progress.step;
    if (!overlay.active || !cur || cur.kind !== "drag" || cur.from.x !== from.x || cur.from.y !== from.y) {
      overlay.start([{ kind: "drag", from, to }]);
    }
    // Not while the player is already dragging a crate.
    overlay.root.visible = !this.view.drag;
    overlay.update(dt);
  }

  /** Two visible crates of the same tier (and line) that the demo can merge, or null. */
  private matchingPair(): [number, number] | null {
    const s = this.state;
    for (let i = 0; i < s.slots.length; i++) {
      if (!s.slots[i] || s.fog[i]! > 0) continue;
      for (let j = i + 1; j < s.slots.length; j++) {
        if (s.slots[j] === s.slots[i] && !(s.fog[j]! > 0)) return [i, j];
      }
    }
    return null;
  }

  // --- HUD --------------------------------------------------------------

  /**
   * On a tiny stage (a 315 px itch thumbnail is 0.25 of the design size) the header is about 9 px and Skip about 8 px, which
   * is unreadable. Below a stage scale of 0.34 they grow by up to 1.4x, so a thumbnail is closer to 12 px. Phones (0.5 and
   * up), desktop and portal iframes are unchanged. The 1.4 cap keeps the two header lines clear of the order sign.
   */
  override resize(): void {
    if (layoutKey(L) !== this.laidOut) this.relayout();
    const scale = this.game.stage.scale.x || 1;
    const k = Math.min(1.4, Math.max(1, 0.34 / scale));
    this.dayText.style.fontSize = 36 * k;
    this.shipText.style.fontSize = 40 * k;
    this.coinText.style.fontSize = 36 * k;
    this.dayText.position.set(24, 12);
    this.shipText.position.set(24, 12 + Math.round(36 * k * 1.2));
    this.teach.setSkipBoost(k);
    this.teachShip.setSkipBoost(k);
  }

  /**
   * The stage shape changed (the phone was turned, or the screen is a different height, #290). The day state is untouched: the sim
   * only knows slot numbers, so crates, ship, tide, coins and mode all carry over. A drag in progress is cancelled (its crate stays in its
   * slot), and a day in progress is paused so nothing is lost while the player looks at the new layout; every screen is laid out again.
   */
  private relayout(): void {
    this.laidOut = layoutKey(L);
    this.cancelDrag();
    this.view.relayout();
    this.placeHud();
    this.placeShop(false);
    this.hintPlateFor = "";
    if (this.mode === "playing") this.pause();
    else if (this.overlay.visible) {
      if (this.overlayKind === "title") this.layoutTitle();
      else if (this.overlayKind === "pause") this.layoutPause();
      else if (this.overlayKind === "dayEnd") this.layoutDayEnd();
    }
    if (this.shop.visible) this.refreshShop();
  }

  /** The day-end screen again for the current layout: panel, title, body, the two buttons and the goal and links. */
  private layoutDayEnd(): void {
    const e = L.END_PANEL;
    drawPanel(this.overlayPanel.clear(), theme, e.x, e.y, e.w, e.h);
    this.overlayTitle.position.set(endCx(), endTitleY());
    this.overlayBody.x = endCx();
    this.placeEndBody();
    // The first button of the stack is the main one, except at the rewarded offer, where the offer is above "No thanks".
    const upper = this.rewardStage ? this.secondary : this.primary;
    const lower = this.rewardStage ? this.primary : this.secondary;
    upper.move(endButtonX(upper.rect.w), endBtn1Y());
    if (lower.root.visible) lower.move(endButtonX(lower.rect.w), endBtn2Y());
    this.showEnd();
  }

  private buildHud(): void {
    this.hint.anchor.set(0.5);
    this.coinText.anchor.set(L.COIN_TEXT.anchorX, 0);
    this.hud.addChild(this.dayText, this.shipText, this.coinText, this.pauseButton, this.hintPlate, this.hint, this.teach.root, this.teachShip.root);

    this.overlayTitle.anchor.set(0.5);
    this.overlayBody.anchor.set(0.5);
    this.overlay.addChild(this.overlayDim, this.overlayPanel, this.overlayTitle, this.overlayBody, this.end.root);
    for (const btn of [this.primary, this.secondary, this.prevDay, this.nextDay, this.upgradesButton, this.rushButton, this.dailyButton, this.shiftButton]) this.overlay.addChild(btn.root);
    this.overlay.visible = false;
    this.upgradesButton.root.visible = this.rushButton.root.visible = this.dailyButton.root.visible = this.shiftButton.root.visible = false;

    // Upgrade shop layer.
    this.shop.addChild(this.shopDim, this.shopPanel, this.shopTitle, this.shopCoins);
    for (const [i, r] of this.shopRows.entries()) {
      this.shop.addChild(r.name, r.desc, r.pips);
      this.shop.addChild(this.buyButtons[i]!.root);
    }
    this.shop.addChild(this.shopBack.root);
    this.shop.visible = false;
    this.placeHud();
    this.placeShop(true);
  }

  /** Positions of the header, hint, buttons and the full-screen dimmer for the current layout. Safe to call again after a layout change. */
  private placeHud(): void {
    const { W, H } = L;
    this.dayText.position.set(24, 12);
    this.shipText.position.set(24, 56);
    this.coinText.anchor.set(L.COIN_TEXT.anchorX, 0);
    this.coinText.position.set(L.COIN_TEXT.x, L.COIN_TEXT.y);
    this.mute.place(W - 200, 8);
    this.hint.style.wordWrapWidth = L.HINT.wrap;
    this.hint.position.set(W / 2, L.HINT.y);
    const b = this.pauseRect;
    b.x = W - 100;
    this.pauseButton
      .clear()
      .roundRect(b.x, b.y, b.w, b.h, 18)
      .fill({ color: "#000000", alpha: 0.3 })
      .rect(b.x + 27, b.y + 22, 12, 44)
      .rect(b.x + 49, b.y + 22, 12, 44)
      .fill(colors.onPrimary);
    for (const t of [this.teach, this.teachShip]) {
      if (L.SKIP_AT) t.placeSkip(L.SKIP_AT.x, L.SKIP_AT.y);
      else t.place(W, H);
    }
    this.overlayDim.clear().rect(0, 0, W, H).fill({ color: colors.overlay, alpha: 0.75 });
    this.overlayTitle.position.set(W / 2, H * 0.2);
    this.overlayBody.position.set(W / 2, H * 0.44);
    // Portrait panels are narrower than the text could run, so long lines wrap there; landscape never wraps.
    this.overlayBody.style.wordWrap = L.BODY_WRAP !== null;
    if (L.BODY_WRAP !== null) this.overlayBody.style.wordWrapWidth = L.BODY_WRAP;
  }

  /** The shop layer for the current layout. `initial` also sets the buttons up (their labels come from `refreshShop`). */
  private placeShop(initial: boolean): void {
    const { W, H, SHOP } = L;
    this.shopDim.clear().rect(0, 0, W, H).fill({ color: colors.overlay, alpha: 0.75 });
    drawPanel(this.shopPanel.clear(), theme, 40, 14, W - 80, H - 28);
    this.shopTitle.position.set(W / 2, SHOP.titleY);
    this.shopCoins.anchor.set(SHOP.coins.anchorX, 0.5);
    this.shopCoins.position.set(SHOP.coins.x, SHOP.coins.y);
    this.shopRows.forEach((r, i) => {
      const y = SHOP.rowY + i * SHOP.rowStep;
      r.name.position.set(SHOP.rowX, y);
      r.desc.position.set(SHOP.rowX, y + 46);
      const buy = this.buyButtons[i]!;
      if (initial) this.setButton(buy, "", SHOP.buyX, y + SHOP.buyDy, false, "secondary");
      else buy.move(SHOP.buyX, y + SHOP.buyDy);
    });
    if (initial) this.setButton(this.shopBack, "Back", W / 2, H - 62, false, "primary");
    else this.shopBack.move(W / 2, H - 62);
  }

  // --- upgrade shop -----------------------------------------------------

  private openShop(from: "title" | "dayEnd"): void {
    this.shopFrom = from;
    this.shop.visible = true;
    this.mode = "upgrades";
    this.refreshShop();
  }

  private closeShop(): void {
    this.shop.visible = false;
    if (this.shopFrom === "title") {
      // Reload the day so the dock shows the new upgrades behind the title.
      this.loadDay(this.dayIndex);
      this.showTitle();
    } else {
      this.mode = "dayEnd";
      this.showSpendButton();
    }
  }

  private tapShop(p: { x: number; y: number }): void {
    const i = this.buyButtons.findIndex((b) => hit(b.rect, p));
    if (i < 0) return;
    const id = UPGRADES[i]!.id;
    if (buyUpgrade(this.progress, id)) {
      saveProgress(this.game.storage, this.progress);
      this.sound.play("pop");
    } else if (!isMaxed(this.progress, id)) this.sound.play("sad", 0.4);
    this.refreshShop();
  }

  private refreshShop(): void {
    const p = this.progress;
    this.shopCoins.text = `${balance(p)} coins`;
    UPGRADES.forEach((u, i) => {
      const row = this.shopRows[i]!;
      const level = levelOf(p, u.id as UpgradeId);
      const maxed = isMaxed(p, u.id as UpgradeId);
      row.name.text = u.name;
      row.desc.text = maxed ? `${u.levels[u.levels.length - 1]!.text}  (max)` : u.levels[level]!.text;
      // Level pips next to the name.
      const g = row.pips.clear();
      u.levels.forEach((_, k) => g.circle(row.name.x + 330 + k * 34, row.name.y + 22, 11).fill(k < level ? colors.accent : colors.surface).stroke({ color: colors.accent, width: 3, alpha: k < level ? 1 : 0.5 }));
      const b = this.buyButtons[i]!;
      const cost = nextCost(p, u.id as UpgradeId);
      const afford = canAfford(p, u.id as UpgradeId);
      this.setButton(b, maxed ? "Maxed" : `Buy · ${cost}`, b.rect.x + b.rect.w / 2, b.rect.y + b.rect.h / 2, false, afford && !maxed ? "primary" : "secondary");
      b.root.alpha = maxed ? 0.6 : afford ? 1 : 0.7;
    });
  }

  /** `small` is the compact pause panel; `titleColor` defaults to the accent. */
  private showOverlay(title: string, body: string, small = false, titleColor: string = colors.accent, dayEnd = false): void {
    const { OX, OY, W } = L;
    const cx = dayEnd ? endCx() : W / 2;
    this.overlayKind = small ? "pause" : dayEnd ? "dayEnd" : "other";
    // The play hint sits at the bottom of the screen and peeked out under the left edge of the end panel; the next day's toReady shows it again.
    if (dayEnd) this.hint.visible = false;
    this.overlayDim.visible = true;
    // The dimmer is drawn once at alpha 0.75; scale it down on day-end screens so the ship shows through.
    this.overlayDim.alpha = dayEnd ? END_DIM_ALPHA / 0.75 : 1;
    this.overlayTitle.position.set(cx, dayEnd ? endTitleY() : 720 * 0.2 + OY);
    this.overlayBody.x = cx;
    this.overlayTitle.text = title;
    this.overlayTitle.style.fill = titleColor;
    this.overlayBody.text = body;
    this.overlay.visible = true;
    this.end.hide();
    this.primary.root.visible = true;
    const g = this.overlayPanel.clear();
    if (small) drawPanel(g, theme, 340 + OX, 70 + OY, 600, 380);
    else if (dayEnd) drawPanel(g, theme, L.END_PANEL.x, L.END_PANEL.y, L.END_PANEL.w, L.END_PANEL.h);
    else drawPanel(g, theme, L.PANEL.x, L.PANEL.y, L.PANEL.w, L.PANEL.h);
  }

  private setButton(b: Btn, label: string, cx: number, cy: number, video: boolean, kind: ButtonKind, w?: number): void {
    b.set(label, cx, cy, kind, video, w);
  }

  private updateHud(): void {
    const s = this.state;
    this.hud.visible = this.mode !== "title";
    setText(this.dayText, this.shift ? "Harbour shift" : this.daily ? "Daily harbour" : `Day ${this.dayIndex + 1}/${DAYS.length} · ${this.cfg.name}`);
    const shipNo = Math.min(s.orders.length, s.shipsDone + 1);
    setText(this.shipText, this.shift ? `Ship ${s.shipsDone + 1}` : `Ship ${shipNo} of ${s.orders.length}`);
    setText(this.coinText, `${s.coins} coins`);
    if (this.tipUntil > 0 && this.time > this.tipUntil && !this.teachMerge) {
      this.hint.visible = false;
      this.tipUntil = 0;
    }
    this.hintPlate.visible = this.hint.visible;
    if (this.hint.visible) {
      const key = `${this.hint.text}|${this.hint.width}`;
      if (key !== this.hintPlateFor) {
        this.hintPlateFor = key;
        const w = this.hint.width + 48;
        const h = this.hint.height + 16;
        drawPanel(this.hintPlate.clear(), theme, this.hint.x - w / 2, this.hint.y - h / 2, w, h);
      }
      this.hintPlate.alpha = this.hint.alpha = 0.8 + 0.2 * Math.sin(this.time * 4);
    }
  }
}

function hit(r: { x: number; y: number; w: number; h: number }, p: { x: number; y: number }): boolean {
  return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
}

function clampDay(i: number): number {
  return Math.max(0, Math.min(DAYS.length - 1, Math.floor(i)));
}

function setText(t: Text, value: string): void {
  if (t.text !== value) t.text = value;
}
