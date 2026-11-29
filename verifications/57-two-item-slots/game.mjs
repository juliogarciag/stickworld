/* global window */
/**
 * What the scripts of this ticket share: a dev server with a page on it, and the moves of a player
 * that holds the airplane and comes to the spear's letter.
 */
import { chromium } from 'playwright';
import path from 'node:path';
import { PROOF, getLastLines, start, waitFor, waitForPort } from './lib.mjs';

/** CSS pixels; the page opens at a pixel ratio of 1 so screen, device and CSS pixels agree. */
export const VIEWPORT = { width: 1280, height: 720 };

/**
 * Starts `PORT=<port> pnpm dev` in `cwd` and opens the game in Chromium. Throws when the server
 * does not come up. `close()` stops both.
 */
export async function openGame(port, cwd) {
  const devServer = start('pnpm', ['dev'], { env: { PORT: String(port) }, cwd });
  const ready =
    (await waitForPort(port)) &&
    (await waitFor("the dev server's ready line", {
      read: () => devServer.output.includes(`localhost:${port}/`),
      until: Boolean,
    }).catch(() => false));
  if (!ready) {
    devServer.stop();
    throw new Error(`dev server did not start: ${getLastLines(devServer.output)}`);
  }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && pageErrors.push(message.text()));
  await page.goto(`http://localhost:${port}/`);
  await page.waitForFunction(() => window.__game && window.__game.sim.tick > 10, null, {
    timeout: 15000,
  });
  return {
    page,
    pageErrors,
    async close() {
      await browser.close();
      devServer.stop();
    },
  };
}

/** What the sim says the stick man holds, what the keys would do and what lies about. */
export function readHeld(page) {
  return page.evaluate(() => {
    const api = window.__game;
    const names = new Map(api.defs.map((def) => [def.id, def.name]));
    return {
      tick: api.sim.tick,
      slots: api.getItemSlots().map((itemSlot) => ({
        slot: itemSlot.slot,
        item: itemSlot.itemDefId === null ? null : names.get(itemSlot.itemDefId),
        isSelected: itemSlot.isSelected,
        isKeyShown: itemSlot.isKeyShown,
        onPage: itemSlot.onPage,
      })),
      itemUse: api.getItemUse(),
      canSwitchItemUse: api.canSwitchItemUse(),
      wouldMake: api.getCrafting().canMake?.name ?? null,
      knownRecipes: api.getCrafting().knownRecipes.map((recipe) => recipe.name),
      interaction: api.getInteraction(),
      letters: api.getLetters().map((letter) => letter.recipeDefId ?? letter.teaches),
      spareItems: api.getSpareItems().length,
      stickMan: { action: api.getStickMan().action, x: api.getStickMan().feet.x },
      airplaneInWorld: api.getAirplane()?.state ?? null,
    };
  });
}

/** Presses a key the way a person does and waits for the sim to have taken it. */
export async function press(page, key) {
  const before = await page.evaluate(() => window.__game.sim.tick);
  await page.keyboard.press(key, { delay: 40 });
  await page.waitForFunction((tick) => window.__game.sim.tick > tick + 3, before);
}

/**
 * Puts the stick man on the floor at `x` metres, everything else as it is: what the owner did
 * with the movement panel's speed, in one step.
 */
export async function standAt(page, x) {
  await page.evaluate((standX) => {
    const api = window.__game;
    const snapshot = api.takeSnapshot();
    api.loadSnapshot({
      ...snapshot,
      slices: { ...snapshot.slices, player: { ...snapshot.slices.player, x: standX } },
    });
  }, x);
  await page.waitForFunction(
    (standX) => Math.abs(window.__game.getStickMan().feet.x - standX) < 0.01,
    x,
  );
  await page.waitForTimeout(150);
}

/** Where the level's letter that teaches `recipeName` lies, in metres. */
export function findLetter(page, recipeName) {
  return page.evaluate(
    (name) => {
      const api = window.__game;
      // Since "the letter is the paper" (#56) a letter says its recipe by id; before, by name.
      const getTaught = (letter) =>
        letter.teaches ?? api.defs.find((def) => def.id === letter.recipeDefId)?.name;
      return api.getLetters().find((letter) => getTaught(letter) === name).position.x;
    },
    recipeName,
  );
}

/**
 * With the real keys: reads the airplane's letter, puts it away and folds the paper. The stick man
 * holds the airplane afterwards.
 */
export async function foldAirplane(page) {
  await standAt(page, (await findLetter(page, 'paper airplane')) - 0.2);
  await press(page, 'k');
  await press(page, 'k');
  await press(page, 'j');
}

export function takeScreenshot(page, name) {
  return page.screenshot({ path: path.join(PROOF, name) });
}

/** The names of the items in the slots, in order. */
export function getItems(held) {
  return held.slots.map((itemSlot) => itemSlot.item);
}
