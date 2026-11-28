/* global window */
/**
 * How these scripts play the Starter level: with the keyboard, as a person does, watching the sim
 * through `window.__game` to know when to press. Every place and distance comes from the level's
 * data and the sim's views as the page has them; nothing about the layout is typed in here.
 */
import { chromium } from 'playwright';
import path from 'node:path';
import { PROOF, check, getLastLines, start, waitFor, waitForPort } from './lib.mjs';

/** CSS pixels; the page opens at a pixel ratio of 1 so screen, device and CSS pixels agree. */
const VIEWPORT = { width: 1280, height: 720 };

/** Def ids, as `window.__game.defs` names them. */
const NAMES = {
  flag: 'flag',
  airplaneLetter: 'the letter about the paper airplane',
  spearLetter: 'the letter about the spear',
  paper: 'paper',
  airplane: 'paper airplane',
  spear: 'spear',
};

/**
 * Starts the dev server on `port`, opens the game in Chromium and waits until the sim runs.
 * Gives the page, what went wrong on it, and `close`.
 */
export async function openGame(port, results) {
  const devServer = start('pnpm', ['dev'], { env: { PORT: String(port) } });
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

/** The level as the page has it, with the places these scripts walk to. */
export function readLayout(page) {
  return page.evaluate((names) => {
    const api = window.__game;
    const idOf = (name) => api.defs.find((def) => def.name === name).id;
    const placeOf = (name) =>
      api.level.placements.find((placement) => placement.defId === idOf(name)).position;
    const { floor } = api.level;
    const gaps = floor
      .slice(1)
      .map((line, index) => ({ start: floor[index].end.x, end: line.start.x }));
    return {
      levelId: api.level.id,
      levelName: api.level.name,
      start: api.level.start,
      gaps,
      airplaneLetterAt: placeOf(names.airplaneLetter),
      spearLetterAt: placeOf(names.spearLetter),
      flagAt: placeOf(names.flag),
      postAt: api.level.enemies[0].position,
      ids: {
        paper: idOf(names.paper),
        airplane: idOf(names.airplane),
        spear: idOf(names.spear),
      },
      stickManWidth: api.stickManWidth,
    };
  }, NAMES);
}

/** What the sim says right now, as plain data. */
export function readState(page) {
  return page.evaluate(() => {
    const api = window.__game;
    const stickMan = api.getStickMan();
    const airplane = api.getAirplane();
    const crafting = api.getCrafting();
    return {
      tick: api.sim.tick,
      level: api.level.id,
      feet: stickMan.feet,
      action: stickMan.action,
      slot: api.getItemSlots()[0].itemDefId,
      isSlotSelected: api.getItemSlots()[0].isSelected,
      letters: api.getLetters().map((letter) => ({
        defId: letter.defId,
        x: letter.position.x,
        isBeingRead: letter.isBeingRead,
        text: letter.text,
        teaches: letter.teaches,
      })),
      spareItems: api.getSpareItems(),
      itemUse: api.getItemUse(),
      interaction: api.getInteraction(),
      canSwitchItemUse: api.canSwitchItemUse(),
      canMake: crafting.canMake ? crafting.canMake.name : null,
      airplane: airplane
        ? { state: airplane.state, isOnEdge: airplane.isOnEdge, x: airplane.position.x }
        : null,
      flyingHint: api.getFlyingHint(),
      enemies: api.getEnemies().map((enemy) => ({
        x: enemy.position.x,
        action: enemy.action,
        isTorn: enemy.torn !== null,
      })),
      notes: api
        .getNotes()
        .filter((note) => note.rubbedOutFor === null)
        .map((note) => note.words),
      flag: api.getFlag(),
      ending: api.getEnding(),
    };
  });
}

/** Waits until the sim is as `isSo` says, asked in the page every frame. */
export function waitUntil(page, isSo, argument, timeout = 30000) {
  return page.waitForFunction(isSo, argument, { timeout, polling: 'raf' });
}

export function shoot(page, name) {
  return page.screenshot({ path: path.join(PROOF, `${name}.png`) });
}

/** Holds the right arrow until the stick man's feet are at `x` or past it, then lets go. */
export async function walkRightTo(page, x) {
  await page.keyboard.down('ArrowRight');
  await waitUntil(page, (target) => window.__game.getStickMan().feet.x >= target, x);
  await page.keyboard.up('ArrowRight');
}

export async function walkLeftTo(page, x) {
  await page.keyboard.down('ArrowLeft');
  await waitUntil(page, (target) => window.__game.getStickMan().feet.x <= target, x);
  await page.keyboard.up('ArrowLeft');
}

/**
 * Walks up to `gap` and jumps it with the key held, as far before the edge as half the stick
 * man's width, and lets go of both keys once it stands on the far side.
 */
export async function jumpGap(page, gap, layout) {
  await page.keyboard.down('ArrowRight');
  await waitUntil(
    page,
    (target) => window.__game.getStickMan().feet.x >= target,
    gap.start - layout.stickManWidth / 2,
  );
  await page.keyboard.down('Space');
  await waitUntil(
    page,
    (farSide) => {
      const stickMan = window.__game.getStickMan();
      return stickMan.action !== 'jumping' && stickMan.feet.x > farSide;
    },
    gap.end,
  );
  await page.keyboard.up('Space');
  await page.keyboard.up('ArrowRight');
}

/**
 * With the airplane in the stick man's hand: walks to the edge of `gap` until what the J key would
 * do there is set the airplane down within reach of the edge, sets it down and says whether it
 * sits on the edge, ready to board.
 */
export async function setAirplaneOnEdge(page, gap, layout) {
  // The airplane is put down a step in front of the stick man: two widths before the edge leaves
  // its middle on the floor and its nose over the gap.
  await walkRightTo(page, gap.start - 2 * layout.stickManWidth);
  await page.keyboard.press('KeyJ');
  await waitUntil(page, () => window.__game.getAirplane() !== undefined);
  return readState(page);
}

/**
 * Boards the airplane that sits on the edge and holds the nose up for `climbTicks` ticks, then
 * lets go and waits until the stick man is on its feet again.
 */
export async function boardAndFly(page, climbTicks) {
  await page.keyboard.press('KeyK');
  await waitUntil(page, () => window.__game.getStickMan().action === 'seated');
  const boardedAt = await page.evaluate(() => window.__game.sim.tick);
  await page.keyboard.down('ArrowUp');
  await waitUntil(page, (until) => window.__game.sim.tick >= until, boardedAt + climbTicks);
  await page.keyboard.up('ArrowUp');
}

export function waitUntilOnOwnFeet(page) {
  return waitUntil(page, () => window.__game.getStickMan().action === 'standing');
}

/**
 * With the spear in its hand: walks towards the enemy until it comes, stands, thrusts once when
 * the enemy is within `reach` metres, and waits for it to be torn. Says whether it was.
 */
export async function tearEnemy(page, reach) {
  await page.keyboard.down('ArrowRight');
  await waitUntil(page, () => window.__game.getEnemies()[0].action === 'approaching');
  await page.keyboard.up('ArrowRight');
  await waitUntil(
    page,
    (within) => {
      const [enemy] = window.__game.getEnemies();
      return enemy.position.x - window.__game.getStickMan().feet.x <= within;
    },
    reach,
  );
  await page.keyboard.press('KeyJ');
  return waitUntil(
    page,
    () => {
      const [enemy] = window.__game.getEnemies();
      return enemy === undefined || enemy.torn !== null;
    },
    undefined,
    3000,
  )
    .then(() => true)
    .catch(() => false);
}

/** How far in front of the stick man the point of its spear gets in a thrust, in metres. */
export async function measureSpearReach(page) {
  // A thrust at nothing, watched to its furthest: the spear's reach as the sim has it.
  await page.keyboard.press('KeyJ');
  let reach = 0;
  for (let sample = 0; sample < 40; sample += 1) {
    const now = await page.evaluate(() => {
      const spear = window.__game.getSpear();
      return spear ? Math.abs(spear.tip.x - window.__game.getStickMan().feet.x) : 0;
    });
    reach = Math.max(reach, now);
    await page.waitForTimeout(10);
  }
  // Until it is drawn back and can thrust again.
  await waitUntil(page, () => window.__game.getSpear()?.action === 'ready');
  return reach;
}
