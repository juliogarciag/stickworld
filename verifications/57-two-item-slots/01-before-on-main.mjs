/**
 * Before: the game as `main` has it, served from the main checkout. The stick man holds the
 * airplane and reads the spear's letter, and the airplane is gone: the behaviour the ticket is
 * about. Its screenshots are the "before" of the two this ticket's look changes.
 */
import path from 'node:path';
import { ROOT, check, summarize, writeProof } from './lib.mjs';
import { findLetter, foldAirplane, getItems, openGame, press, readHeld, standAt, takeScreenshot } from './game.mjs';

/** A port no other session uses. */
const PORT = 6157;
/** This worktree is `<main checkout>/.worktrees/<ticket>`. */
const MAIN_CHECKOUT = path.resolve(ROOT, '../..');
const results = [];
const report = {};
let game;
try {
  game = await openGame(PORT, MAIN_CHECKOUT);
  const { page } = game;
  await foldAirplane(page);
  report.holdingAirplane = await readHeld(page);
  results.push(
    check(
      'on main the stick man has one slot, and the airplane is in it',
      JSON.stringify(getItems(report.holdingAirplane)) === JSON.stringify(['paper airplane']),
      JSON.stringify(getItems(report.holdingAirplane)),
    ),
  );
  await takeScreenshot(page, 'before-1-airplane-held.png');

  await standAt(page, (await findLetter(page, 'spear')) - 0.2);
  // Read, then put away: the main this ran against gives the paper on the first press, and a
  // main with "the letter is the paper" (#56) on the second.
  await press(page, 'k');
  await press(page, 'k');
  report.afterReading = await readHeld(page);
  await takeScreenshot(page, 'before-2-spear-letter-read-airplane-gone.png');
  results.push(
    check(
      'on main reading the spear’s letter takes the airplane: only the paper is held',
      JSON.stringify(getItems(report.afterReading)) === JSON.stringify(['paper']),
      JSON.stringify(getItems(report.afterReading)),
    ),
  );
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game?.close();
}
report.results = results;
writeProof('01-before-on-main.json', report);
process.exit(summarize(results) ? 0 : 1);
