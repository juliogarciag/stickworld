/**
 * The look before this ticket, for the before and after pictures: the same first steps played on
 * a checkout of the commit this ticket started from (tickets 57 and 61 merged, the airplane still
 * an item). `BEFORE_ROOT` is the path of that checkout, with its dependencies installed. It
 * checks nothing of this ticket; it only says what the game did, and is not part of `run.sh`.
 */
import { check, summarize, writeProof } from './lib.mjs';
import {
  jumpOver,
  openGame,
  pressKey,
  readGame,
  readLevel,
  takeScreenshot,
  walkTo,
} from './play.mjs';

const PORT = 5363;
const results = [];
let game;
try {
  game = await openGame({ port: PORT, results, cwd: process.env.BEFORE_ROOT });
  const { page } = game;
  const level = await readLevel(page);
  const [smallGap, largerGap] = level.gaps;
  const letter = level.placements.find((placement) => placement.name?.includes('letter'));
  await jumpOver(page, smallGap, 0.2);
  await jumpOver(page, largerGap, 0.2);
  await walkTo(page, letter.x);
  await pressKey(page, 'k');
  await pressKey(page, 'k');
  await pressKey(page, 'j');
  const folded = await readGame(page);
  results.push(
    check(
      'before: the fold left the airplane in a slot, none in the world, and J would set it down',
      folded.airplane === null &&
        level.itemNames[folded.slots[0].itemDefId] === 'paper airplane' &&
        folded.itemUse === 'place',
      JSON.stringify({ slots: folded.slots, itemUse: folded.itemUse }),
    ),
  );
  await takeScreenshot(page, 'before-1-folded-airplane-in-a-slot');
  await pressKey(page, 'j');
  await pressKey(page, 'k');
  const lifted = await readGame(page);
  results.push(
    check(
      'before: set down with J and lifted with K, the airplane was overhead and its slot empty',
      lifted.airplane?.state === 'carried',
      JSON.stringify(lifted.slots),
    ),
  );
  await takeScreenshot(page, 'before-2-set-down-with-j-then-lifted');
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game?.close();
}
writeProof('00-before.json', { results });
process.exit(summarize(results) ? 0 : 1);
