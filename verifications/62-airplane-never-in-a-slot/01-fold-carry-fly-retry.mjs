/* global window */
/**
 * The Starter level played in the real app with the keys a player has, from the first step to a
 * death at the enemy and the retry after it. What is checked is what ticket 62 promises: the
 * fold puts the airplane over the stick man's head and never in a slot, K is the airplane's only
 * key, the slot keys do nothing while it is carried, the fold is not offered while an airplane is
 * in the world, and a level that starts again gives the airplane back lying where its letter was,
 * with the spear kept and in its hand.
 */
import { check, summarize, writeProof } from './lib.mjs';
import {
  jumpOver,
  openGame,
  pressKey,
  readGame,
  readLevel,
  takeScreenshot,
  waitForGame,
  waitTicks,
  walkTo,
} from './play.mjs';

/** Not the port of the dev server left running for the human (5262). */
const PORT = 5362;
/**
 * The three numbers of this script that are a player's choices and not read from the game, which
 * does not expose the tuning behind them. Each fails a check loudly if tuning moves under it.
 */
/** Metres before an edge at which a jump over a gap takes off. */
const TAKE_OFF_BEFORE_EDGE = 0.2;
/** Ticks the nose is held up after boarding: a climb that crosses the long gap. */
const CLIMB_TICKS = 22;
/**
 * How far from the edge the stick man stands to put the airplane down on it, in airplane lengths:
 * its middle then comes down short of the edge with its nose out over the gap.
 */
const PUT_DOWN_FROM_EDGE = 0.75;
const results = [];
const report = {};
let game;

try {
  game = await openGame({ port: PORT, results });
  const { page } = game;
  const level = await readLevel(page);
  const [smallGap, largerGap, longGap] = level.gaps;
  const [airplaneLetter, spearLetter] = level.placements.filter((placement) =>
    placement.name?.includes('letter'),
  );
  const paperId = Number(
    Object.entries(level.itemNames).find(([, name]) => name === 'paper')[0],
  );
  const spearId = Number(
    Object.entries(level.itemNames).find(([, name]) => name === 'spear')[0],
  );
  report.level = level;

  // ---- Walk, jump, jump, read the letter.
  await jumpOver(page, smallGap, TAKE_OFF_BEFORE_EDGE);
  await jumpOver(page, largerGap, TAKE_OFF_BEFORE_EDGE);
  await walkTo(page, airplaneLetter.x);
  await pressKey(page, 'k');
  await pressKey(page, 'k');
  const withPaper = await readGame(page);
  results.push(
    check(
      'the letter gives the paper into a slot, and J would fold it',
      withPaper.slots[0].itemDefId === paperId &&
        withPaper.itemUse === 'craft' &&
        withPaper.crafting.canMake?.name === 'paper airplane' &&
        withPaper.airplane === null,
      JSON.stringify({ slots: withPaper.slots, itemUse: withPaper.itemUse }),
    ),
  );
  await takeScreenshot(page, '01-paper-in-hand-j-folds');

  // ---- J folds: the airplane is over its head at once, and no slot holds it.
  await pressKey(page, 'j');
  const folded = await readGame(page);
  const areSlotsEmpty = (state) => state.slots.every((slot) => slot.itemDefId === null);
  results.push(
    check(
      'J folds the paper and the airplane is over the stick man’s head at once, carried',
      folded.airplane?.state === 'carried' && folded.stickMan.isCarrying === true,
      JSON.stringify(folded.airplane),
    ),
  );
  results.push(
    check(
      'no slot holds an airplane: the paper left its slot and both slots are empty',
      areSlotsEmpty(folded),
      JSON.stringify(folded.slots),
    ),
  );
  results.push(
    check(
      'carrying, J has no use, K would put the airplane down, and the stick man is told to take it to the edge',
      folded.itemUse === null &&
        folded.interaction === 'putDown' &&
        folded.flyingHint === 'takeToEdge',
      JSON.stringify({
        itemUse: folded.itemUse,
        interaction: folded.interaction,
        flyingHint: folded.flyingHint,
      }),
    ),
  );
  await takeScreenshot(page, '02-folded-airplane-over-head-slots-empty');

  // ---- J, 1 and 2 do nothing while it carries.
  for (const key of ['j', '1', '2', 'l']) {
    await pressKey(page, key);
  }
  const afterDeadKeys = await readGame(page);
  results.push(
    check(
      'J, L and the slot keys change nothing while the airplane is carried',
      afterDeadKeys.airplane?.state === 'carried' &&
        areSlotsEmpty(afterDeadKeys) &&
        afterDeadKeys.heldItem.isPutAway === true &&
        afterDeadKeys.slots.every((slot) => !slot.isKeyShown),
      JSON.stringify({ airplane: afterDeadKeys.airplane?.state, held: afterDeadKeys.heldItem }),
    ),
  );

  // ---- K puts it down on the edge; J never does anything to it; K boards.
  // Its middle comes down a little short of the edge with its nose out over the gap.
  await walkTo(page, longGap.start - folded.airplane.length * PUT_DOWN_FROM_EDGE);
  await pressKey(page, 'k');
  const onEdge = await readGame(page);
  results.push(
    check(
      'K puts the airplane down on the edge, where it is ready to board',
      onEdge.airplane?.state === 'resting' &&
        onEdge.airplane.isOnEdge === true &&
        onEdge.interaction === 'board' &&
        onEdge.flyingHint === 'readyToBoard',
      JSON.stringify({ airplane: onEdge.airplane, interaction: onEdge.interaction }),
    ),
  );
  await pressKey(page, 'j');
  const afterJ = await readGame(page);
  results.push(
    check(
      'J does nothing to an airplane on the floor: it is K’s alone',
      afterJ.itemUse === null &&
        afterJ.airplane?.state === 'resting' &&
        afterJ.airplane.position.x === onEdge.airplane.position.x &&
        areSlotsEmpty(afterJ),
      JSON.stringify({ itemUse: afterJ.itemUse, airplane: afterJ.airplane?.state }),
    ),
  );
  await takeScreenshot(page, '03-put-down-on-the-edge-with-k');

  // ---- Board and fly across: a climb held for a third of a second.
  await page.keyboard.press('k');
  await page.keyboard.down('ArrowUp');
  await waitTicks(page, CLIMB_TICKS);
  await page.keyboard.up('ArrowUp');
  await takeScreenshot(page, '04-in-flight');
  const landed = await waitForGame(
    page,
    'the stick man standing on the far side',
    (state) => state.stickMan.action === 'standing' && state.stickMan.feet.x > longGap.end,
  );
  results.push(
    check(
      'the flight crosses the long gap and the airplane lies on the far side, still in the world',
      landed.airplane?.state === 'resting' && landed.stickMan.feet.x < spearLetter.x,
      `stands at ${landed.stickMan.feet.x.toFixed(2)}`,
    ),
  );

  // ---- The spear's letter, with an airplane in the world: the paper is for the spear only.
  await walkTo(page, spearLetter.x);
  await pressKey(page, 'k');
  await pressKey(page, 'k');
  const withSecondPaper = await readGame(page);
  results.push(
    check(
      'with an airplane in the world the fold is not offered: the paper is for the spear, with nothing to switch',
      withSecondPaper.airplane !== null &&
        withSecondPaper.slots.some((slot) => slot.itemDefId === paperId) &&
        withSecondPaper.itemUse === 'craft' &&
        withSecondPaper.crafting.canMake?.name === 'spear' &&
        withSecondPaper.crafting.couldMakeInstead === null &&
        withSecondPaper.canSwitchItemUse === false,
      JSON.stringify(withSecondPaper.crafting),
    ),
  );
  await takeScreenshot(page, '05-paper-is-for-the-spear-while-airplane-in-world');
  await pressKey(page, 'j');
  const withSpear = await readGame(page);
  results.push(
    check(
      'J rolls the spear, in the slot the paper was in, and it is in the stick man’s hand',
      withSpear.slots.some((slot) => slot.itemDefId === spearId && slot.isSelected) &&
        withSpear.spear?.action === 'ready' &&
        withSpear.itemUse === 'thrust',
      JSON.stringify(withSpear.slots),
    ),
  );

  // ---- Tickets 61 and 62 together: lifting the airplane puts the spear away, K gives it back.
  await walkTo(page, landed.airplane.position.x);
  const nextToAirplane = await readGame(page);
  await pressKey(page, 'k');
  const carryingWithSpear = await readGame(page);
  results.push(
    check(
      'K lifts the airplane (never J), and with both hands on it the spear is put away in its slot',
      nextToAirplane.interaction === 'lift' &&
        carryingWithSpear.airplane?.state === 'carried' &&
        carryingWithSpear.heldItem.isPutAway === true &&
        carryingWithSpear.spear === null &&
        carryingWithSpear.itemUse === null &&
        carryingWithSpear.slots.some((slot) => slot.itemDefId === spearId),
      JSON.stringify({ held: carryingWithSpear.heldItem, slots: carryingWithSpear.slots }),
    ),
  );
  await takeScreenshot(page, '06-airplane-over-head-spear-put-away');
  for (const key of ['j', '1', '2', 'l']) {
    await pressKey(page, key);
  }
  const afterKeysWithSpear = await readGame(page);
  results.push(
    check(
      'with the spear in a slot too, J, L and the slot keys change nothing while the airplane is carried, and no slot’s key is shown',
      JSON.stringify(afterKeysWithSpear.slots) === JSON.stringify(carryingWithSpear.slots) &&
        JSON.stringify(afterKeysWithSpear.heldItem) === JSON.stringify(carryingWithSpear.heldItem) &&
        afterKeysWithSpear.airplane?.state === 'carried' &&
        afterKeysWithSpear.spear === null &&
        afterKeysWithSpear.slots.every((slot) => !slot.isKeyShown),
      JSON.stringify(afterKeysWithSpear.slots),
    ),
  );
  await pressKey(page, 'k');
  const spearBack = await readGame(page);
  results.push(
    check(
      'K puts the airplane down and the spear is in its hand again with no other press',
      spearBack.airplane?.state === 'resting' &&
        spearBack.spear?.action === 'ready' &&
        spearBack.itemUse === 'thrust',
      JSON.stringify(spearBack.heldItem),
    ),
  );

  // ---- A death at the enemy: walk into the club without thrusting.
  await page.keyboard.down('ArrowRight');
  await waitForGame(page, 'the stick man struck down', (state) => state.stickMan.action === 'struck');
  await page.keyboard.up('ArrowRight');
  const retry = await waitForGame(
    page,
    'the level started again',
    (state) => state.stickMan.action !== 'struck' && state.stickMan.feet.x < smallGap.start,
  );
  results.push(
    check(
      'the level starts again with a new airplane lying where its letter was, not in a slot and not in its hands',
      retry.airplane?.state === 'resting' &&
        retry.airplane.position.x === airplaneLetter.x &&
        retry.stickMan.isCarrying === false &&
        retry.stickMan.feet.x === level.start.x,
      JSON.stringify(retry.airplane),
    ),
  );
  results.push(
    check(
      'the spear it died with is kept and in its hand, and no letter or sheet lies there to be read or picked up twice',
      retry.slots.filter((slot) => slot.itemDefId === spearId).length === 1 &&
        retry.slots.filter((slot) => slot.itemDefId !== null).length === 1 &&
        retry.heldItem.isPutAway === false &&
        retry.itemUse === 'thrust' &&
        retry.letters.length === 0 &&
        retry.spareItems.length === 0,
      JSON.stringify({ slots: retry.slots, letters: retry.letters, spare: retry.spareItems }),
    ),
  );
  // The picture is of the retry under way: the spear in its hand, the airplane two gaps ahead.
  // That the new airplane is drawn where it lies at once, and not slid in from where the old one
  // lay, is held by `render/airplane.test.ts`, not by this picture.
  await walkTo(page, smallGap.start - 2);
  await takeScreenshot(page, '07-retry-spear-in-hand-airplane-waits-at-its-letter');

  // ---- The retry: walk, jump, jump, lift, put down, board, fly, thrust, flag.
  await jumpOver(page, smallGap, TAKE_OFF_BEFORE_EDGE);
  await jumpOver(page, largerGap, TAKE_OFF_BEFORE_EDGE);
  await walkTo(page, airplaneLetter.x);
  const atAirplane = await readGame(page);
  await takeScreenshot(page, '07b-retry-the-airplane-lies-where-its-letter-was');
  await pressKey(page, 'k');
  const pastGaps = await readGame(page);
  results.push(
    check(
      'past both gaps the airplane lies there and K lifts it: nothing is read, picked up or folded, and no sheet fell',
      atAirplane.interaction === 'lift' &&
        atAirplane.airplane?.position.x === airplaneLetter.x &&
        pastGaps.airplane?.state === 'carried' &&
        pastGaps.spareItems.length === 0,
      JSON.stringify({ interaction: atAirplane.interaction, airplane: pastGaps.airplane?.state }),
    ),
  );
  await walkTo(page, longGap.start - pastGaps.airplane.length * PUT_DOWN_FROM_EDGE);
  await pressKey(page, 'k');
  await page.keyboard.press('k');
  await page.keyboard.down('ArrowUp');
  await waitTicks(page, CLIMB_TICKS);
  await page.keyboard.up('ArrowUp');
  const landedAgain = await waitForGame(
    page,
    'the stick man standing on the far side again',
    (state) => state.stickMan.action === 'standing' && state.stickMan.feet.x > longGap.end,
  );
  results.push(
    check(
      'the retry is lift, put down, board, fly: on the far side the spear is in its hand again, nothing read or rolled twice',
      landedAgain.spear?.action === 'ready' &&
        landedAgain.itemUse === 'thrust' &&
        landedAgain.spareItems.length === 0,
      JSON.stringify({ held: landedAgain.heldItem, spare: landedAgain.spareItems }),
    ),
  );
  // Thrust as the enemy comes within the spear's reach, never stopping.
  await page.keyboard.down('ArrowRight');
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const watch = () => {
          const api = window.__game;
          const spear = api.getSpear();
          const enemy = api.getEnemies()[0];
          const reach = Math.abs(spear.tip.x - spear.butt.x);
          if (enemy.position.x - api.getStickMan().feet.x <= reach) {
            resolve();
          } else {
            window.requestAnimationFrame(watch);
          }
        };
        watch();
      }),
  );
  await page.keyboard.press('j');
  const ended = await waitForGame(
    page,
    'the flag reached or the stick man struck',
    (state) => state.flag.isReached || state.stickMan.action === 'struck',
    30000,
  );
  await page.keyboard.up('ArrowRight');
  results.push(
    check(
      'the spear tears the enemy and the stick man reaches the flag',
      ended.flag.isReached === true && ended.stickMan.action !== 'struck',
      JSON.stringify({ flag: ended.flag.isReached, action: ended.stickMan.action }),
    ),
  );
  await takeScreenshot(page, '08-flag-reached-after-the-retry');

  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game?.close();
}

report.results = results;
writeProof('01-fold-carry-fly-retry.json', report);
process.exit(summarize(results) ? 0 : 1);
