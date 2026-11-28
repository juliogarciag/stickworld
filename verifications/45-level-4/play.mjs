/* global window */
/**
 * What the scripts of this folder share: a dev server and a page on it, and the moves of a player
 * (hold a key until something is true in the sim, press a key once), with what the sim says read
 * through `window.__game`. Keys are pressed the way a person presses them, through the keyboard.
 */
import { chromium } from 'playwright';
import path from 'node:path';
import { PROOF, check, getLastLines, start, waitFor, waitForPort } from './lib.mjs';

/** CSS pixels; the page opens at a pixel ratio of 1 so screen, device and CSS pixels agree. */
const VIEWPORT = { width: 1280, height: 720 };

/**
 * Starts `PORT=<port> pnpm dev` (on `level` when given) and opens the game in Chromium. Gives the
 * page, the errors the page reported so far, and `close`, which stops both.
 */
export async function openGame({ port, level, results }) {
  const env = { PORT: String(port), ...(level === undefined ? {} : { VITE_LEVEL: String(level) }) };
  const devServer = start('pnpm', ['dev'], { env });
  const ready =
    (await waitForPort(port)) &&
    (await waitFor("the dev server's ready line", {
      read: () => devServer.output.includes(`localhost:${port}/`),
      until: Boolean,
    }).catch(() => false));
  results.push(
    check(
      'dev server up, started by this run',
      ready,
      ready ? undefined : getLastLines(devServer.output),
    ),
  );
  if (!ready) {
    devServer.stop();
    throw new Error('nothing to open');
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

/** Everything a check reads, as the sim has it on this frame. */
export function readGame(page) {
  return page.evaluate(() => {
    const api = window.__game;
    const nameOf = (defId) => api.defs.find((def) => def.id === defId)?.name ?? null;
    const slot = api.getItemSlots()[0];
    const crafting = api.getCrafting();
    return {
      tick: api.sim.tick,
      level: api.level.id,
      levelName: api.level.name,
      levelStart: api.level.start,
      floor: api.level.floor,
      enemyPost: api.level.enemies?.[0]?.position.x ?? null,
      stickMan: api.getStickMan(),
      flag: api.getFlag(),
      ending: api.getEnding(),
      held: slot ? nameOf(slot.itemDefId) : null,
      itemUse: api.getItemUse(),
      wouldMake: crafting.canMake?.name ?? null,
      couldMakeInstead: crafting.couldMakeInstead?.name ?? null,
      canSwitchItemUse: api.canSwitchItemUse(),
      interaction: api.getInteraction(),
      letter: api.getLetter() ?? null,
      fallenItem: api.getFallenItem() ?? null,
      flyingHint: api.getFlyingHint(),
      airplane: api.getAirplane() ?? null,
      spear: api.getSpear() ?? null,
      enemies: api.getEnemies(),
      notes: api.getNotes(),
      pageTurn: api.getPageTurn(),
      inView: api.getLevelInView(),
    };
  });
}

/**
 * Waits until `isTrue` holds in the page, looked at every frame, so a key can be let go of within a
 * frame of it. `isTrue` runs in the page with `argument`.
 */
export function until(page, isTrue, argument, timeout = 20000) {
  return page.waitForFunction(isTrue, argument, { polling: 'raf', timeout });
}

/** Holds `key` down until `isTrue` holds in the page, then lets go of it. */
export async function holdUntil(page, key, isTrue, argument) {
  await page.keyboard.down(key);
  try {
    await until(page, isTrue, argument);
  } finally {
    await page.keyboard.up(key);
  }
}

/** Presses `key` once and waits for the sim to have run a few ticks with it. */
export async function press(page, key) {
  const { tick } = await readGame(page);
  await page.keyboard.press(key);
  await until(page, (after) => window.__game.sim.tick >= after, tick + 3);
}

/** A full jump: the jump key held from take-off until the stick man is down again. */
export async function jump(page) {
  await page.keyboard.down('Space');
  try {
    await until(page, () => window.__game.getStickMan().action === 'jumping');
    await until(page, () => window.__game.getStickMan().action !== 'jumping');
  } finally {
    await page.keyboard.up('Space');
  }
}

/** Waits `seconds` of the sim's own time. */
export async function waitSimSeconds(page, seconds) {
  const target = await page.evaluate(
    (wait) => window.__game.sim.tick + Math.round(wait / window.__game.sim.dt),
    seconds,
  );
  await until(page, (tick) => window.__game.sim.tick >= tick, target);
}

/** Takes a screenshot into the proof folder. */
export function shoot(page, name) {
  return page.screenshot({ path: path.join(PROOF, name) });
}

/** Holds → until the letter can be read and reads it. Gives the game with the letter held up. */
export async function readLetterAhead(page) {
  await holdUntil(page, 'ArrowRight', () => window.__game.getInteraction() === 'read');
  await press(page, 'k');
  const reading = await readGame(page);
  return reading;
}

/**
 * With the spear in hand: holds → and thrusts once, when the enemy that comes is a little further
 * than the spear's point held ready, which is what a player sees. Keeps → held; the caller lets go.
 * Gives how far apart the two were, middle to middle, on the frame the key was pressed.
 */
export async function walkAndThrustAtEnemy(page) {
  await page.keyboard.down('ArrowRight');
  const seen = await until(page, () => {
    const api = window.__game;
    const enemy = api.getEnemies()[0];
    const spear = api.getSpear();
    if (!enemy || !spear) {
      return false;
    }
    const nearSide = enemy.position.x - enemy.width / 2;
    const isCloseEnough = nearSide - spear.tip.x <= enemy.width / 2;
    return isCloseEnough ? { apart: enemy.position.x - api.getStickMan().feet.x } : false;
  });
  await page.keyboard.press('j');
  return (await seen.jsonValue()).apart;
}

/** Holds → until the flag is reached, and lets go. */
export async function walkToFlag(page) {
  await holdUntil(page, 'ArrowRight', () => window.__game.getFlag().isReached);
}

/** Says where a run stopped: the line of `script` it was on and what the sim had then. */
export async function describeFailure(error, script, game) {
  const where = String(error.stack)
    .split('\n')
    .find((line) => line.includes(script));
  const now = game ? await readGame(game.page).catch(() => null) : null;
  return (
    `${where?.trim()}; level ${now?.level}, ${now?.stickMan.action} at x = ${now?.stickMan.feet.x}, ` +
    `holding ${now?.held}, J ${now?.itemUse}, K ${now?.interaction}`
  );
}
