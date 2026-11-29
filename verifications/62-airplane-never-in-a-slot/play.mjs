/* global window */
/**
 * How the scripts of this folder play the game: the page opened on a dev server, the sim read
 * through `window.__game`, and the keys pressed as a player presses them.
 */
import { chromium } from 'playwright';
import path from 'node:path';
import { PROOF, check, getLastLines, start, waitFor, waitForPort } from './lib.mjs';

/** CSS pixels; the page opens at a pixel ratio of 1 so screen, device and CSS pixels agree. */
const VIEWPORT = { width: 1280, height: 720 };

/**
 * Starts `PORT=<port> pnpm dev` in `cwd` (this worktree unless said), opens the game on `level`
 * (the first of the game unless said) and gives the page with what stops it all.
 */
export async function openGame(options) {
  const { port, results } = options;
  const pageErrors = [];
  const devServer = start('pnpm', ['dev'], { cwd: options.cwd, env: { PORT: String(port) } });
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

/** Everything a check reads, as the sim's view functions give it right now. */
export function readGame(page) {
  return page.evaluate(() => {
    const api = window.__game;
    const airplane = api.getAirplane();
    const spear = api.getSpear();
    return {
      tick: api.sim.tick,
      level: api.level.id,
      stickMan: api.getStickMan(),
      airplane: airplane ?? null,
      slots: api.getItemSlots().map((slot) => ({
        slot: slot.slot,
        itemDefId: slot.itemDefId,
        isSelected: slot.isSelected,
        isKeyShown: slot.isKeyShown ?? false,
      })),
      heldItem: api.getHeldItem ? api.getHeldItem() : null,
      itemUse: api.getItemUse(),
      interaction: api.getInteraction(),
      canSwitchItemUse: api.canSwitchItemUse(),
      crafting: api.getCrafting(),
      flyingHint: api.getFlyingHint(),
      letters: api.getLetters().map((letter) => ({
        defId: letter.defId,
        x: letter.position.x,
        isBeingRead: letter.isBeingRead,
      })),
      spareItems: api.getSpareItems(),
      spear: spear ? { action: spear.action } : null,
      enemies: api.getEnemies().map((enemy) => ({ x: enemy.position.x, torn: enemy.torn })),
      flag: api.getFlag(),
    };
  });
}

/** What the level says, read from the page: its floor lines, its gaps and what is placed on it. */
export function readLevel(page) {
  return page.evaluate(() => {
    const { level, defs } = window.__game;
    const gaps = level.floor.slice(1).map((line, index) => ({
      start: level.floor[index].end.x,
      end: line.start.x,
    }));
    const getName = (id) => defs.find((def) => def.id === id)?.name ?? null;
    return {
      id: level.id,
      start: level.start,
      floor: level.floor,
      gaps,
      placements: level.placements.map((placement) => ({
        defId: placement.defId,
        name: getName(placement.defId),
        x: placement.position.x,
      })),
      enemies: (level.enemies ?? []).map((enemy) => enemy.position.x),
      itemNames: Object.fromEntries(defs.map((def) => [def.id, def.name])),
    };
  });
}

/** Waits until the sim has stepped `ticks` more times. */
export async function waitTicks(page, ticks) {
  const from = await page.evaluate(() => window.__game.sim.tick);
  await page.waitForFunction(
    (target) => window.__game.sim.tick >= target,
    from + ticks,
    { polling: 'raf', timeout: 15000 },
  );
}

/** Presses `key` once, as a tap, and lets the sim hear it. */
export async function pressKey(page, key) {
  await page.keyboard.press(key);
  await waitTicks(page, 3);
}

/** Holds the walk key until the stick man's feet are at `x`, then lets go. */
export async function walkTo(page, x) {
  const from = await page.evaluate(() => window.__game.getStickMan().feet.x);
  const isRight = x > from;
  const key = isRight ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(key);
  await page.waitForFunction(
    (target) => {
      const feet = window.__game.getStickMan().feet;
      return target.isRight ? feet.x >= target.x : feet.x <= target.x;
    },
    { x, isRight },
    { polling: 'raf', timeout: 60000 },
  );
  await page.keyboard.up(key);
  await waitTicks(page, 3);
}

/**
 * Walks right up to `gap` and jumps it with the up key held, taking off `beforeEdge` metres before
 * the edge, and stops on the far side.
 */
export async function jumpOver(page, gap, beforeEdge) {
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(
    (takeOff) => window.__game.getStickMan().feet.x >= takeOff,
    gap.start - beforeEdge,
    { polling: 'raf', timeout: 60000 },
  );
  await page.keyboard.down('ArrowUp');
  await page.waitForFunction(
    (end) => {
      const stickMan = window.__game.getStickMan();
      return stickMan.action !== 'jumping' && stickMan.feet.x > end;
    },
    gap.end,
    { polling: 'raf', timeout: 15000 },
  );
  await page.keyboard.up('ArrowUp');
  await page.keyboard.up('ArrowRight');
  await waitTicks(page, 3);
}

/** Polls the game until `isDone` holds for what `readGame` gives, and returns that. */
export function waitForGame(page, label, isDone, timeoutMs = 20000) {
  return waitFor(label, { read: () => readGame(page), until: isDone, timeoutMs });
}

/** A screenshot of the page into the proof folder. */
export async function takeScreenshot(page, name) {
  await page.screenshot({ path: path.join(PROOF, `${name}.png`) });
}
