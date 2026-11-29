/* global window */
/**
 * The airplane yard (level 3) in the real app: there is one airplane at a time, a lost one is
 * made again from a new sheet, and the sheet that falls from the sky falls only for the stick man
 * that has no airplane anywhere. Then two states no level reaches yet, loaded as snapshots: the
 * sheet that waits in its slot while an airplane is in the world, and the same sheet folding a
 * new airplane once that one is gone.
 */
import { check, summarize, writeProof } from './lib.mjs';
import {
  openGame,
  pressKey,
  readGame,
  readLevel,
  takeScreenshot,
  waitForGame,
  waitTicks,
  walkTo,
} from './play.mjs';

const PORT = 5364;
const AIRPLANE_YARD = 3;
const results = [];
const report = {};
let game;

try {
  game = await openGame({ port: PORT, results });
  const { page } = game;
  await page.evaluate((level) => window.__game.loadLevel(level), AIRPLANE_YARD);
  await waitTicks(page, 5);
  const level = await readLevel(page);
  const [gap] = level.gaps;
  const letter = level.placements.find((placement) => placement.name?.includes('letter'));
  const idOf = (name) =>
    Number(Object.entries(level.itemNames).find(([, itemName]) => itemName === name)[0]);
  const paperId = idOf('paper');
  const spearId = idOf('spear');
  report.level = level;

  // ---- Fold, then lose the airplane: put down too far past the edge, it falls into the gap.
  await walkTo(page, letter.x);
  await pressKey(page, 'k');
  await pressKey(page, 'k');
  await pressKey(page, 'j');
  const folded = await readGame(page);
  results.push(
    check(
      'the fold puts the airplane over the stick man’s head on the yard too',
      folded.airplane?.state === 'carried' &&
        folded.slots.every((slot) => slot.itemDefId === null),
      JSON.stringify(folded.airplane?.state),
    ),
  );
  let framesWithoutSheet = 0;
  for (let frame = 0; frame < 90; frame += 1) {
    await waitTicks(page, 2);
    framesWithoutSheet += (await readGame(page)).spareItems.length === 0 ? 1 : 0;
  }
  results.push(
    check(
      'no sheet falls from the sky while the stick man has an airplane in the world, for three seconds of carrying',
      framesWithoutSheet === 90,
      `${framesWithoutSheet} of 90 readings without a sheet`,
    ),
  );
  await walkTo(page, gap.start - folded.airplane.length * 0.25);
  await pressKey(page, 'k');
  const lost = await waitForGame(page, 'the airplane lost', (state) => state.airplane === null);
  results.push(
    check(
      'put down past the edge the airplane falls into the gap and is lost: the stick man has none, in a slot or anywhere',
      lost.airplane === null && lost.slots.every((slot) => slot.itemDefId === null),
      JSON.stringify(lost.slots),
    ),
  );

  // ---- Never without a way on: a sheet falls, is picked up, and folds a new airplane.
  const sheetDown = await waitForGame(
    page,
    'a sheet lying where the stick man stands',
    (state) => state.spareItems.some((item) => item.height === 0),
  );
  await takeScreenshot(page, '09-airplane-lost-a-sheet-falls');
  results.push(
    check(
      'a sheet of paper falls from the sky for the stick man that has neither paper nor an airplane, and K would pick it up',
      sheetDown.spareItems.length === 1 &&
        sheetDown.spareItems[0].itemDefId === paperId &&
        sheetDown.interaction === 'pickUp',
      JSON.stringify(sheetDown.spareItems),
    ),
  );
  await pressKey(page, 'k');
  const pickedUp = await readGame(page);
  await pressKey(page, 'j');
  const foldedAgain = await readGame(page);
  results.push(
    check(
      'the sheet picked up folds a new airplane with one press, over its head again',
      pickedUp.slots.some((slot) => slot.itemDefId === paperId) &&
        pickedUp.itemUse === 'craft' &&
        foldedAgain.airplane?.state === 'carried' &&
        foldedAgain.slots.every((slot) => slot.itemDefId === null),
      JSON.stringify({ before: pickedUp.slots, after: foldedAgain.airplane?.state }),
    ),
  );

  // ---- States no level reaches yet, from a snapshot: the stick man that knows both recipes and
  // holds the spear and a sheet of paper, with the airplane resting next to it.
  await walkTo(page, letter.x);
  await pressKey(page, 'k');
  const snapshot = await page.evaluate(() => window.__game.takeSnapshot());
  // Two defs are named "spear": the item, which the page says by its id in a slot, and the recipe.
  const spearRecipe = (
    await page.evaluate(
      (itemId) => window.__game.defs.find((def) => def.name === 'spear' && def.id !== itemId),
      spearId,
    )
  ).id;
  const withSheetAndSpear = structuredClone(snapshot);
  withSheetAndSpear.slices.inventory = { slots: [paperId, spearId], selectedSlot: 1 };
  withSheetAndSpear.slices.knownRecipes = [...snapshot.slices.knownRecipes, spearRecipe];
  await page.evaluate((loaded) => window.__game.loadSnapshot(loaded), withSheetAndSpear);
  await waitTicks(page, 5);
  const waiting = await readGame(page);
  results.push(
    check(
      'with an airplane in the world and the spear held, the sheet has no use: J is not offered and the sheet waits in its slot',
      waiting.airplane?.state === 'resting' &&
        waiting.itemUse === null &&
        waiting.crafting.canMake === null &&
        waiting.canSwitchItemUse === false &&
        waiting.heldItem.itemDefId === paperId,
      JSON.stringify({ itemUse: waiting.itemUse, crafting: waiting.crafting }),
    ),
  );
  await pressKey(page, 'j');
  const stillWaiting = await readGame(page);
  results.push(
    check(
      'J changes nothing then: the paper is still in its slot and there is still one airplane',
      stillWaiting.slots[0].itemDefId === paperId &&
        stillWaiting.slots[1].itemDefId === spearId &&
        stillWaiting.airplane?.state === 'resting',
      JSON.stringify(stillWaiting.slots),
    ),
  );
  await takeScreenshot(page, '10-sheet-waits-while-airplane-in-world');
  results.push(
    check(
      'the slot keys choose between the paper and the spear: the key of the slot not in its hand is the one shown',
      waiting.slots[0].isKeyShown === false && waiting.slots[1].isKeyShown === true,
      JSON.stringify(waiting.slots),
    ),
  );

  // The same stick man once the airplane is gone: the same sheet folds a new one.
  const airplaneGone = structuredClone(withSheetAndSpear);
  airplaneGone.slices.airplane = { ...airplaneGone.slices.airplane, isInWorld: false };
  await page.evaluate((loaded) => window.__game.loadSnapshot(loaded), airplaneGone);
  await waitTicks(page, 5);
  const canFoldAgain = await readGame(page);
  await pressKey(page, 'j');
  const newAirplane = await readGame(page);
  results.push(
    check(
      'once the airplane is lost the same sheet folds a new one, and the spear is kept, put away while it carries',
      canFoldAgain.itemUse === 'craft' &&
        canFoldAgain.crafting.canMake?.name === 'paper airplane' &&
        newAirplane.airplane?.state === 'carried' &&
        newAirplane.slots.filter((slot) => slot.itemDefId !== null).length === 1 &&
        newAirplane.slots.some((slot) => slot.itemDefId === spearId && slot.isSelected) &&
        newAirplane.heldItem.isPutAway === true,
      JSON.stringify({ slots: newAirplane.slots, held: newAirplane.heldItem }),
    ),
  );
  await takeScreenshot(page, '11-new-airplane-over-head-spear-put-away');

  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game?.close();
}

report.results = results;
writeProof('02-one-airplane-at-a-time.json', report);
process.exit(summarize(results) ? 0 : 1);
