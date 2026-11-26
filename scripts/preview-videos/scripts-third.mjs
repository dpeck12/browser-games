// Play scripts for the third-set games (quality framework line 17, #164), added to FOCUS and SCRIPTS by scripts.mjs.
// Positions are 1280x720 design units, read from each game's play.ts and a probe screenshot
// (scripts/preview-videos/probe.mjs). Each script shows movement and the main mechanic, not perfect play.
// `query` (optional) is appended to the URL; `shotAt` is the second the static cover screenshot is taken.

/** Click a button by its label, retrying while the scene is still loading (Play ignores clicks until the SDK is ready). */
async function press(c, re, tries = 6) {
  for (let i = 0; i < tries; i++) {
    if (await c.clickText(re)) {
      await c.sleep(700);
      const still = await c.page?.evaluate((s) => window.__bg.texts().some((t) => new RegExp(s, "i").test(t.text.trim())), re.source);
      if (!still) return true;
    } else await c.sleep(500);
  }
  return false;
}
const AGAIN = /^(retry|play again|again|try again|rematch|next|next level|next round|next course|continue|replay|go|drive again)$/i;
const cyc = (list, step) => list[step % list.length];

// Design-unit centres of the Wet Paint board (4x4 tiles, 84 apart) and Blast Chain board (7x7, 88 apart).
const wp = (col, row) => [514 + col * 84, 264 + row * 84];
const bc = (col, row) => [351 + 88 * col + 44, 52 + 88 * row + 44];

export function addThirdSet(FOCUS, SCRIPTS) {
  Object.assign(FOCUS, {
    "one-touch": { cx: 460 },
    "abyss-serpent": { cx: 620 },
    "ragdoll-duel": { cx: 640 },
    "stunt-builder": { cx: 420 },
    demolition: { cx: 560 },
    "wet-paint": { cx: 640 },
    "moonlit-fang": { cx: 400 },
    territory: { cx: 640 },
    "perfect-drop": { cx: 640 },
    "sprout-empire": { cx: 620 },
    "hold-still": { cx: 640 },
    "blast-chain": { cx: 640 },
    "block-spin": { cx: 640 },
    "tidal-merge": { cx: 640 },
    "wobble-wheels": { cx: 640 },
  });

  Object.assign(SCRIPTS, {
    // Gust: hold to rise, let go to fall. Pulse the hold so the kite bobs.
    "one-touch": {
      shotAt: 4,
      enter: async (c) => {
        await c.sleep(300);
      },
      act: async (c, step) => {
        if (await c.clickText(AGAIN)) return c.sleep(700);
        await c.hold([640, 360], cyc([380, 260, 330, 200], step));
        await c.sleep(cyc([260, 340, 200, 300], step));
      },
    },

    // Abyss Serpent: arrow keys turn the snake. The head starts mid-board heading right and moves every 0.2 s, so it
    // dies at the wall within a second if left alone. Enter pauses the game the moment Play is pressed; the first act
    // step resumes it and starts a clock. Then one turn every 0.4 s (down, left, up, right) walks a ring of 8 cells
    // round a 2x2 block, 2 moves per key. On death press Retry; the new run is paused and restarted the same way.
    "abyss-serpent": {
      shotAt: 6,
      frame: { cx: 620, cy: 340, h: 500 },
      enter: async (c) => {
        await press(c, /^play$/i);
        await c.key("Escape");
        c.state = { started: false, t0: 0, next: 0 };
      },
      act: async (c, step) => {
        const s = c.state;
        if (!s.started) {
          await c.key("Escape"); // resume
          s.started = true;
          s.t0 = Date.now();
          s.next = 0;
          return;
        }
        if (step % 12 === 11 && (await c.clickText(/^retry$/i))) {
          await c.sleep(300);
          await c.key("Escape");
          await c.sleep(150);
          await c.key("Escape");
          s.t0 = Date.now();
          s.next = 0;
          return;
        }
        const keys = ["ArrowDown", "ArrowLeft", "ArrowUp", "ArrowRight"];
        if (Date.now() - s.t0 >= 100 + 400 * s.next) {
          await c.key(keys[s.next % 4]);
          s.next++;
        } else await c.sleep(15);
      },
    },

    // Floppy Knights: tap to start the round, tap to swing, hold to brace.
    "ragdoll-duel": {
      shotAt: 1.5, // both knights still standing
      enter: async (c) => {
        await c.sleep(400);
        await c.click([640, 400]);
        await c.sleep(2200);
      },
      act: async (c, step) => {
        if (await c.clickText(AGAIN)) return c.sleep(1200);
        if (step % 4 === 3) await c.hold([640, 400], 650);
        else await c.click([640, 400]);
        await c.sleep(cyc([650, 900, 500], step));
      },
    },

    // Scrapyard Climb: hold the right half to drive, the left half to brake.
    "stunt-builder": {
      shotAt: 6,
      enter: async (c) => {
        await c.sleep(400);
      },
      act: async (c, step) => {
        if (await c.clickText(AGAIN)) return c.sleep(1000);
        await c.hold([1000, 420], cyc([1500, 900, 1800], step));
        if (step % 3 === 1) await c.hold([300, 420], 300);
      },
    },

    // Topple Crew: drag two charges onto the tower, then Detonate.
    demolition: {
      shotAt: 9,
      titleTop: true,
      frame: { cx: 560, cy: 470, h: 440 },
      enter: async (c) => {
        await c.sleep(400);
      },
      act: async (c, step) => {
        const s = step % 8;
        if (s === 0) await c.drag([64, 648], [478, 592]);
        else if (s === 1) await c.drag([64, 648], [478, 530]);
        else if (s === 2) await c.click([1126, 648]);
        else if (s === 3) await c.sleep(3500);
        else if (s === 4) await c.clickText(AGAIN);
        await c.sleep(s < 2 ? 900 : 500);
      },
    },

    // Wet Paint: step through every open tile of level 1 once, never onto wet paint. Start tile is column 3, row 2.
    "wet-paint": {
      shotAt: 4,
      frame: { cx: 640, cy: 390, h: 400 },
      enter: async (c) => {
        await press(c, /^play$/i);
        await c.sleep(700);
      },
      act: async (c, step) => {
        const path = [[3, 3], [2, 3], [2, 2], [1, 2], [0, 2], [0, 1], [0, 0], [1, 0], [1, 1], [2, 1], [2, 0], [3, 0]]; // [col, row]
        if (step < path.length) {
          await c.click(wp(...path[step]));
          await c.sleep(480);
        } else if (!(await c.clickText(AGAIN))) await c.sleep(600);
        else await c.sleep(900);
      },
    },

    // Moonlit Fang: tap to hop up a roof, hold to drop.
    "moonlit-fang": {
      shotAt: 3, // early: a bat usually ends the run by 6 s
      titleTop: true,
      enter: async (c) => {
        await press(c, /^play$/i);
        await c.sleep(500);
      },
      act: async (c, step) => {
        if (await c.clickText(AGAIN)) return c.sleep(900);
        if (step % 5 === 4) await c.hold([640, 400], 450);
        else await c.click([640, 400]);
        await c.sleep(cyc([520, 700, 460], step));
      },
    },

    // Isle Rivals: drag from your town (left) to linked towns to send troops.
    territory: {
      shotAt: 7,
      enter: async (c) => {
        await c.clickText(/tap to begin/i);
        await c.sleep(900);
      },
      act: async (c, step) => {
        const moves = [[[220, 402], [430, 303]], [[220, 402], [640, 420]], [[430, 303], [640, 420]], [[220, 402], [430, 303]], [[640, 420], [850, 303]]];
        const [a, b] = cyc(moves, step);
        await c.drag(a, b);
        await c.sleep(1500);
      },
    },

    // Perfect Drop: tap to drop the swinging block onto the tower.
    "perfect-drop": {
      shotAt: 6,
      titleTop: true,
      enter: async (c) => {
        await press(c, /^play$/i);
        await c.sleep(500);
      },
      act: async (c, step) => {
        if (await c.clickText(AGAIN)) return c.sleep(900);
        await c.click([640, 400]);
        await c.sleep(cyc([1150, 1000, 1300, 900], step));
      },
    },

    // Sprout Empire: tap the plots to harvest, buy a plot now and then.
    "sprout-empire": {
      shotAt: 7,
      frame: { cx: 420, cy: 290, h: 560 },
      enter: async (c) => {
        await press(c, /^play$/i);
        await c.sleep(700);
      },
      act: async (c, step) => {
        const plots = [[144, 245], [316, 245], [488, 245], [144, 410], [316, 410], [488, 410]];
        await c.click(cyc(plots.slice(0, 3 + (step > 25 ? 3 : 0)), step));
        if (step === 22 || step === 45) await c.click([1040, 196]);
        if (step === 60) await c.click([1040, 297]);
        await c.sleep(300);
      },
    },

    // Hold Still: drag to move, stand still to shoot. Move, stop, move the other way.
    "hold-still": {
      shotAt: 8,
      enter: async (c) => {
        await press(c, /^play$/i);
        await c.sleep(600);
      },
      act: async (c, step) => {
        if (await c.clickText(AGAIN)) return c.sleep(900);
        const d = [[[640, 420], [760, 380]], [[640, 380], [520, 440]], [[640, 400], [650, 300]], [[640, 400], [560, 500]]];
        const [a, b] = cyc(d, step);
        await c.hold(a, 550, b);
        await c.sleep(1100);
      },
    },

    // Blast Chain: drop sparks on the practice board; bombs set each other off.
    "blast-chain": {
      shotAt: 0.1, // after the first spark and its chain, before the board is cleared
      enter: async (c) => {
        await press(c, /^practice board$/i);
        await c.sleep(700);
      },
      act: async (c, step) => {
        const taps = [[2, 0], [5, 1], [1, 2], [5, 3], [3, 4], [5, 5], [3, 1], [0, 3]];
        if (step < taps.length) await c.click(bc(...taps[step]));
        else if (!(await c.clickText(/^reset$/i))) await c.sleep(500);
        await c.sleep(1700);
      },
    },

    // Block Spin: drag pieces from the tray onto the bottom rows of the board.
    "block-spin": {
      shotAt: 9,
      titleTop: true,
      frame: { cx: 640, cy: 380, h: 620 },
      enter: async (c) => {
        await press(c, /^play$/i);
        await c.sleep(800);
      },
      act: async (c, step) => {
        // Tray pieces at x 1148, y 196/360/523. The held piece floats 130 above the finger (LIFT), so drop 130 + half a row lower.
        // Board: x 320.., y 40.., cell 80.
        const slots = [
          [[1148, 196], [640, 40 + 80 * 7 + 130 + 40]],
          [[1148, 360], [440, 40 + 80 * 5 + 130 + 80]],
          [[1148, 523], [640, 40 + 80 * 6 + 130 + 40]],
        ];
        const [a, b] = slots[step % 3];
        await c.drag(a, b);
        await c.sleep(1400);
        if (await c.clickText(AGAIN)) await c.sleep(800);
      },
    },

    // Wobble Wheels (3D, DOM menus): Play, pick the first course, hold anywhere to drive, let go to land.
    "wobble-wheels": {
      shotAt: 6,
      frame: { cx: 480, cy: 410, h: 600 },
      enter: async (c) => {
        await press(c, /^play$/i);
        await c.sleep(500);
        await c.page.click(".level");
        await c.sleep(1500);
      },
      act: async (c, step) => {
        if (await c.clickText(AGAIN)) return c.sleep(1200);
        await c.hold([800, 420], cyc([1600, 1100, 2000], step));
        await c.sleep(cyc([350, 200, 500], step));
      },
    },

    // Tidal Merge: press inside the jar area (y 690 did not register), slide to aim, let go to drop; matching sea creatures merge.
    "tidal-merge": {
      shotAt: 9,
      titleTop: true,
      frame: { cx: 700, cy: 370, h: 660 },
      enter: async (c) => {
        await press(c, /^play$/i);
        await c.sleep(700);
      },
      act: async (c, step) => {
        // not AGAIN: the HUD label "next" would match it and the click would move the aim
        if (await c.clickText(/^(play again|again)$/i)) return c.sleep(900);
        // Keyboard aim (Left/Right nudge the aim, Space drops).
        await c.key(cyc(["ArrowRight", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight"], step), cyc([300, 500, 150, 250, 400], step));
        await c.key("Space");
        await c.sleep(750);
      },
    },
  });
}
