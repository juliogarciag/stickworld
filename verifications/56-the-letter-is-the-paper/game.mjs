/* global window */
/**
 * What the scripts of this ticket share: opening the real app, and playing it with the keys the
 * way a person does. Nothing here knows a number of the game: where a letter lies and what the
 * stick man holds are read from `window.__game`.
 */
import { chromium } from 'playwright';
import { check, getLastLines, start, waitFor, waitForPort } from './lib.mjs';

/** CSS pixels; the page opens at a pixel ratio of 1 so screen, device and CSS pixels agree. */
export const VIEWPORT = { width: 1280, height: 720 };

/** The yards with one letter each: the airplane's, and the spear's. */
export const AIRPLANE_YARD = 3;
export const CLUB_YARD = 900;

/**
 * Starts `PORT=<port> pnpm dev` and opens the game in Chromium. `results` gets the check that the
 * server is this run's. `options.recordVideoDir` records the page into that folder.
 */
export async function openGame(port, results, options = {}) {
  const devServer = start('pnpm', ['dev'], { env: { PORT: String(port) } });
  const pageErrors = [];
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
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    ...(options.recordVideoDir
      ? { recordVideo: { dir: options.recordVideoDir, size: VIEWPORT } }
      : {}),
  });
  const page = await context.newPage();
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
      await context.close();
      await browser.close();
      devServer.stop();
    },
  };
}

/**
 * Plays level `level` from its start and waits until its name, which the sheet has across its top
 * for its first seconds, is rubbed out: a letter held up there would be drawn over it.
 */
export async function loadLevel(page, level) {
  await page.evaluate((id) => window.__game.loadLevel(id), level);
  await page.waitForFunction(
    (id) => window.__game.level.id === id && window.__game.sim.tick > 5,
    level,
  );
  await page.waitForTimeout(LEVEL_NAME_GONE_AFTER_MS);
}

/** Longer than a level's name stays on its sheet. How the sheet looks, not a number of the game. */
const LEVEL_NAME_GONE_AFTER_MS = 5600;

/** The def id of the thing the game's defs call `name`. */
export function getDefId(game, name) {
  return game.defs.find((def) => def.name === name)?.id;
}

/** Holds the right arrow until the stick man's feet are at `x` metres or past it. */
export async function walkRightTo(page, x) {
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction((goal) => window.__game.getStickMan().feet.x >= goal, x, {
    timeout: 20000,
    polling: 'raf',
  });
  await page.keyboard.up('ArrowRight');
}

/** Walks to the level's first letter that still lies there, and says which it is. */
export async function walkToLetter(page) {
  const letter = await page.evaluate(() => window.__game.getLetters()[0]);
  await walkRightTo(page, letter.position.x - 0.1);
  await page.waitForFunction(() => window.__game.getInteraction() === 'read', null, {
    timeout: 5000,
  });
  return letter;
}

/** Presses the key that interacts with the world, once. */
export function pressInteract(page) {
  return page.keyboard.press('k');
}

/** Presses the key that uses the held item, once. */
export function pressUseItem(page) {
  return page.keyboard.press('j');
}

/** What a check reads of the game in one go, at one instant of the sim. */
export function readGame(page) {
  return page.evaluate(() => {
    const api = window.__game;
    return {
      tick: api.sim.tick,
      dt: api.sim.dt,
      level: api.level.id,
      stickMan: api.getStickMan(),
      slots: api.getItemSlots(),
      letters: api.getLetters(),
      letterPutAway: api.getLetterPutAway ? api.getLetterPutAway() : undefined,
      crafting: api.getCrafting(),
      itemUse: api.getItemUse(),
      interaction: api.getInteraction(),
      spareItems: api.getSpareItems(),
      defs: api.defs,
    };
  });
}

/** One frame of the page's clock, in milliseconds. */
const FRAME_MS = 1000 / 60;

/**
 * Holds the page's clock, so the game only moves when it is stepped: `step(frames)` runs that many
 * frames, `stepUntil(read, goal)` runs frames until what `read` gives in the page is `goal` or
 * more and gives it back, and `resume()` lets time run again.
 */
export async function holdClock(page) {
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  const step = async (frames = 1) => {
    for (let frame = 0; frame < frames; frame += 1) {
      await page.clock.runFor(FRAME_MS);
    }
  };
  const stepUntil = async (read, goal) => {
    for (let frame = 0; frame < 600; frame += 1) {
      const value = await page.evaluate(read);
      if (value !== null && value >= goal) {
        return value;
      }
      await step();
    }
    throw new Error(`the sim never got to ${goal}`);
  };
  return { step, stepUntil, resume: () => page.clock.resume() };
}
