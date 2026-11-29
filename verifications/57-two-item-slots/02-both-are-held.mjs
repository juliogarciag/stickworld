/* global window */
/**
 * The ticket's promise, played with the real keys in the real app: the stick man that holds the
 * airplane and reads the spear's letter keeps the airplane, gets the paper in its other slot,
 * rolls it there, and chooses between the two with the slot keys. Then it walks into the enemy
 * and the level starts again with both still held and the airplane in its hand.
 */
import { check, summarize, writeProof } from './lib.mjs';
import { findLetter, foldAirplane, getItems, openGame, press, readHeld, standAt, takeScreenshot } from './game.mjs';

/** A port no other session uses, and not the one of the dev server left running (5257). */
const PORT = 6158;
const results = [];
const report = {};
const isSame = (one, other) => JSON.stringify(one) === JSON.stringify(other);
const getKeysShown = (held) => held.slots.map((itemSlot) => itemSlot.isKeyShown);
const getSelected = (held) => held.slots.find((itemSlot) => itemSlot.isSelected)?.item ?? null;
let game;
try {
  game = await openGame(PORT);
  const { page, pageErrors } = game;

  const atStart = await readHeld(page);
  report.atStart = atStart;
  results.push(
    check(
      'the stick man has two slots, both empty and none selected at the start',
      isSame(getItems(atStart), [null, null]) && getSelected(atStart) === null,
      JSON.stringify(atStart.slots.map((itemSlot) => [itemSlot.item, itemSlot.isSelected])),
    ),
  );
  const [first, second] = atStart.slots.map((itemSlot) => itemSlot.onPage);
  results.push(
    check(
      'the slots are side by side in the top right corner, slot 1 to the left of slot 2, inside the page',
      first.x + first.width < second.x &&
        first.y === second.y &&
        second.x + second.width < page.viewportSize().width &&
        first.x > page.viewportSize().width / 2,
      `slot 1 at x ${first.x.toFixed(0)}, slot 2 at x ${second.x.toFixed(0)}`,
    ),
  );

  await foldAirplane(page);
  const holdingAirplane = await readHeld(page);
  report.holdingAirplane = holdingAirplane;
  results.push(
    check(
      'the airplane folded from the first letter’s paper is in slot 1, in its hand',
      isSame(getItems(holdingAirplane), ['paper airplane', null]) &&
        getSelected(holdingAirplane) === 'paper airplane',
      JSON.stringify(getItems(holdingAirplane)),
    ),
  );
  results.push(
    check(
      'no slot key is shown with one item held: there is nothing to choose between',
      isSame(getKeysShown(holdingAirplane), [false, false]),
    ),
  );
  await takeScreenshot(page, 'after-1-airplane-held.png');

  // The owner's case: at the spear's letter with the airplane still in a slot.
  await standAt(page, (await findLetter(page, 'spear')) - 0.2);
  results.push(check('K offers to read the spear’s letter', (await readHeld(page)).interaction === 'read'));
  await press(page, 'k');
  const reading = await readHeld(page);
  report.reading = reading;
  results.push(
    check(
      'while the stick man reads the spear’s letter nothing is given yet: the letter is the paper',
      isSame(getItems(reading), ['paper airplane', null]) && reading.interaction === 'putLetterAway',
      JSON.stringify(getItems(reading)),
    ),
  );

  await press(page, 'k');
  const putAway = await readHeld(page);
  report.putAway = putAway;
  results.push(
    check(
      'putting the spear’s letter away keeps the airplane: the paper goes into slot 2, in its hand',
      isSame(getItems(putAway), ['paper airplane', 'paper']) && getSelected(putAway) === 'paper',
      JSON.stringify(getItems(putAway)),
    ),
  );
  results.push(
    check(
      'and teaches the spear',
      isSame(putAway.knownRecipes, ['paper airplane', 'spear']),
      JSON.stringify(putAway.knownRecipes),
    ),
  );
  results.push(
    check(
      'the next prompt is the roll, and there is nothing to switch: it holds an airplane already',
      putAway.itemUse === 'craft' && putAway.wouldMake === 'spear' && !putAway.canSwitchItemUse,
      `J: ${putAway.itemUse} ${putAway.wouldMake}, L: ${putAway.canSwitchItemUse}`,
    ),
  );
  // The folded letter has flown to slot 2 and landed there as the paper.
  await page.waitForTimeout(1200);
  await takeScreenshot(page, 'after-2-spear-letter-read-both-held.png');
  await press(page, 'j');
  const both = await readHeld(page);
  report.both = both;
  results.push(
    check(
      'rolled, the airplane and the spear are both held, the spear in its hand',
      isSame(getItems(both), ['paper airplane', 'spear']) && getSelected(both) === 'spear',
      JSON.stringify(getItems(both)),
    ),
  );
  results.push(check('J thrusts the spear', both.itemUse === 'thrust', both.itemUse));
  results.push(
    check(
      'with two items held, the key of the slot that is not in its hand is shown: the 1 under the airplane',
      isSame(getKeysShown(both), [true, false]),
      JSON.stringify(getKeysShown(both)),
    ),
  );
  await takeScreenshot(page, 'after-3-airplane-and-spear-spear-in-hand.png');

  await press(page, '1');
  const airplaneInHand = await readHeld(page);
  results.push(
    check(
      'the 1 key takes the airplane in its hand, and J would set it down',
      getSelected(airplaneInHand) === 'paper airplane' && airplaneInHand.itemUse === 'place',
      `${getSelected(airplaneInHand)}, J: ${airplaneInHand.itemUse}`,
    ),
  );
  results.push(
    check(
      'and then the 2 is shown under the spear',
      isSame(getKeysShown(airplaneInHand), [false, true]),
      JSON.stringify(getKeysShown(airplaneInHand)),
    ),
  );
  await takeScreenshot(page, 'after-4-airplane-in-hand-key-2-shown.png');
  await press(page, '1');
  results.push(
    check(
      'pressing the selected slot’s key again changes nothing: there is no empty hand',
      getSelected(await readHeld(page)) === 'paper airplane',
    ),
  );
  await press(page, '2');
  const spearInHand = await readHeld(page);
  results.push(
    check(
      'the 2 key takes the spear in its hand again',
      getSelected(spearInHand) === 'spear' && spearInHand.itemUse === 'thrust',
      `${getSelected(spearInHand)}, J: ${spearInHand.itemUse}`,
    ),
  );
  results.push(
    check(
      'nothing was lost on the way: both are still held, and no sheet lies about or falls',
      isSame(getItems(spearInHand), ['paper airplane', 'spear']) && spearInHand.spareItems === 0,
    ),
  );

  // A death with both: it walks into the club without thrusting.
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => window.__game.getStickMan().action === 'struck', null, {
    timeout: 20000,
  });
  await page.keyboard.up('ArrowRight');
  const struck = await readHeld(page);
  results.push(
    check(
      'struck down, no slot key is shown: the stick man takes no commands',
      struck.stickMan.action === 'struck' && isSame(getKeysShown(struck), [false, false]),
      `${struck.stickMan.action}, ${JSON.stringify(getKeysShown(struck))}`,
    ),
  );
  await takeScreenshot(page, 'after-5-struck-with-both.png');
  const startX = await page.evaluate(() => window.__game.level.start.x);
  await page.waitForFunction(
    (x) =>
      window.__game.getStickMan().action !== 'struck' &&
      Math.abs(window.__game.getStickMan().feet.x - x) < 0.5,
    startX,
    { timeout: 10000 },
  );
  await page.waitForTimeout(300);
  const retry = await readHeld(page);
  report.retry = retry;
  results.push(
    check(
      'the level starts again with both still held, and the airplane, needed first, in its hand',
      isSame(getItems(retry), ['paper airplane', 'spear']) && getSelected(retry) === 'paper airplane',
      `${JSON.stringify(getItems(retry))}, in hand: ${getSelected(retry)}`,
    ),
  );
  results.push(
    check(
      'no letter lies there to be read twice, and no sheet waits where the spear’s letter was',
      retry.letters.length === 0 && retry.spareItems === 0,
      `letters ${retry.letters.length}, sheets ${retry.spareItems}`,
    ),
  );
  await takeScreenshot(page, 'after-6-retry-both-kept.png');

  // Setting the airplane down uses it up: the spear is then the item in its hand.
  await press(page, 'j');
  const setDown = await readHeld(page);
  report.setDown = setDown;
  results.push(
    check(
      'J sets the airplane down, its slot is empty, and the spear is in its hand without a key pressed',
      isSame(getItems(setDown), [null, 'spear']) &&
        getSelected(setDown) === 'spear' &&
        setDown.airplaneInWorld !== null,
      `${JSON.stringify(getItems(setDown))}, in hand: ${getSelected(setDown)}`,
    ),
  );
  await takeScreenshot(page, 'after-7-airplane-set-down-spear-in-hand.png');
  await press(page, '1');
  results.push(
    check(
      'the key of the empty slot selects nothing',
      getSelected(await readHeld(page)) === 'spear',
    ),
  );

  results.push(check('no page errors', pageErrors.length === 0, pageErrors.join(' | ')));
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game?.close();
}
report.results = results;
writeProof('02-both-are-held.json', report);
process.exit(summarize(results) ? 0 : 1);
