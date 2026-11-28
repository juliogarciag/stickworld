/* global window, document */
/**
 * The frame rate reading in a dev build: it is on the page, it says what the game draws (against a
 * count of the browser's own frames, at full speed and slowed down), it sits in the movement
 * panel's title bar, clear of the item slots and of the letter the HUD holds up, it stays put when
 * the level's camera moves and pulls back, and nothing of it is in the sim.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import {
  PROOF,
  ROOT,
  check,
  getLastLines,
  start,
  summarize,
  waitFor,
  waitForPort,
  writeProof,
} from './lib.mjs';

const PORT = 5954;
const VIEWPORT = { width: 960, height: 540 };
const NARROW_VIEWPORT = { width: 600, height: 540 };
/** The yard with a gap too wide to be in view at rest: at its edge the level's camera pulls back. */
const LEVEL_WITH_AN_EDGE = 3;
/**
 * How long a change in the frame rate is given to reach the reading before the two are compared:
 * the reading is of the window before, which slow frames make longer than half a second.
 */
const SETTLE_MS = 1500;
const results = [];
const report = {};
const pageErrors = [];

const devServer = start('pnpm', ['dev'], { env: { PORT: String(PORT) } });
let browser;
try {
  const ready =
    (await waitForPort(PORT)) &&
    (await waitFor("the dev server's ready line", {
      read: () => devServer.output.includes(`localhost:${PORT}/`),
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
    throw new Error('nothing to open');
  }

  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  page.on('console', (message) => message.type() === 'error' && pageErrors.push(message.text()));
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.__game && window.__game.sim.tick > 10, null, {
    timeout: 15000,
  });

  // On the page from the start, before anything was measured, and then with a number.
  const atStart = await readReadingOf(page);
  results.push(
    check(
      'a reading is on the page',
      atStart.isThere && atStart.isVisible && /^(--|\d+) fps$/.test(atStart.text),
      JSON.stringify(atStart.text),
    ),
  );
  await page.waitForFunction(() => window.__game.getFramesPerSecond() !== null, null, {
    timeout: 5000,
  });
  const measured = await readReadingOf(page);
  results.push(
    check(
      'it shows the frames a second the debug API gives, rounded',
      measured.text === `${Math.round(measured.framesPerSecond)} fps`,
      `page ${JSON.stringify(measured.text)}, getFramesPerSecond() ${measured.framesPerSecond}`,
    ),
  );

  // Against the browser's own frames, counted here and not by the game.
  const atFullSpeed = await compareWithBrowserFrames(page, { forMs: 3500, burnMsPerFrame: 0 });
  results.push(
    check(
      'at full speed the reading is the rate the browser draws at',
      isWithin(atFullSpeed.reading, atFullSpeed.browser, 0.15),
      `reading ${atFullSpeed.reading.toFixed(1)}, browser ${atFullSpeed.browser.toFixed(1)}`,
    ),
  );
  await page.screenshot({ path: path.join(PROOF, '01-at-full-speed.png') });

  // Slowed down: every frame is made to take 50 ms longer.
  const slowedDown = await compareWithBrowserFrames(page, {
    forMs: 3500,
    burnMsPerFrame: 50,
    screenshot: () => page.screenshot({ path: path.join(PROOF, '01-slowed-down.png') }),
  });
  results.push(
    check(
      'slowed down, the reading drops with the browser',
      isWithin(slowedDown.reading, slowedDown.browser, 0.15) &&
        slowedDown.reading < atFullSpeed.reading / 2,
      `reading ${slowedDown.reading.toFixed(1)}, browser ${slowedDown.browser.toFixed(1)}`,
    ),
  );
  const recovered = await compareWithBrowserFrames(page, { forMs: 3500, burnMsPerFrame: 0 });
  results.push(
    check(
      'and comes back when the frames do',
      isWithin(recovered.reading, recovered.browser, 0.15) &&
        recovered.reading > slowedDown.reading * 1.5,
      `reading ${recovered.reading.toFixed(1)}, browser ${recovered.browser.toFixed(1)}`,
    ),
  );

  // Where it is: at the right end of the movement panel's title bar, so in no room of its own,
  // and clear of the item slots.
  const places = await readPlacesOf(page);
  results.push(
    check(
      'it is within the page',
      places.reading.left >= 0 &&
        places.reading.top >= 0 &&
        places.reading.right <= VIEWPORT.width &&
        places.reading.bottom <= VIEWPORT.height,
      JSON.stringify(places.reading),
    ),
  );
  results.push(
    check(
      'it is small',
      places.reading.width < VIEWPORT.width / 8 && places.reading.height < VIEWPORT.height / 16,
      `${places.reading.width.toFixed(0)} x ${places.reading.height.toFixed(0)} CSS pixels`,
    ),
  );
  results.push(
    check(
      'there are item slots to be clear of, and it is clear of each',
      places.itemSlots.length > 0 &&
        places.itemSlots.every((slot) => !doOverlap(places.reading, slot)),
      `slots ${JSON.stringify(places.itemSlots)}`,
    ),
  );
  results.push(
    check(
      "it is inside the movement panel's title bar while the panel is shut",
      places.panelTitle !== null && isInside(places.reading, places.panelTitle),
      `title bar ${JSON.stringify(places.panelTitle)}`,
    ),
  );
  results.push(
    check(
      'a click is not its own',
      places.pointerEvents === 'none',
      `pointer-events: ${places.pointerEvents}`,
    ),
  );
  // A click on the reading is a click on the title bar under it: the panel opens.
  await page.mouse.click(
    (places.reading.left + places.reading.right) / 2,
    (places.reading.top + places.reading.bottom) / 2,
  );
  await page.waitForTimeout(500);
  const withPanelOpen = await readPlacesOf(page);
  results.push(
    check(
      'a click on it opens the panel under it, and it is still inside the title bar',
      withPanelOpen.panel.height > places.panel.height * 3 &&
        isInside(withPanelOpen.reading, withPanelOpen.panelTitle),
      `panel ${JSON.stringify(withPanelOpen.panel)}`,
    ),
  );
  await page.screenshot({ path: path.join(PROOF, '01-movement-panel-open.png') });
  await page.mouse.click(
    (places.reading.left + places.reading.right) / 2,
    (places.reading.top + places.reading.bottom) / 2,
  );
  await page.waitForTimeout(500);

  // Clear of what the HUD writes nearest to it: the letter the stick man holds up, at the top of
  // the page. Nothing the game draws is under the reading, by the game's own pixels.
  await page.evaluate((level) => window.__game.loadLevel(level), LEVEL_WITH_AN_EDGE);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => window.__game.getInteraction() === 'read', null, {
    timeout: 10000,
  });
  await page.keyboard.up('ArrowRight');
  await page.keyboard.press('k');
  await page.waitForFunction(
    () => window.__game.getLetters().some((letter) => letter.isBeingRead),
    null,
    { timeout: 5000 },
  );
  await page.waitForTimeout(500);
  const withLetterHeldUp = await readPlacesOf(page);
  const middleOfPage = {
    left: VIEWPORT.width / 2 - withLetterHeldUp.reading.width / 2,
    top: VIEWPORT.height / 4,
    right: VIEWPORT.width / 2 + withLetterHeldUp.reading.width / 2,
    bottom: VIEWPORT.height / 4 + withLetterHeldUp.reading.height,
  };
  const pencilUnderReading = await countPencilPixels(page, withLetterHeldUp.reading);
  const pencilOnLetter = await countPencilPixels(page, middleOfPage);
  results.push(
    check(
      'with a letter held up, the game draws nothing where the reading is',
      pencilUnderReading.pencil === 0 && pencilUnderReading.pixels > 0,
      `${pencilUnderReading.pencil} pencil pixels of ${pencilUnderReading.pixels}`,
    ),
  );
  results.push(
    check(
      'and the same count does find the pencil of the letter in the middle of the page',
      pencilOnLetter.pencil > 0,
      `${pencilOnLetter.pencil} pencil pixels of ${pencilOnLetter.pixels}`,
    ),
  );
  await page.screenshot({ path: path.join(PROOF, '01-letter-held-up.png') });
  await page.keyboard.press('k');

  // The level's camera moves and pulls back at an edge; the reading does neither.
  // In a narrower window, where the view at rest does not already show the far side of the gap.
  await page.setViewportSize(NARROW_VIEWPORT);
  await page.evaluate((level) => window.__game.loadLevel(level), LEVEL_WITH_AN_EDGE);
  await page.waitForTimeout(500);
  const atRest = await readPlacesOf(page);
  const edge = await page.evaluate(() => {
    const api = window.__game;
    const feet = api.getStickMan().feet;
    const line = api.level.floor.find((floor) => floor.start.x <= feet.x && feet.x <= floor.end.x);
    return line.end.x;
  });
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(
    (stopAt) => window.__game.getStickMan().feet.x > stopAt,
    edge - 1,
    { timeout: 10000 },
  );
  await page.keyboard.up('ArrowRight');
  await page
    .waitForFunction((zoom) => window.__game.getCamera().zoom < zoom * 0.98, atRest.camera.zoom, {
      timeout: 5000,
    })
    .catch(() => undefined);
  await page.waitForTimeout(1000);
  const atTheEdge = await readPlacesOf(page);
  results.push(
    check(
      "the level's camera has moved and pulled back",
      atTheEdge.camera.scrollX !== atRest.camera.scrollX &&
        atTheEdge.camera.zoom < atRest.camera.zoom * 0.98,
      `zoom ${atRest.camera.zoom.toFixed(3)} -> ${atTheEdge.camera.zoom.toFixed(3)}, scrollX ${atRest.camera.scrollX.toFixed(0)} -> ${atTheEdge.camera.scrollX.toFixed(0)}`,
    ),
  );
  results.push(
    check(
      'in the narrower window too it is clear of the item slots',
      atTheEdge.itemSlots.length > 0 &&
        atTheEdge.itemSlots.every((slot) => !doOverlap(atTheEdge.reading, slot)),
      `slots ${JSON.stringify(atTheEdge.itemSlots)}`,
    ),
  );
  results.push(
    check(
      'the reading is where it was and as large as it was',
      atTheEdge.reading.left === atRest.reading.left &&
        atTheEdge.reading.top === atRest.reading.top &&
        atTheEdge.reading.height === atRest.reading.height &&
        atTheEdge.fontSize === atRest.fontSize,
      `${JSON.stringify(atRest.reading)} -> ${JSON.stringify(atTheEdge.reading)}, font ${atTheEdge.fontSize}`,
    ),
  );
  await page.screenshot({ path: path.join(PROOF, '01-camera-pulled-back.png') });

  // Nothing of it in the sim: not in its state, and not in its code.
  const snapshotText = await page.evaluate(() => JSON.stringify(window.__game.takeSnapshot()));
  results.push(
    check(
      "the sim's snapshot holds nothing about frames",
      !/fps|frameRate|framesPerSecond/i.test(snapshotText),
      `${snapshotText.length} characters searched`,
    ),
  );
  const simChanges = [
    execFileSync('git', ['diff', '--name-only', 'origin/main', '--', 'packages/sim'], {
      cwd: ROOT,
    }),
    execFileSync('git', ['status', '--porcelain', '--', 'packages/sim'], { cwd: ROOT }),
  ]
    .join('')
    .trim();
  results.push(
    check('no file of packages/sim differs from origin/main', simChanges === '', simChanges),
  );

  results.push(check('no page errors', pageErrors.length === 0, pageErrors.join(' | ')));
  Object.assign(report, { atStart, measured, atFullSpeed, slowedDown, recovered, places });
  Object.assign(report, { withPanelOpen, atRest, atTheEdge });
  Object.assign(report, { withLetterHeldUp, pencilUnderReading, pencilOnLetter });
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await browser?.close();
  devServer.stop();
}

report.results = results;
writeProof('01-reading-in-dev.json', report);
process.exit(summarize(results) ? 0 : 1);

// ---- Helpers ----

/** The reading as the page shows it and as the debug API gives it, read in one go. */
function readReadingOf(page) {
  return page.evaluate(() => {
    const element = document.getElementById('frame-rate');
    const box = element?.getBoundingClientRect();
    return {
      isThere: element !== null,
      isVisible: Boolean(box && box.width > 0 && box.height > 0),
      text: element?.textContent ?? null,
      framesPerSecond: window.__game.getFramesPerSecond(),
    };
  });
}

/**
 * The mean of the game's reading over `forMs`, beside the frames a second the browser gave in that
 * time, counted with its own `requestAnimationFrame`. `burnMsPerFrame` keeps the page busy that
 * long in every frame. Both are taken over the time after `SETTLE_MS`.
 */
async function compareWithBrowserFrames(page, options) {
  const counting = page.evaluate(
    ({ forMs, burnMsPerFrame, settleMs }) =>
      new Promise((resolve) => {
        const startedAt = window.performance.now();
        const readings = [];
        let settledAt;
        let framesSinceSettled = 0;
        const countFrame = () => {
          const now = window.performance.now();
          if (now - startedAt >= forMs) {
            resolve({
              browser: (framesSinceSettled * 1000) / (now - settledAt),
              reading: readings.reduce((sum, reading) => sum + reading, 0) / readings.length,
            });
            return;
          }
          if (settledAt !== undefined) {
            framesSinceSettled += 1;
            readings.push(window.__game.getFramesPerSecond());
          } else if (now - startedAt >= settleMs) {
            settledAt = now;
          }
          while (window.performance.now() - now < burnMsPerFrame) {
            /* busy */
          }
          window.requestAnimationFrame(countFrame);
        };
        window.requestAnimationFrame(countFrame);
      }),
    { forMs: options.forMs, burnMsPerFrame: options.burnMsPerFrame, settleMs: SETTLE_MS },
  );
  if (options.screenshot) {
    await page.waitForTimeout(options.forMs - 700);
    await options.screenshot();
  }
  return counting;
}

/** Where the reading, the item slots and the movement panel are on the page, in CSS pixels. */
function readPlacesOf(page) {
  return page.evaluate(() => {
    const getBoxOf = (element) => {
      if (!element) {
        return null;
      }
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
      return { left, top, right, bottom, width, height };
    };
    const reading = document.getElementById('frame-rate');
    const { zoom, scrollX } = window.__game.getCamera();
    return {
      reading: getBoxOf(reading),
      fontSize: window.getComputedStyle(reading).fontSize,
      pointerEvents: window.getComputedStyle(reading).pointerEvents,
      panel: getBoxOf(document.querySelector('.lil-gui.lil-root')),
      panelTitle: getBoxOf(document.querySelector('.lil-gui.lil-root > .lil-title')),
      itemSlots: window.__game.getItemSlots().map(({ onPage }) => ({
        left: onPage.x,
        top: onPage.y,
        right: onPage.x + onPage.width,
        bottom: onPage.y + onPage.height,
      })),
      camera: { zoom, scrollX },
    };
  });
}

/**
 * How many pixels of `box` (CSS pixels of the page) the game itself has drawn in pencil: dark ones,
 * read from the game's own canvas, so that no page element over it counts.
 */
function countPencilPixels(page, box) {
  return page.evaluate(
    (area) =>
      new Promise((resolve) => {
        const left = Math.floor(area.left);
        const top = Math.floor(area.top);
        const width = Math.ceil(area.right) - left;
        const height = Math.ceil(area.bottom) - top;
        window.__game.game.renderer.snapshotArea(left, top, width, height, (image) => {
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0);
          const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
          let pencil = 0;
          for (let index = 0; index < data.length; index += 4) {
            const brightness = (data[index] + data[index + 1] + data[index + 2]) / 3;
            pencil += brightness < 150 ? 1 : 0;
          }
          resolve({ pencil, pixels: data.length / 4 });
        });
      }),
    box,
  );
}

function isInside(inner, outer) {
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

function doOverlap(one, other) {
  return (
    one.left < other.right &&
    other.left < one.right &&
    one.top < other.bottom &&
    other.top < one.bottom
  );
}

function isWithin(value, expected, share) {
  return Math.abs(value - expected) <= expected * share;
}
