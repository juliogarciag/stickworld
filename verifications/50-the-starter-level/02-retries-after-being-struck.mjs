/* global window */
/**
 * A retry in the real app, with the keyboard: the stick man plays the Starter level as far as the
 * enemy with the spear in its hand, walks into the club, and the level starts again from its
 * beginning. Both letters are read and gone, so this is the case with one item slot and two things
 * needed: the airplane is in its hand at the start, the paper for the spear lies where the spear's
 * letter was, and the flag is reached again without reading anything and without the switch key.
 */
import { check, summarize, writeProof } from './lib.mjs';
import {
  boardAndFly,
  jumpGap,
  measureSpearReach,
  openGame,
  readLayout,
  readState,
  setAirplaneOnEdge,
  shoot,
  tearEnemy,
  waitUntil,
  waitUntilOnOwnFeet,
  walkRightTo,
} from './play.mjs';

/** A port no other session uses, and not the one of the dev server left running for the human. */
const PORT = 5952;
const CLIMB_TICKS = 22;
const results = [];
const report = {};

let game;
try {
  game = await openGame(PORT, results);
  const { page } = game;
  const layout = await readLayout(page);
  const [smallGap, largerGap, longGap] = layout.gaps;

  // The first try, as far as the spear.
  await jumpGap(page, smallGap, layout);
  await jumpGap(page, largerGap, layout);
  await walkRightTo(page, layout.airplaneLetterAt.x);
  for (const key of ['KeyK', 'KeyK', 'KeyJ']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(120);
  }
  await setAirplaneOnEdge(page, longGap, layout);
  await boardAndFly(page, CLIMB_TICKS);
  await waitUntilOnOwnFeet(page);
  await walkRightTo(page, layout.spearLetterAt.x);
  for (const key of ['KeyK', 'KeyK', 'KeyJ']) {
    await page.keyboard.press(key);
    await page.waitForTimeout(120);
  }
  const withSpear = await readState(page);
  results.push(
    check(
      'first try: both letters read, the spear in the hand, on the far side',
      withSpear.slot === layout.ids.spear &&
        withSpear.letters.length === 0 &&
        withSpear.feet.x > longGap.end,
      `slot ${withSpear.slot}, letters ${withSpear.letters.length}, feet ${withSpear.feet.x.toFixed(2)}`,
    ),
  );

  // It walks into the club without thrusting.
  await page.keyboard.down('ArrowRight');
  await waitUntil(page, () => window.__game.getStickMan().action === 'struck', undefined, 40000);
  await page.keyboard.up('ArrowRight');
  const struck = await readState(page);
  await shoot(page, '02-a-struck-down');
  results.push(
    check(
      'walking into the enemy without thrusting gets the stick man struck down, short of its post',
      struck.action === 'struck' && struck.feet.x < layout.postAt.x && !struck.flag.isReached,
      `struck at ${struck.feet.x.toFixed(2)}, post at ${layout.postAt.x}`,
    ),
  );

  // The level starts again from its beginning.
  await waitUntil(page, () => window.__game.getStickMan().action !== 'struck');
  await page.waitForTimeout(1200);
  const again = await readState(page);
  await shoot(page, '02-b-started-again');
  results.push(
    check(
      'the level starts again from its beginning: no checkpoint',
      again.level === layout.levelId && Math.abs(again.feet.x - layout.start.x) < 0.01,
      `feet ${again.feet.x}`,
    ),
  );
  results.push(
    check(
      'with the airplane in the hand, in place of the spear: what is needed first',
      again.slot === layout.ids.airplane && again.isSlotSelected && again.itemUse === 'place',
      `slot ${again.slot}, J would ${again.itemUse}`,
    ),
  );
  results.push(
    check(
      'no letter lies there to be read twice, and a sheet of paper lies where the spear’s letter was',
      again.letters.length === 0 &&
        again.spareItems.length === 1 &&
        again.spareItems[0].position.x === layout.spearLetterAt.x &&
        again.spareItems[0].height === 0 &&
        again.spareItems[0].itemDefId === layout.ids.paper,
      JSON.stringify(again.spareItems),
    ),
  );
  results.push(
    check(
      'the enemy is back at its post, and the notes are there again',
      again.enemies.length === 1 &&
        again.enemies[0].x === layout.postAt.x &&
        !again.enemies[0].isTorn &&
        again.notes.includes('jump'),
      `${JSON.stringify(again.enemies)}; notes ${again.notes.join(', ')}`,
    ),
  );

  // The retry: walk, jump, jump, set down, board. No letter, no fold.
  await jumpGap(page, smallGap, layout);
  await jumpGap(page, largerGap, layout);
  const onEdge = await setAirplaneOnEdge(page, longGap, layout);
  results.push(
    check(
      'the retry of the flight is walk, jump, jump, set down, board: the airplane sits on the edge',
      onEdge.airplane?.isOnEdge === true && onEdge.interaction === 'board',
      JSON.stringify(onEdge.airplane),
    ),
  );
  await boardAndFly(page, CLIMB_TICKS);
  await waitUntilOnOwnFeet(page);
  const landed = await readState(page);
  results.push(
    check(
      'it lands on the far side with an empty hand, and nothing has fallen from the sky: the sheet is still the one that lies there',
      landed.feet.x > longGap.end &&
        landed.slot === null &&
        landed.spareItems.length === 1 &&
        landed.spareItems[0].height === 0,
      `feet ${landed.feet.x.toFixed(2)}, slot ${landed.slot}, sheets ${landed.spareItems.length}`,
    ),
  );

  // The sheet where the letter was.
  await walkRightTo(page, layout.spearLetterAt.x);
  await page.waitForTimeout(500);
  const atSheet = await readState(page);
  await shoot(page, '02-c-paper-where-the-spear-letter-was');
  await page.keyboard.press('KeyK');
  await waitUntil(page, (id) => window.__game.getItemSlots()[0].itemDefId === id, layout.ids.paper);
  const pickedUp = await readState(page);
  await page.keyboard.press('KeyJ');
  await waitUntil(page, (id) => window.__game.getItemSlots()[0].itemDefId === id, layout.ids.spear);
  const rolled = await readState(page);
  results.push(
    check(
      'K picks the paper up, and J rolls it into the spear with no switch: paper picked up there is for the spear',
      atSheet.interaction === 'pickUp' &&
        pickedUp.spareItems.length === 0 &&
        pickedUp.itemUse === 'craft' &&
        pickedUp.canMake === 'spear' &&
        rolled.slot === layout.ids.spear,
      `K would ${atSheet.interaction}; J would ${pickedUp.itemUse} ${pickedUp.canMake}; slot ${rolled.slot}`,
    ),
  );
  await page.waitForTimeout(300);
  await shoot(page, '02-d-spear-rolled-again');

  // And on to the flag.
  const reach = await measureSpearReach(page);
  const wasTorn = await tearEnemy(page, reach);
  await shoot(page, '02-e-enemy-torn');
  await page.keyboard.down('ArrowRight');
  await waitUntil(page, () => window.__game.getFlag().isReached, undefined, 40000);
  await page.keyboard.up('ArrowRight');
  const atFlag = await readState(page);
  results.push(
    check(
      'the retry reaches the flag the intended way: the enemy torn, the game over',
      wasTorn && atFlag.flag.isReached && atFlag.ending.isOver && atFlag.level === layout.levelId,
      `torn ${wasTorn}, ending ${JSON.stringify(atFlag.ending)}`,
    ),
  );
  await page.waitForTimeout(1500);
  await shoot(page, '02-f-flag-after-the-retry');

  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
  report.struck = struck;
  report.again = again;
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
  await game?.page.screenshot({ path: 'proof/02-failed.png' }).catch(() => undefined);
} finally {
  await game?.close();
}

report.results = results;
writeProof('02-retries-after-being-struck.json', report);
process.exit(summarize(results) ? 0 : 1);
