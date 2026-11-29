/* global window */
/**
 * How it looks, which cannot be asserted, only shown. For each letter: stills of the drawing at the
 * three moments of its loop, stills of the half second in which the letter is put away (the two
 * folds, the flight, the landing with the ticks around the slot, and after), and a screen
 * recording of the whole of it at the speed it is played. The stills are taken with the page's
 * clock held and stepped a frame at a time, so each is of the moment its name says; the checks
 * here are that the sim was at that moment when the still was taken.
 */
import { renameSync } from 'node:fs';
import path from 'node:path';
import {
  AIRPLANE_YARD,
  CLUB_YARD,
  holdClock,
  loadLevel,
  openGame,
  pressInteract,
  walkToLetter,
} from './game.mjs';
import { PROOF, check, summarize, writeProof } from './lib.mjs';

/**
 * The first of the ports this script uses: every time it opens the game it takes the next one, so
 * a server that is still stopping never holds the port the next one needs.
 */
const FIRST_PORT = 5958;
let gamesOpened = 0;
/**
 * The moments of each drawing's loop to take a still at, in seconds of reading: the sheet, each
 * step of making it, and what is made.
 */
const DRAWING_MOMENTS = {
  airplane: [
    ['drawing-1-sheet', 0.3],
    ['drawing-2-creased', 1.1],
    ['drawing-3-corners-folded-in', 1.68],
    ['drawing-4-edges-folded-in', 2.25],
    ['drawing-5-turning-on-its-side', 2.55],
    ['drawing-6-made', 3.2],
  ],
  spear: [
    ['drawing-1-sheet', 0.3],
    ['drawing-2-rolled-loosely', 1.15],
    ['drawing-3-made', 2.2],
  ],
};
const results = [];
const report = { stills: [] };

for (const [name, level] of [
  ['airplane', AIRPLANE_YARD],
  ['spear', CLUB_YARD],
]) {
  // ---- The recording: played with real time, as a person sees it.
  let game;
  try {
    game = await openGame(takePort(), results, { recordVideoDir: PROOF });
    const { page } = game;
    await loadLevel(page, level);
    await walkToLetter(page);
    await pressInteract(page);
    await page.waitForTimeout(4600);
    await pressInteract(page);
    await page.waitForTimeout(2200);
    const video = page.video();
    await game.close();
    game = undefined;
    const file = `${name}-letter-put-away.webm`;
    renameSync(await video.path(), path.join(PROOF, file));
    results.push(check(`${name}: recording of the letter read and put away`, true, file));
  } catch (error) {
    results.push(check(`${name}: recording completed (${error.message})`, false));
  } finally {
    await game?.close();
  }

  // ---- The stills: the page's clock held, and stepped to each moment.
  try {
    game = await openGame(takePort(), results);
    const { page } = game;
    await loadLevel(page, level);
    await walkToLetter(page);
    const { stepUntil, takeStill } = await holdClockForStills(page, name);

    await pressInteract(page);
    const readFor = () => window.__game.getLetters()[0]?.readFor ?? null;
    const drawings = [];
    for (const [moment, seconds] of DRAWING_MOMENTS[name]) {
      drawings.push(await takeStill(moment, await stepUntil(readFor, seconds)));
    }
    results.push(
      check(`${name}: stills of the drawing at each step of its loop`, true, drawings.join(', ')),
    );

    await pressInteract(page);
    const putAwayFor = () => window.__game.getLetterPutAway()?.putAwayFor ?? null;
    const moments = [];
    for (const [moment, seconds] of [
      ['put-away-1-flap-coming-up', 0.07],
      ['put-away-2-flap-going-over', 0.2],
      ['put-away-3-folded-once', 0.29],
      ['put-away-4-second-flap', 0.4],
      ['put-away-5-folded-twice', 0.52],
      ['put-away-6-flying', 0.66],
      ['put-away-7-almost-there', 0.76],
      ['put-away-8-landed-ticks', 1.0],
      ['put-away-9-after', 1.8],
    ]) {
      const at = await stepUntil(putAwayFor, seconds);
      moments.push({ file: await takeStill(moment, at), goal: seconds, at });
    }
    const isEachAtItsMoment = moments.every((moment) => moment.at - moment.goal < 0.05);
    results.push(
      check(
        `${name}: stills of the letter put away, each taken at its moment of the sim`,
        isEachAtItsMoment,
        moments.map((moment) => `${moment.at.toFixed(2)} s`).join(', '),
      ),
    );
    results.push(check(`${name}: no page errors`, game.pageErrors.length === 0, game.pageErrors.join(' | ')));
  } catch (error) {
    results.push(check(`${name}: stills completed (${error.message})`, false));
  } finally {
    await game?.close();
  }
}

// ---- A letter that gives nothing, to the stick man that holds the paper already: folded the
// same, and rubbed out where it is, with no flight and no ticks at the slot.
{
  let game;
  try {
    game = await openGame(takePort(), results);
    const { page } = game;
    await loadLevel(page, CLUB_YARD);
    await page.evaluate(() => {
      const api = window.__game;
      const snapshot = api.takeSnapshot();
      snapshot.slices.inventory.slots = [api.defs.find((def) => def.name === 'paper').id];
      api.loadSnapshot(snapshot);
    });
    await walkToLetter(page);
    const { stepUntil, takeStill } = await holdClockForStills(page, 'gives-nothing');
    await pressInteract(page);
    await stepUntil(() => window.__game.getLetters()[0]?.readFor ?? null, 0.3);
    await pressInteract(page);
    const putAwayFor = () => window.__game.getLetterPutAway()?.putAwayFor ?? null;
    const moments = [];
    for (const [moment, seconds] of [
      ['1-first-fold', 0.1],
      ['2-folded-twice', 0.52],
      ['3-rubbed-out', 0.66],
      ['4-after', 1.2],
    ]) {
      const at = await stepUntil(putAwayFor, seconds);
      moments.push({ file: await takeStill(moment, at), goal: seconds, at });
    }
    const gave = await page.evaluate(() => window.__game.getLetterPutAway().gave);
    results.push(
      check(
        'gives nothing: stills of the letter folded and rubbed out where it is, each taken at its moment of the sim',
        gave === null && moments.every((moment) => moment.at - moment.goal < 0.05),
        moments.map((moment) => `${moment.at.toFixed(2)} s`).join(', '),
      ),
    );
    results.push(
      check('gives nothing: no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')),
    );
  } catch (error) {
    results.push(check(`gives nothing: stills completed (${error.message})`, false));
  } finally {
    await game?.close();
  }
}

report.results = results;
writeProof('02-stills-and-recording.json', report);
process.exit(summarize(results) ? 0 : 1);

// ---- Helpers ----

/** A port this script has not used yet. */
function takePort() {
  gamesOpened += 1;
  return FIRST_PORT + gamesOpened - 1;
}

/**
 * Holds the page's clock, and gives back how to step it until the sim has got somewhere, and how to
 * take a still named after `name` and a moment.
 */
async function holdClockForStills(page, name) {
  const { stepUntil } = await holdClock(page);
  const takeStill = async (moment, value) => {
    const file = `${name}-${moment}.png`;
    await page.screenshot({ path: path.join(PROOF, file) });
    report.stills.push({ file, at: value });
    return file;
  };
  return { stepUntil, takeStill };
}
