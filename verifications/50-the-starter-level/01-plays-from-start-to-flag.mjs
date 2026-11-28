/* global window */
/**
 * The Starter level played in the real app with the keyboard, from its start to its flag, the way
 * it is meant to be played: a walk, two jumps, the airplane's letter, the fold, the flight, the
 * spear's letter, the spear, the enemy torn, the flag, the end of the game.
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
const PORT = 5951;
/** How long the nose is held up after boarding, in ticks: inside the window the sim's tests hold. */
const CLIMB_TICKS = 22;
const results = [];
const report = {};

let game;
try {
  game = await openGame(PORT, results);
  const { page } = game;
  const layout = await readLayout(page);
  report.layout = layout;
  const [smallGap, largerGap, longGap] = layout.gaps;

  // The start: the game opens on the Starter level, the only one, with nothing in the hand.
  const atStart = await readState(page);
  results.push(
    check(
      'the game opens on the Starter level, at its start, with an empty hand and both letters lying',
      layout.levelName === 'Starter' &&
        atStart.level === layout.levelId &&
        Math.abs(atStart.feet.x - layout.start.x) < 0.01 &&
        atStart.slot === null &&
        atStart.letters.length === 2,
      `level ${atStart.level} "${layout.levelName}", feet ${atStart.feet.x}, slot ${atStart.slot}, letters ${atStart.letters.length}`,
    ),
  );
  results.push(
    check(
      'three gaps: a small one, a larger one, and one far longer',
      layout.gaps.length === 3 &&
        smallGap.end - smallGap.start < largerGap.end - largerGap.start &&
        longGap.end - longGap.start > 3 * (largerGap.end - largerGap.start),
      layout.gaps.map((gap) => (gap.end - gap.start).toFixed(1)).join(' m, ') + ' m',
    ),
  );
  await page.waitForTimeout(1500);
  await shoot(page, '01-a-start');

  // A walk: the note about walking is rubbed out.
  await walkRightTo(page, smallGap.start - 2.5);
  const walked = await readState(page);
  results.push(
    check(
      'walking rubs out the note about walking',
      atStart.notes.includes('walk') && !walked.notes.includes('walk'),
      `before: ${atStart.notes.join(', ')}; after: ${walked.notes.join(', ')}`,
    ),
  );
  await shoot(page, '01-b-before-the-first-gap');

  // Two jumps.
  await jumpGap(page, smallGap, layout);
  const pastSmall = await readState(page);
  results.push(
    check(
      'a jump clears the small gap, and the note about jumping is rubbed out',
      pastSmall.feet.x > smallGap.end && pastSmall.feet.y === 0 && !pastSmall.notes.includes('jump'),
      `feet ${pastSmall.feet.x.toFixed(2)}, notes ${pastSmall.notes.join(', ')}`,
    ),
  );
  await jumpGap(page, largerGap, layout);
  const pastLarger = await readState(page);
  results.push(
    check(
      'a jump with the key held clears the larger gap',
      pastLarger.feet.x > largerGap.end && pastLarger.feet.y === 0 && pastLarger.tick > 100,
      `feet ${pastLarger.feet.x.toFixed(2)}`,
    ),
  );
  await shoot(page, '01-c-past-both-gaps');

  // The first letter: it teaches the airplane and gives the sheet of paper, and says so.
  await walkRightTo(page, layout.airplaneLetterAt.x);
  const atLetter = await readState(page);
  await page.keyboard.press('KeyK');
  await waitUntil(page, () => window.__game.getLetters().some((letter) => letter.isBeingRead));
  const reading = await readState(page);
  const read = reading.letters.find((letter) => letter.isBeingRead);
  results.push(
    check(
      'K reads the first letter: it teaches the paper airplane, says it gives a sheet of paper, and the paper is in the hand',
      atLetter.interaction === 'read' &&
        read.teaches === 'paper airplane' &&
        /sheet of paper/.test(read.text) &&
        reading.slot === layout.ids.paper &&
        reading.isSlotSelected,
      `"${read.text}" teaches ${read.teaches}; slot ${reading.slot}`,
    ),
  );
  await page.waitForTimeout(400);
  await shoot(page, '01-d-reading-the-airplane-letter');
  await page.keyboard.press('KeyK');
  await waitUntil(page, () => window.__game.getLetters().length === 1);
  const folded0 = await readState(page);
  await page.keyboard.press('KeyJ');
  await waitUntil(page, (id) => window.__game.getItemSlots()[0].itemDefId === id, layout.ids.airplane);
  const folded = await readState(page);
  results.push(
    check(
      'with the letter put away J folds the paper into the airplane, with no switch offered',
      folded0.itemUse === 'craft' &&
        folded0.canMake === 'paper airplane' &&
        !folded0.canSwitchItemUse &&
        folded.slot === layout.ids.airplane &&
        folded.flyingHint === 'takeToEdge',
      `J would ${folded0.itemUse} ${folded0.canMake}; slot ${folded.slot}; hint ${folded.flyingHint}`,
    ),
  );

  // The flight.
  const onEdge = await setAirplaneOnEdge(page, longGap, layout);
  results.push(
    check(
      'set down at the long gap, the airplane sits on the edge and K would board it',
      onEdge.airplane?.isOnEdge === true && onEdge.interaction === 'board',
      JSON.stringify(onEdge.airplane),
    ),
  );
  await page.waitForTimeout(600);
  await shoot(page, '01-e-airplane-on-the-edge');
  await boardAndFly(page, CLIMB_TICKS);
  const inFlight = await readState(page);
  await shoot(page, '01-f-in-flight');
  await waitUntilOnOwnFeet(page);
  const landed = await readState(page);
  results.push(
    check(
      'the flight crosses: seated over the gap, then on its feet on the far side, short of the spear’s letter and out of the enemy’s sight',
      inFlight.action === 'seated' &&
        landed.level === layout.levelId &&
        landed.feet.y === 0 &&
        landed.feet.x > longGap.end &&
        landed.feet.x < layout.spearLetterAt.x &&
        landed.enemies[0].action === 'waiting',
      `landed at ${landed.feet.x.toFixed(2)}, far edge ${longGap.end}, letter at ${layout.spearLetterAt.x}, enemy ${landed.enemies[0].action}`,
    ),
  );
  await shoot(page, '01-g-landed');

  // The second letter: it teaches the spear and gives the sheet of paper, and says so.
  await walkRightTo(page, layout.spearLetterAt.x);
  await page.keyboard.press('KeyK');
  await waitUntil(page, () => window.__game.getLetters().some((letter) => letter.isBeingRead));
  const readingSecond = await readState(page);
  const second = readingSecond.letters.find((letter) => letter.isBeingRead);
  results.push(
    check(
      'K reads the second letter: it teaches the spear, says it gives a sheet of paper, and the paper is in the hand',
      second.teaches === 'spear' &&
        /sheet of paper/.test(second.text) &&
        readingSecond.slot === layout.ids.paper,
      `"${second.text}" teaches ${second.teaches}; slot ${readingSecond.slot}`,
    ),
  );
  await page.waitForTimeout(400);
  await shoot(page, '01-h-reading-the-spear-letter');
  await page.keyboard.press('KeyK');
  await waitUntil(page, () => window.__game.getLetters().length === 0);
  const beforeRolling = await readState(page);
  await page.waitForTimeout(300);
  await shoot(page, '01-i-paper-for-the-spear');
  await page.keyboard.press('KeyJ');
  await waitUntil(page, (id) => window.__game.getItemSlots()[0].itemDefId === id, layout.ids.spear);
  const rolled = await readState(page);
  results.push(
    check(
      'J rolls the paper into the spear without touching L: the spear is what the paper is for here',
      beforeRolling.itemUse === 'craft' &&
        beforeRolling.canMake === 'spear' &&
        rolled.slot === layout.ids.spear &&
        rolled.itemUse === 'thrust' &&
        rolled.enemies[0].action === 'waiting',
      `J would ${beforeRolling.itemUse} ${beforeRolling.canMake}; then ${rolled.itemUse}; enemy ${rolled.enemies[0].action}`,
    ),
  );

  // The enemy and the flag.
  const reach = await measureSpearReach(page);
  report.spearReach = reach;
  const wasTorn = await tearEnemy(page, reach);
  const afterThrust = await readState(page);
  results.push(
    check(
      'one thrust tears the enemy that comes for the stick man, and the stick man is not struck',
      wasTorn && afterThrust.action !== 'struck' && afterThrust.level === layout.levelId,
      `torn ${wasTorn}, stick man ${afterThrust.action}`,
    ),
  );
  await shoot(page, '01-j-enemy-torn');
  await page.keyboard.down('ArrowRight');
  await waitUntil(page, () => window.__game.getFlag().isReached, undefined, 40000);
  await page.keyboard.up('ArrowRight');
  const atFlag = await readState(page);
  results.push(
    check(
      'the flag is reached on the same level it started on, and it ends the game',
      atFlag.flag.isReached &&
        atFlag.flag.isFinalFlag &&
        atFlag.ending.isOver &&
        atFlag.level === layout.levelId &&
        atFlag.enemies.length === 0,
      `ending ${JSON.stringify(atFlag.ending)}, enemies left ${atFlag.enemies.length}`,
    ),
  );
  await waitUntil(page, () => window.__game.getEnding().isPlayAgainOffered);
  await page.waitForTimeout(2500);
  await shoot(page, '01-k-the-end');
  results.push(
    check(
      'nothing fell from the sky on the way: the stick man never lacked what a letter was for',
      atFlag.spareItems.length === 0,
    ),
  );

  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
  await game?.page.screenshot({ path: 'proof/01-failed.png' }).catch(() => undefined);
} finally {
  await game?.close();
}

report.results = results;
writeProof('01-plays-from-start-to-flag.json', report);
process.exit(summarize(results) ? 0 : 1);
