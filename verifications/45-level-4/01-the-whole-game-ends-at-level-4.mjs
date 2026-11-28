/* global window */
/**
 * The whole game, played with the keyboard from level 1: a walk, a jump, a flight, and then level
 * 4 the intended way. Its letter is read, the paper is rolled into the spear (with the airplane
 * offered as the other thing to make, since the stick man kept that fold from level 3), the enemy
 * is torn with one thrust, the flag is reached and the game ends there, and not at level 3's flag.
 * Then Enter plays it again from level 1.
 */
import { check, summarize, writeProof } from './lib.mjs';
import {
  describeFailure,
  holdUntil,
  jump,
  openGame,
  press,
  readGame,
  readLetterAhead,
  shoot,
  until,
  waitSimSeconds,
  walkAndThrustAtEnemy,
  walkToFlag,
} from './play.mjs';

const PORT = 5945;
const results = [];
const report = {};
let game;
try {
  game = await openGame({ port: PORT, results });
  const { page } = game;

  // Level 1: a walk to the flag.
  await holdUntil(page, 'ArrowRight', () => window.__game.level.id === 2);
  // Level 2: a jump over the gap, taken a quarter of the gap before its edge.
  await page.keyboard.down('ArrowRight');
  await until(page, () => {
    const [first, second] = window.__game.level.floor;
    const gap = second.start.x - first.end.x;
    return window.__game.getStickMan().feet.x >= first.end.x - 0.25 * gap;
  });
  await jump(page);
  await until(page, () => window.__game.level.id === 3);
  await page.keyboard.up('ArrowRight');

  // Level 3: read the letter, fold the paper, carry the airplane to the edge, board and fly.
  await readLetterAhead(page);
  await press(page, 'k');
  await press(page, 'j');
  // Carried in the slot to a step and a bit before the edge, where setting it down leaves its nose
  // over the gap. How far that is belongs to level 3 and its own tickets; here it only has to work,
  // and the sim says whether it did: the airplane is ready to board.
  await holdUntil(
    page,
    'ArrowRight',
    () => window.__game.getStickMan().feet.x >= window.__game.level.floor[0].end.x - 1.25,
  );
  await press(page, 'j');
  let onLevel3;
  onLevel3 = await readGame(page);
  results.push(
    check(
      'level 3: the airplane sits on the edge and K would board it',
      onLevel3.airplane?.isOnEdge === true && onLevel3.interaction === 'board',
      `interaction ${onLevel3.interaction}`,
    ),
  );
  await page.keyboard.press('k');
  await until(page, () => window.__game.getStickMan().action === 'seated');
  const boardedAt = (await readGame(page)).tick;
  await page.keyboard.down('ArrowUp');
  await until(page, (tick) => window.__game.sim.tick >= tick, boardedAt + 28);
  await page.keyboard.up('ArrowUp');
  await until(page, () => window.__game.getStickMan().action === 'standing');
  const landed = await readGame(page);
  results.push(
    check(
      'level 3: the flight crossed the gap',
      landed.level === 3 && landed.stickMan.feet.x > landed.floor[1].start.x,
      `standing at x = ${landed.stickMan.feet.x.toFixed(2)}`,
    ),
  );
  const flagOf3 = landed.flag;
  results.push(
    check("level 3's flag no longer ends the game", flagOf3.isFinalFlag === false),
  );
  const towardsFlag = flagOf3.position.x > landed.stickMan.feet.x ? 'ArrowRight' : 'ArrowLeft';
  await page.keyboard.down(towardsFlag);
  await until(page, () => window.__game.getFlag().isReached);
  await page.keyboard.up(towardsFlag);
  const afterFlag3 = await readGame(page);
  results.push(
    check(
      "reaching level 3's flag does not end the game",
      afterFlag3.ending.isOver === false,
      JSON.stringify(afterFlag3.ending),
    ),
  );
  await until(page, () => window.__game.level.id === 4);
  await until(page, () => window.__game.getPageTurn() !== null);
  await shoot(page, '01-a-page-turns-to-level-4.png');
  await until(page, () => window.__game.getPageTurn() === null);

  // Level 4.
  await waitSimSeconds(page, 1.2);
  const arrived = await readGame(page);
  await shoot(page, '01-b-level-4-starts.png');
  results.push(
    check(
      'level 4 starts after level 3, with nothing in the slot and nothing for J to do',
      arrived.level === 4 && arrived.held === null && arrived.itemUse === null,
      `level ${arrived.level} "${arrived.levelName}", holding ${arrived.held}`,
    ),
  );
  results.push(
    check(
      'the enemy waits at its post, out of sight of the start and of the letter',
      arrived.enemies.length === 1 && arrived.enemies[0].action === 'waiting',
      `enemy ${arrived.enemies[0]?.action} at x = ${arrived.enemies[0]?.position.x}`,
    ),
  );
  results.push(
    check(
      'a note on the sheet says what the spear is good for, without naming a key',
      arrived.notes.length === 1 &&
        /spear/.test(arrived.notes[0].words) &&
        !/\b(key|press|arrow|space|enter|[b-z])\b/i.test(arrived.notes[0].words),
      arrived.notes.map((note) => note.words).join(' | '),
    ),
  );

  const reading = await readLetterAhead(page);
  await shoot(page, '01-c-the-letter-about-the-spear.png');
  results.push(
    check(
      'the letter about the spear is read, and the enemy has not seen the stick man',
      reading.letter?.isBeingRead === true &&
        /spear/.test(reading.letter.text) &&
        reading.enemies[0].action === 'waiting',
      reading.letter?.text,
    ),
  );
  await press(page, 'k');
  const withPaper = await readGame(page);
  await shoot(page, '01-d-paper-in-hand-two-things-to-make.png');
  results.push(
    check(
      'the letter gave a sheet of paper: J rolls a spear, and L would fold an airplane instead',
      withPaper.held === 'paper' &&
        withPaper.itemUse === 'craft' &&
        withPaper.wouldMake === 'spear' &&
        withPaper.canSwitchItemUse === true &&
        withPaper.couldMakeInstead === 'paper airplane',
      `holding ${withPaper.held}; J makes ${withPaper.wouldMake}; L ${withPaper.couldMakeInstead}`,
    ),
  );
  results.push(
    check(
      'nothing tells the stick man to take an airplane to an edge: the sheet has no gap',
      withPaper.flyingHint === null,
    ),
  );
  await press(page, 'j');
  const withSpear = await readGame(page);
  await shoot(page, '01-e-the-spear-in-hand.png');
  results.push(
    check(
      'J rolled the paper into the spear, and J is now a thrust',
      withSpear.held === 'spear' && withSpear.itemUse === 'thrust',
      `holding ${withSpear.held}; J would ${withSpear.itemUse}`,
    ),
  );

  const apartAtThrust = await walkAndThrustAtEnemy(page);
  await until(page, () => (window.__game.getEnemies()[0]?.torn ?? null) !== null);
  await page.keyboard.up('ArrowRight');
  await waitSimSeconds(page, 0.25);
  await shoot(page, '01-f-the-enemy-is-torn.png');
  const torn = await readGame(page);
  results.push(
    check(
      'one thrust from further than the club reaches tears the enemy, and the stick man is not struck',
      torn.enemies[0]?.torn !== null && torn.stickMan.action !== 'struck',
      `J pressed with the two ${apartAtThrust.toFixed(2)} m apart`,
    ),
  );
  await waitSimSeconds(page, 1.6);
  await shoot(page, '01-g-its-halves-fall-off-the-sheet.png');

  await walkToFlag(page);
  const atFlag = await readGame(page);
  results.push(
    check(
      "level 4's flag is reached, with the torn enemy off the sheet, and the game is over",
      atFlag.flag.isFinalFlag === true &&
        atFlag.ending.isOver === true &&
        atFlag.enemies.length === 0 &&
        atFlag.level === 4,
      `ending ${JSON.stringify(atFlag.ending)}, enemies ${atFlag.enemies.length}`,
    ),
  );
  await until(page, () => window.__game.getEnding().isPlayAgainOffered);
  await waitSimSeconds(page, 2.5);
  await shoot(page, '01-h-the-end-of-the-game.png');
  const offered = await readGame(page);
  results.push(
    check(
      'the end is written on level 4 and playing again is offered; no level followed',
      offered.level === 4 && offered.ending.isPlayAgainOffered === true,
    ),
  );
  await press(page, 'Enter');
  await until(page, () => window.__game.level.id === 1);
  const again = await readGame(page);
  results.push(
    check(
      'Enter plays the game again from level 1 with nothing kept',
      again.level === 1 && again.held === null && again.ending.isOver === false,
    ),
  );

  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
  Object.assign(report, { arrived, reading, withPaper, withSpear, apartAtThrust, torn, atFlag, offered });
} catch (error) {
  results.push(
    check(
      `run completed (${error.message.split('\n')[0]})`,
      false,
      await describeFailure(error, '01-the-whole', game),
    ),
  );
} finally {
  await game?.close();
}

report.results = results;
writeProof('01-the-whole-game-ends-at-level-4.json', report);
process.exit(summarize(results) ? 0 : 1);
