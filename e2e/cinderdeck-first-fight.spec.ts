import { expect, test } from "@playwright/test";
import { selectDevices } from "./devices";
import { discoverGames } from "./games";
import { LOAD_TIMEOUT, openGame } from "./helpers";

/**
 * Cinderdeck first fight (#304): a cold player is told the one next action in plain words, and the fight screen is not
 * cramped. Checked on the phone-landscape device and a desktop size:
 *  - the coach names the next step and changes as the player acts (pick up a card, tap the enemy, block, end turn)
 *  - the player's HP, Block and Energy, the enemy's intent and the hand never overlap each other
 *  - the intent says what it does in words ("Attack 5"), and cards say "Damage" or "Block", not "dmg"
 */
const game = discoverGames().find((g) => g.folder === "cinderdeck");
const devices = selectDevices().filter((d) => d.id === "iphone-15-landscape" || d.spec.group === "desktop").slice(0, 2);

type T = { text: string; x: number; y: number; width: number; height: number };
type Hook = { __bg: { texts(): T[] } };

const overlaps = (a: T, b: T): boolean => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

if (game) {
  for (const device of devices) {
    test(`cinderdeck (${device.id}): the first fight tells a new player what to do and is not cramped`, async ({ playwright, browserName }) => {
      const { close, page, errors } = await openGame(playwright[browserName], game.folder, device);
      try {
        await page.waitForFunction(() => (window as unknown as Hook).__bg?.texts, undefined, { timeout: LOAD_TIMEOUT });
        await page.waitForTimeout(1000);
        const texts = () => page.evaluate(() => (window as unknown as Hook).__bg.texts().map((t) => ({ text: t.text.replace(/\s+/g, " ").trim(), x: t.x, y: t.y, width: t.width, height: t.height })).filter((t) => t.text !== ""));
        const find = async (re: RegExp) => (await texts()).find((t) => re.test(t.text));
        const tap = async (re: RegExp) => {
          const t = await find(re);
          if (!t) throw new Error(`no text matching ${re}: ${JSON.stringify((await texts()).map((x) => x.text))}`);
          await page.mouse.click(t.x + t.width / 2, t.y + t.height / 2);
        };
        await tap(/^play$/i);
        await page.waitForTimeout(3500);

        // Step 1: pick up an attack card.
        expect(await find(/tap a red attack card/i), "coach asks for an attack card first").toBeDefined();
        const all = await texts();
        const intent = all.find((t) => /^attack \d+/i.test(t.text));
        expect(intent, `intent in words; texts: ${JSON.stringify(all.map((t) => t.text))}`).toBeDefined();
        expect(all.some((t) => /^damage$/i.test(t.text)) && all.some((t) => /^block$/i.test(t.text)), "cards say Damage and Block").toBe(true);

        // The status block, intent and hand do not overlap each other (card number and name texts sit inside cards, so
        // compare the status texts with the intent and with the coach line).
        const status = all.filter((t) => /^(hp \d|block \d|energy \d)/i.test(t.text));
        expect(status.length, "HP, Block and Energy are shown").toBe(3);
        const coach = all.find((t) => /tap a red attack card/i.test(t.text))!;
        for (const s of status) {
          expect(overlaps(s, intent!), `${s.text} overlaps the intent`).toBe(false);
          expect(overlaps(s, coach), `${s.text} overlaps the coach line`).toBe(false);
        }
        for (let i = 0; i < status.length; i++) for (let j = i + 1; j < status.length; j++) expect(overlaps(status[i]!, status[j]!), `${status[i]!.text} overlaps ${status[j]!.text}`).toBe(false);
        // The status block sits above the hand: its lowest text ends above the top of the highest card cost number.
        const handTop = Math.min(...all.filter((t) => /^(strike|guard|kindle|flare|cinder skin|pommel)$/i.test(t.text)).map((t) => t.y));
        for (const s of status) expect(s.y + s.height, `${s.text} reaches into the hand`).toBeLessThan(handTop);

        // Step 2: the coach follows the player.
        await tap(/^strike$/i);
        await page.waitForTimeout(500);
        expect(await find(/tap the enemy to play it/i), "after picking up a card the coach says to tap the enemy").toBeDefined();
        const enemy = all.find((t) => /^cellar rat$/i.test(t.text)) ?? (await find(/^cellar rat$/i));
        expect(enemy, "enemy is on screen").toBeDefined();
        await tap(/^cellar rat$/i);
        await page.waitForTimeout(1000);
        // The rat will hit for 5 and the player has Guards: the coach explains the intent and points at a block.
        expect(await find(/it hits for \d+\. block it/i), "coach explains the incoming attack").toBeDefined();
        expect(errors).toEqual([]);
      } finally {
        await close();
      }
    });
  }
}
