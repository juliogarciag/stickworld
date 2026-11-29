/* global window, document, createImageBitmap */
/**
 * What both scripts do: start the game from a checkout, open it in Chromium, and get the stick man
 * to where the ticket begins, with real key presses: standing next to an airplane it folded and
 * set down, on the airplane yard. A stick man cannot hold the airplane and the spear at once with
 * one slot, so the spear is put in the slot the airplane left by loading a changed snapshot
 * (`loadSnapshot`), as a stick man that read the spear's letter after its flight would have it.
 */
import { chromium } from 'playwright';
import { check, getLastLines, start, waitFor, waitForPort } from './lib.mjs';

/** CSS pixels; the page opens at a pixel ratio of 1 so screen, device and CSS pixels agree. */
export const VIEWPORT = { width: 1280, height: 720 };
/** The airplane yard: a letter about the airplane, and a gap to fly over. */
const AIRPLANE_YARD = 3;

/**
 * Starts `PORT=<port> pnpm dev` in `root`, opens the page and waits for the game. Gives the page,
 * the checks made so far, the page's errors, and `close`.
 */
export async function openGame(options) {
  const results = [];
  const pageErrors = [];
  const devServer = start('pnpm', ['dev'], {
    cwd: options.root,
    env: { PORT: String(options.port) },
  });
  const ready =
    (await waitForPort(options.port)) &&
    (await waitFor("the dev server's ready line", {
      read: () => devServer.output.includes(`localhost:${options.port}/`),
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
  await page.goto(`http://localhost:${options.port}/`);
  await page.waitForFunction(() => window.__game && window.__game.sim.tick > 10, null, {
    timeout: 15000,
  });
  const close = async () => {
    await browser.close();
    devServer.stop();
  };
  return { page, results, pageErrors, close };
}

/**
 * What the sim says about the stick man's hands right now. `heldItem` is null on a build that has
 * no `getHeldItem` (main, before this ticket).
 */
export function readHands(page) {
  return page.evaluate(() => {
    const api = window.__game;
    const stickMan = api.getStickMan();
    return {
      tick: api.sim.tick,
      level: api.level.id,
      x: stickMan.feet.x,
      action: stickMan.action,
      isCarrying: stickMan.isCarrying,
      airplane: api.getAirplane()?.state ?? null,
      slots: api.getItemSlots(),
      heldItem: api.getHeldItem ? api.getHeldItem() : null,
      spear: api.getSpear()?.action ?? null,
      itemUse: api.getItemUse(),
      canSwitchItemUse: api.canSwitchItemUse(),
      interaction: api.getInteraction(),
      wouldMake: api.getCrafting().canMake?.name ?? null,
    };
  });
}

/** Waits until what `readHands` gives satisfies `until`, and gives it. */
export function waitForHands(page, label, until) {
  return waitFor(label, { read: () => readHands(page), until });
}

/** Presses `key` as a person does, and waits long enough for the sim to have heard it. */
export async function pressKey(page, key) {
  await page.keyboard.press(key, { delay: 40 });
  await page.waitForTimeout(120);
}

/** Holds the right arrow until the stick man's feet are at `x` or past it. */
export async function walkRightTo(page, x) {
  await page.keyboard.down('ArrowRight');
  await waitForHands(page, `the stick man at x ${x}`, (hands) => hands.x >= x);
  await page.keyboard.up('ArrowRight');
  await waitForHands(page, 'the stick man standing', (hands) => hands.action === 'standing');
}

/**
 * Plays the airplane yard from its start with the keys: walks to the letter, reads it, puts it
 * away, folds the paper, walks on and sets the airplane down. Gives the snapshots to go on from:
 * the stick man next to the airplane with the spear in the slot the airplane left, and with a
 * sheet of paper there instead.
 */
export async function setAirplaneDown(page) {
  await page.evaluate((level) => window.__game.loadLevel(level), AIRPLANE_YARD);
  const letterX = await page.evaluate(() => window.__game.getLetters()[0].position.x);
  await walkRightTo(page, letterX - 0.2);
  await pressKey(page, 'k');
  await pressKey(page, 'k');
  const paper = await waitForHands(page, 'the paper in its hand', (hands) => hands.wouldMake);
  const paperId = paper.slots[0].itemDefId;
  await pressKey(page, 'j');
  await waitForHands(page, 'the airplane folded', (hands) => hands.itemUse === 'place');
  // Clear of where the letter lay, with room to lift and put down before the edge.
  await walkRightTo(page, letterX + 1.5);
  await pressKey(page, 'j');
  await waitForHands(page, 'the airplane on the floor', (hands) => hands.airplane === 'resting');
  return page.evaluate((paperItemId) => {
    const api = window.__game;
    const snapshot = api.takeSnapshot();
    const buildWith = (itemDefId) => ({
      ...snapshot,
      slices: {
        ...snapshot.slices,
        inventory: {
          ...snapshot.slices.inventory,
          slots: snapshot.slices.inventory.slots.map((held, index) =>
            index === 0 ? itemDefId : held,
          ),
          selectedSlot: 1,
        },
      },
    });
    // The spear is the def called so that a slot takes: the sim then says it is in its hand.
    const spearId = api.defs
      .filter((def) => def.name === 'spear')
      .map((def) => def.id)
      .find((id) => {
        api.loadSnapshot(buildWith(id));
        return api.getSpear() !== undefined;
      });
    return { withSpear: buildWith(spearId), withPaper: buildWith(paperItemId), spearId };
  }, paperId);
}

/** Plays on from `snapshot`. */
export async function loadSnapshot(page, snapshot) {
  await page.evaluate((loaded) => window.__game.loadSnapshot(loaded), snapshot);
  await page.waitForTimeout(150);
}

/**
 * How many pixels of slot `slot` on the HUD are as dark as graphite, counted in a screenshot of
 * its box: what is drawn there in the usual pencil. A slot drawn faint has none.
 */
export async function countGraphitePixelsInSlot(page, slot) {
  const box = await page.evaluate(
    (number) => window.__game.getItemSlots().find((shown) => shown.slot === number).onPage,
    slot,
  );
  const outset = 14;
  const clip = {
    x: Math.max(0, box.x - outset),
    y: Math.max(0, box.y - outset),
    width: box.width + 2 * outset,
    height: box.height + 2 * outset,
  };
  const png = await page.screenshot({ clip });
  return page.evaluate(async (dataUrl) => {
    const bitmap = await createImageBitmap(await (await fetch(dataUrl)).blob());
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    context.drawImage(bitmap, 0, 0);
    const { data } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    let dark = 0;
    for (let index = 0; index < data.length; index += 4) {
      const brightness = (data[index] + data[index + 1] + data[index + 2]) / 3;
      // Graphite is about 58 of 255 and the pale pencil about 168, on paper far lighter still.
      if (brightness < 110) {
        dark += 1;
      }
    }
    return dark;
  }, `data:image/png;base64,${png.toString('base64')}`);
}
