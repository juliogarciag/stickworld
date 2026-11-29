/* global window */
/**
 * After: the game from this worktree, played with the keys. With both hands on the airplane,
 * carried or sat in, nothing from a slot is in the stick man's hand: no spear is given to draw, J,
 * L and the slot key do nothing and J and L are not offered, the slots are drawn faint, and the
 * selected item is back in its hand the moment its hands are free.
 */
import path from 'node:path';
import { PROOF, ROOT, check, summarize, writeProof } from './lib.mjs';
import {
  countGraphitePixelsInSlot,
  loadSnapshot,
  openGame,
  pressKey,
  readHands,
  setAirplaneDown,
  waitForHands,
  walkRightTo,
} from './game.mjs';

const PORT = 5962;
/**
 * How far short of the edge the stick man stops to put the airplane down so that it sits on the
 * edge. Not read from the game: the check that K then boards it is what holds it.
 */
const PUT_DOWN_BEFORE_EDGE = 1.1;

const report = {};
const game = await openGame({ root: ROOT, port: PORT });
const { page, results } = game;
const takeScreenshot = async (name) => {
  // Long enough for the camera to settle and the pencil to have redrawn.
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(PROOF, `${name}.png`) });
};

try {
  const snapshots = await setAirplaneDown(page);
  const spearSlot = { slot: 1, itemDefId: snapshots.spearId, isSelected: true };
  const isSpearSlotAsItWas = (hands) =>
    hands.slots[0].itemDefId === spearSlot.itemDefId && hands.slots[0].isSelected === true;

  // ---- The spear, next to the airplane, hands free ----
  await loadSnapshot(page, snapshots.withSpear);
  const free = await readHands(page);
  report.handsFree = free;
  results.push(
    check(
      'hands free next to the airplane: the spear is in its hand, J thrusts, K lifts',
      free.spear === 'ready' &&
        free.heldItem.slot === 1 &&
        free.heldItem.itemDefId === snapshots.spearId &&
        free.heldItem.isPutAway === false &&
        free.itemUse === 'thrust' &&
        free.interaction === 'lift',
      JSON.stringify({ spear: free.spear, heldItem: free.heldItem, itemUse: free.itemUse }),
    ),
  );
  const graphiteInHand = await countGraphitePixelsInSlot(page, 1);
  await takeScreenshot('after-1-spear-in-hand-next-to-airplane');

  // ---- K lifts the airplane: the spear is put away ----
  await pressKey(page, 'k');
  const carrying = await waitForHands(page, 'the airplane lifted', (hands) => hands.isCarrying);
  report.carrying = carrying;
  results.push(
    check(
      'carrying: the sim gives no spear in its hand, and says the slots are put away',
      carrying.spear === null &&
        carrying.heldItem.slot === null &&
        carrying.heldItem.itemDefId === null &&
        carrying.heldItem.isPutAway === true,
      JSON.stringify({ spear: carrying.spear, heldItem: carrying.heldItem }),
    ),
  );
  results.push(
    check(
      'carrying: the spear stays in its slot, which stays the selected one',
      isSpearSlotAsItWas(carrying),
      JSON.stringify(carrying.slots[0]),
    ),
  );
  results.push(
    check(
      'carrying: J and L are not offered, and K is to put the airplane down',
      carrying.itemUse === null &&
        carrying.canSwitchItemUse === false &&
        carrying.interaction === 'putDown',
      JSON.stringify({ itemUse: carrying.itemUse, interaction: carrying.interaction }),
    ),
  );
  await takeScreenshot('after-2-carrying-spear-put-away');
  const graphitePutAway = await countGraphitePixelsInSlot(page, 1);
  report.graphitePixelsInSlot = { inHand: graphiteInHand, putAway: graphitePutAway };
  results.push(
    check(
      'carrying: the slot is drawn faint on the HUD, with nothing in it as dark as graphite',
      graphiteInHand > 200 && graphitePutAway === 0,
      `graphite pixels in the slot: ${graphiteInHand} in its hand, ${graphitePutAway} put away`,
    ),
  );

  // ---- The keys that do nothing ----
  for (const key of ['j', 'l', '1']) {
    await pressKey(page, key);
    const after = await readHands(page);
    report[`carryingAfter_${key}`] = after;
    results.push(
      check(
        `carrying: ${key.toUpperCase()} does nothing`,
        after.isCarrying &&
          after.airplane === 'carried' &&
          after.spear === null &&
          isSpearSlotAsItWas(after),
        JSON.stringify({ airplane: after.airplane, spear: after.spear, slot: after.slots[0] }),
      ),
    );
  }

  // ---- K puts the airplane down: the spear is back with no other press ----
  await pressKey(page, 'k');
  const putDown = await waitForHands(page, 'the airplane put down', (hands) => !hands.isCarrying);
  report.putDown = putDown;
  results.push(
    check(
      'put down: the spear is in its hand again, ready, with no other press, and J thrusts',
      putDown.spear === 'ready' &&
        putDown.heldItem.slot === 1 &&
        putDown.heldItem.isPutAway === false &&
        putDown.itemUse === 'thrust',
      JSON.stringify({ spear: putDown.spear, heldItem: putDown.heldItem }),
    ),
  );
  await takeScreenshot('after-3-put-down-spear-in-hand-again');
  const graphiteAgain = await countGraphitePixelsInSlot(page, 1);
  results.push(
    check(
      'put down: the slot is drawn in graphite again',
      graphiteAgain > 200,
      `${graphiteAgain} graphite pixels in the slot`,
    ),
  );

  // ---- A thrust under way when the airplane is lifted ----
  await page.keyboard.press('j');
  await page.keyboard.press('k');
  const liftedInThrust = await waitForHands(page, 'lifted', (hands) => hands.isCarrying);
  report.liftedInThrust = liftedInThrust;
  results.push(
    check(
      'J then K at once: the airplane is lifted and the spear is out of its hand',
      liftedInThrust.spear === null && liftedInThrust.heldItem.isPutAway,
      JSON.stringify({ spear: liftedInThrust.spear }),
    ),
  );
  await page.waitForTimeout(900);

  // ---- Seated in the airplane ----
  const edge = await page.evaluate(() => window.__game.level.floor[0].end.x);
  await walkRightTo(page, edge - PUT_DOWN_BEFORE_EDGE);
  await pressKey(page, 'k');
  const onEdge = await waitForHands(page, 'the airplane on the edge', (hands) => !hands.isCarrying);
  results.push(
    check(
      'put down on the edge: the spear is in its hand, and K boards the airplane',
      onEdge.spear === 'ready' && onEdge.interaction === 'board',
      JSON.stringify({ spear: onEdge.spear, interaction: onEdge.interaction }),
    ),
  );
  const snapshotOnEdge = await page.evaluate(() => window.__game.takeSnapshot());
  // Left alone the airplane sinks into the gap in about a second: no waiting from here on, and
  // the picture of it is taken on a second flight below.
  await page.keyboard.press('k');
  const seated = await waitForHands(page, 'seated', (hands) => hands.action === 'seated');
  report.seated = seated;
  results.push(
    check(
      'seated: no spear in its hand, the slots put away, J and L not offered',
      seated.spear === null &&
        seated.heldItem.isPutAway === true &&
        seated.heldItem.slot === null &&
        seated.itemUse === null &&
        seated.canSwitchItemUse === false &&
        isSpearSlotAsItWas(seated),
      JSON.stringify({ spear: seated.spear, heldItem: seated.heldItem, itemUse: seated.itemUse }),
    ),
  );
  await page.keyboard.press('j');
  await page.keyboard.press('1');
  const seatedAfterKeys = await readHands(page);
  report.seatedAfterKeys = seatedAfterKeys;
  results.push(
    check(
      'seated: J and 1 do nothing',
      seatedAfterKeys.action === 'seated' &&
        seatedAfterKeys.spear === null &&
        isSpearSlotAsItWas(seatedAfterKeys),
      JSON.stringify({ action: seatedAfterKeys.action, slot: seatedAfterKeys.slots[0] }),
    ),
  );
  await page.keyboard.press('Space');
  const jumpedOut = await waitForHands(page, 'out of its seat', (hands) => hands.action !== 'seated');
  report.jumpedOut = jumpedOut;
  results.push(
    check(
      'jumped out: the spear is in its hand again with no other press',
      jumpedOut.action === 'jumping' &&
        jumpedOut.spear === 'ready' &&
        jumpedOut.heldItem.slot === 1 &&
        jumpedOut.heldItem.isPutAway === false,
      JSON.stringify({ action: jumpedOut.action, spear: jumpedOut.spear }),
    ),
  );

  // The same boarding again, for the picture: taking one outlasts the flight.
  await loadSnapshot(page, snapshotOnEdge);
  await page.keyboard.press('k');
  await waitForHands(page, 'seated', (hands) => hands.action === 'seated');
  await page.screenshot({ path: path.join(PROOF, 'after-4-seated-spear-put-away.png') });

  // ---- The paper: neither folded nor rolled while carrying ----
  await loadSnapshot(page, snapshots.withPaper);
  const paperFree = await readHands(page);
  await pressKey(page, 'k');
  const paperCarried = await waitForHands(page, 'the airplane lifted', (hands) => hands.isCarrying);
  await pressKey(page, 'j');
  await pressKey(page, 'l');
  const paperAfterKeys = await readHands(page);
  report.paper = { free: paperFree, carried: paperCarried, afterKeys: paperAfterKeys };
  results.push(
    check(
      'the paper: J folds it with hands free, and is not offered while carrying',
      paperFree.itemUse === 'craft' &&
        paperFree.wouldMake !== null &&
        paperCarried.itemUse === null &&
        paperCarried.wouldMake === null,
      JSON.stringify({ free: paperFree.itemUse, carried: paperCarried.itemUse }),
    ),
  );
  results.push(
    check(
      'the paper: J and L while carrying leave it a sheet of paper in its slot',
      paperAfterKeys.isCarrying &&
        paperAfterKeys.slots[0].itemDefId === paperFree.slots[0].itemDefId &&
        paperAfterKeys.slots[0].isSelected === true,
      JSON.stringify(paperAfterKeys.slots[0]),
    ),
  );
  await takeScreenshot('after-5-carrying-paper-no-fold-offered');
  await pressKey(page, 'k');
  const paperPutDown = await waitForHands(page, 'put down', (hands) => !hands.isCarrying);
  results.push(
    check(
      'the paper: put down, J folds it again',
      paperPutDown.itemUse === 'craft' && paperPutDown.heldItem.slot === 1,
      JSON.stringify({ itemUse: paperPutDown.itemUse }),
    ),
  );

  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game.close();
}

report.results = results;
writeProof('02-put-away-while-carrying.json', report);
process.exit(summarize(results) ? 0 : 1);
