/**
 * Screenshots of both letters held up, as the game shows them: `node capture-letters.mjs before`
 * was run once on `origin/main` before any change of this ticket, `after` runs with the rest
 * (`run.sh`). How a letter looks cannot be asserted, only shown.
 */
import path from 'node:path';
import {
  AIRPLANE_YARD,
  CLUB_YARD,
  loadLevel,
  openGame,
  pressInteract,
  walkToLetter,
} from './game.mjs';
import { PROOF, check, summarize, writeProof } from './lib.mjs';

const PORT = 5956;
const label = process.argv[2] ?? 'after';
const results = [];
let game;
try {
  game = await openGame(PORT, results);
  const { page } = game;
  for (const [name, level] of [
    ['airplane', AIRPLANE_YARD],
    ['spear', CLUB_YARD],
  ]) {
    await loadLevel(page, level);
    await walkToLetter(page);
    await pressInteract(page);
    // Long enough for the letter to be up and its drawing, if it has one, to have got somewhere.
    await page.waitForTimeout(1200);
    const file = `${label}-${name}-letter.png`;
    await page.screenshot({ path: path.join(PROOF, file) });
    results.push(check(`the ${name} letter held up, ${label}`, true, file));
  }
  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game?.close();
}
writeProof(`capture-letters-${label}.json`, { results });
process.exit(summarize(results) ? 0 : 1);
