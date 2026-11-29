/**
 * Before: the game as `main` has it, from the checkout in BEFORE_ROOT (run.sh makes one of the
 * commit this branch was cut from). It shows what the ticket is about: with both hands on the
 * airplane over its head, the spear is still in the stick man's hand, drawn there, its slot still
 * answers its key, and the paper can still be folded. A PASS here means the fault was seen.
 */
import path from 'node:path';
import { PROOF, check, summarize, writeProof } from './lib.mjs';
import {
  loadSnapshot,
  openGame,
  pressKey,
  readHands,
  setAirplaneDown,
  waitForHands,
} from './game.mjs';

const PORT = 5961;
const root = process.env.BEFORE_ROOT;
if (!root) {
  console.log('FAIL  BEFORE_ROOT is not set: run this through run.sh');
  process.exit(1);
}

const report = {};
const game = await openGame({ root, port: PORT });
const { page, results } = game;
try {
  const snapshots = await setAirplaneDown(page);
  await loadSnapshot(page, snapshots.withSpear);
  report.nextToAirplane = await readHands(page);
  await pressKey(page, 'k');
  const carrying = await waitForHands(page, 'the airplane lifted', (hands) => hands.isCarrying);
  report.carrying = carrying;
  results.push(
    check(
      'on main, carrying the airplane, the sim still gives the spear as in its hand',
      carrying.spear === 'ready' && carrying.slots[0].isSelected,
      `getSpear().action ${carrying.spear}`,
    ),
  );
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PROOF, 'before-carrying-spear-still-in-hand.png') });

  await pressKey(page, '1');
  const afterSlotKey = await readHands(page);
  report.afterSlotKey = afterSlotKey;
  results.push(
    check(
      'on main, the slot key is heard while carrying: it unselects the slot',
      afterSlotKey.isCarrying && afterSlotKey.slots[0].isSelected === false,
      `isSelected ${afterSlotKey.slots[0].isSelected}`,
    ),
  );

  await loadSnapshot(page, snapshots.withPaper);
  await pressKey(page, 'k');
  const withPaper = await waitForHands(page, 'the airplane lifted', (hands) => hands.isCarrying);
  report.carryingWithPaper = withPaper;
  results.push(
    check(
      'on main, carrying the airplane, J is still offered for the paper',
      withPaper.itemUse === 'craft',
      `getItemUse() ${withPaper.itemUse}`,
    ),
  );
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PROOF, 'before-carrying-paper-fold-offered.png') });
  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game.close();
}

report.results = results;
writeProof('01-before-on-main.json', report);
process.exit(summarize(results) ? 0 : 1);
