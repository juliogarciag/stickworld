/* global window, document */
/**
 * The production build has nothing of the reading: not in the files `pnpm build` writes, and not
 * on the page when those files are served.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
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

const PORT = 5955;
const VIEWPORT = { width: 960, height: 540 };
const CLIENT = path.join(ROOT, 'packages/client');
/**
 * What the reading would leave in a bundle: its element's id, the debug API's name for it, the
 * words it shows, and the function that counts. Minifying keeps the first three as they are.
 */
const MARKS = ['frame-rate', 'getFramesPerSecond', ' fps', 'measuredOverMs'];
const results = [];
const report = {};
const pageErrors = [];

let preview;
let browser;
try {
  // The marks are real: each is in the source, so a search that finds none in the build means
  // something.
  const source = ['src/frameRate.ts', 'src/debug.ts', 'src/loop/framesPerSecond.ts']
    .map((file) => readFileSync(path.join(CLIENT, file), 'utf8'))
    .join('\n');
  const marksNotInSource = MARKS.filter((mark) => !source.includes(mark));
  results.push(
    check(
      'every mark searched for is in the source',
      marksNotInSource.length === 0,
      marksNotInSource.join(', '),
    ),
  );

  const built = execFileSync('pnpm', ['build'], { cwd: ROOT, encoding: 'utf8' });
  report.build = getLastLines(built);
  const files = listFilesUnder(path.join(CLIENT, 'dist'));
  report.files = files.map((file) => path.relative(CLIENT, file));
  results.push(
    check(
      'pnpm build wrote a bundle',
      files.some((file) => file.endsWith('.js')) && files.some((file) => file.endsWith('.html')),
      report.files.join(', '),
    ),
  );
  const found = files.flatMap((file) => {
    const text = readFileSync(file, 'utf8');
    return MARKS.filter((mark) => text.includes(mark)).map(
      (mark) => `${JSON.stringify(mark)} in ${path.relative(CLIENT, file)}`,
    );
  });
  results.push(
    check(
      'no file of the bundle has a mark of the reading',
      found.length === 0,
      found.length === 0 ? `${files.length} files searched for ${MARKS.length} marks` : found.join('; '),
    ),
  );
  // The search does find what is there: a word the game writes in every build.
  const everything = files.map((file) => readFileSync(file, 'utf8')).join('\n');
  results.push(
    check(
      'the same search finds what the bundle does have',
      everything.includes('read the letter'),
    ),
  );

  preview = start('pnpm', ['--filter', '@stickworld/client', 'preview'], {
    env: { PORT: String(PORT) },
  });
  const ready =
    (await waitForPort(PORT)) &&
    (await waitFor("the preview server's ready line", {
      read: () => preview.output.includes(`localhost:${PORT}/`),
      until: Boolean,
    }).catch(() => false));
  results.push(
    check(
      'the production bundle is served, by this run',
      ready,
      ready ? undefined : getLastLines(preview.output),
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
  await page.waitForSelector('canvas', { timeout: 15000 });
  // Longer than the reading takes to show its first number in a dev build.
  await page.waitForTimeout(2000);
  const onThePage = await page.evaluate(() => ({
    hasCanvas: document.querySelector('canvas') !== null,
    hasReading: document.getElementById('frame-rate') !== null,
    hasDebugApi: window.__game !== undefined,
    wordsOnThePage: document.body.innerText.trim(),
    elementsBesideTheGame: [...document.body.children]
      .filter((element) => element.id !== 'game' && element.tagName !== 'SCRIPT')
      .map((element) => element.outerHTML.slice(0, 80)),
  }));
  results.push(check('the game is on the page', onThePage.hasCanvas));
  results.push(
    check(
      'no reading is on the page',
      !onThePage.hasReading &&
        !/fps/i.test(onThePage.wordsOnThePage) &&
        onThePage.elementsBesideTheGame.length === 0,
      JSON.stringify(onThePage),
    ),
  );
  results.push(check('nor is window.__game', !onThePage.hasDebugApi));
  await page.screenshot({ path: path.join(PROOF, '02-production-build.png') });
  results.push(check('no page errors', pageErrors.length === 0, pageErrors.join(' | ')));
  report.onThePage = onThePage;
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await browser?.close();
  preview?.stop();
}

report.results = results;
writeProof('02-absent-from-production.json', report);
process.exit(summarize(results) ? 0 : 1);

// ---- Helpers ----

function listFilesUnder(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    return entry.isDirectory() ? listFilesUnder(full) : [full];
  });
}
