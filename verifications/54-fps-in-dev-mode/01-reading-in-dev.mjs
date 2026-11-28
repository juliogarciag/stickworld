/* global window, document */
/**
 * The frame rate reading in a dev build: it is on the page, it says what the game draws (against a
 * count of the browser's own frames, at full speed and slowed down), it is clear of the item slots,
 * the movement panel and the bottom of the page where the HUD writes, it stays put when the level's
 * camera moves and pulls back, and nothing of it is in the sim.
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
  const atFullSpeed = await compareWithBrowserFrames(page, { forMs: 2000, burnMsPerFrame: 0 });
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
    forMs: 2500,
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
  const recovered = await compareWithBrowserFrames(page, { forMs: 2000, burnMsPerFrame: 0 });
  results.push(
    check(
      'and comes back when the frames do',
      isWithin(recovered.reading, recovered.browser, 0.15) &&
        recovered.reading > slowedDown.reading * 1.5,
      `reading ${recovered.reading.toFixed(1)}, browser ${recovered.browser.toFixed(1)}`,
    ),
  );

  // Where it is: clear of the item slots, of the movement panel shut and open, and of the bottom of
  // the page, where the prompts (left) and the page number (right) are.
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
      'it is clear of the movement panel while that is shut',
      places.panel !== null && !doOverlap(places.reading, places.panel),
      `panel ${JSON.stringify(places.panel)}`,
    ),
  );
  await page.click('.lil-gui.lil-root > .lil-title');
  await page.waitForTimeout(500);
  const withPanelOpen = await readPlacesOf(page);
  results.push(
    check(
      'and while it is open',
      withPanelOpen.panel.height > places.panel.height * 3 &&
        !doOverlap(withPanelOpen.reading, withPanelOpen.panel),
      `panel ${JSON.stringify(withPanelOpen.panel)}`,
    ),
  );
  await page.screenshot({ path: path.join(PROOF, '01-movement-panel-open.png') });
  await page.click('.lil-gui.lil-root > .lil-title');
  await page.waitForTimeout(500);
  results.push(
    check(
      'it is in the top half of the page: the prompts and the page number are at the bottom',
      places.reading.bottom < VIEWPORT.height / 2,
      `bottom at ${places.reading.bottom}`,
    ),
  );
  results.push(
    check(
      'a click where it is goes through to the game',
      places.pointerEvents === 'none',
      `pointer-events: ${places.pointerEvents}`,
    ),
  );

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
 * long in every frame. The first second is left out of the reading's mean: the reading is of the
 * half second before.
 */
async function compareWithBrowserFrames(page, options) {
  const counting = page.evaluate(
    ({ forMs, burnMsPerFrame }) =>
      new Promise((resolve) => {
        const startedAt = window.performance.now();
        const readings = [];
        let frames = 0;
        const countFrame = () => {
          const now = window.performance.now();
          if (now - startedAt >= forMs) {
            resolve({
              browser: (frames * 1000) / (now - startedAt),
              reading: readings.reduce((sum, reading) => sum + reading, 0) / readings.length,
            });
            return;
          }
          frames += 1;
          if (now - startedAt >= 1000) {
            readings.push(window.__game.getFramesPerSecond());
          }
          while (window.performance.now() - now < burnMsPerFrame) {
            /* busy */
          }
          window.requestAnimationFrame(countFrame);
        };
        window.requestAnimationFrame(countFrame);
      }),
    { forMs: options.forMs, burnMsPerFrame: options.burnMsPerFrame },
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
