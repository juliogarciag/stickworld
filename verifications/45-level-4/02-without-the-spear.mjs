/* global window */
/**
 * Level 4 without the spear, with the keyboard: walking at the enemy gets the stick man struck
 * down and the level starts again; the one way past is to make the enemy swing at nothing and jump
 * over it while it lifts its club, which reaches the flag and ends the game with the enemy still
 * standing. And a death with the spear costs no chores: the level starts again with the spear in
 * hand and no letter to read.
 */
import { check, summarize, writeProof } from './lib.mjs';
import {
  describeFailure,
  holdUntil,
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

const PORT = 5946;
const results = [];
const report = {};
let game;
try {
  game = await openGame({ port: PORT, level: 4, results });
  const { page } = game;

  // Walking at it, past the letter, with nothing in hand.
  await page.keyboard.down('ArrowRight');
  await until(page, () => window.__game.getEnemies()[0].action === 'windingUp');
  // What the sim has on the frame the stick man is struck, read in that frame: a screenshot takes
  // long enough for the level to start again before a second look.
  const seenStruck = await until(page, () => {
    const api = window.__game;
    const stickMan = api.getStickMan();
    const isStruck = stickMan.action === 'struck';
    return isStruck ? { stickMan, flag: api.getFlag(), enemyPost: api.level.enemies[0].position.x } : false;
  });
  await page.keyboard.up('ArrowRight');
  const struck = await seenStruck.jsonValue();
  await shoot(page, '02-a-struck-down.png');
  results.push(
    check(
      'walking at the enemy without the spear, the stick man is struck down before its post',
      struck.stickMan.action === 'struck' &&
        struck.stickMan.feet.x < struck.enemyPost &&
        struck.flag.isReached === false,
      `struck at x = ${struck.stickMan.feet.x.toFixed(2)}, the post is at ${struck.enemyPost}`,
    ),
  );
  await until(page, () => window.__game.getStickMan().action === 'standing');
  const again = await readGame(page);
  results.push(
    check(
      'the level starts again: the stick man at the start, the letter there, the enemy at its post',
      again.level === 4 &&
        again.stickMan.feet.x === again.levelStart.x &&
        again.letter !== null &&
        again.enemies[0].position.x === again.enemyPost,
      `at x = ${again.stickMan.feet.x}`,
    ),
  );

  // The way past without the spear: make it swing at nothing, then run in and jump over it.
  await holdUntil(page, 'ArrowRight', () => window.__game.getEnemies()[0].action === 'windingUp');
  await holdUntil(page, 'ArrowLeft', () => window.__game.getEnemies()[0].action === 'recovering');
  // No screenshot here: taking one costs the time the stick man has to get back in.
  const startedBackAt = (await readGame(page)).tick;
  await page.keyboard.down('ArrowRight');
  // A jump taken with the enemy a step and a half of its own width away, judged by eye.
  await until(page, () => {
    const api = window.__game;
    const enemy = api.getEnemies()[0];
    return enemy.position.x - api.getStickMan().feet.x <= 1.5 * enemy.width;
  });
  const jumpedAfterTicks = (await readGame(page)).tick - startedBackAt;
  await page.keyboard.down('Space');
  await until(page, () => {
    const api = window.__game;
    return api.getStickMan().feet.x >= api.getEnemies()[0].position.x;
  });
  const over = await readGame(page);
  await shoot(page, '02-c-over-it-while-it-lifts-its-club.png');
  await until(page, () => window.__game.getStickMan().action !== 'jumping');
  await page.keyboard.up('Space');
  await until(page, () => window.__game.getFlag().isReached);
  await page.keyboard.up('ArrowRight');
  const pastIt = await readGame(page);
  results.push(
    check(
      'a jump over the enemy while it lifts its club clears it: the stick man is never struck',
      over.stickMan.action === 'jumping' && over.enemies[0].action === 'recovering',
      `jumped ${jumpedAfterTicks} ticks after starting back in; over it, the enemy was ${over.enemies[0].action}`,
    ),
  );
  results.push(
    check(
      'that way reaches the flag and ends the game with the enemy still standing',
      pastIt.flag.isReached === true &&
        pastIt.ending.isOver === true &&
        pastIt.enemies.length === 1 &&
        pastIt.enemies[0].torn === null,
      `ending ${JSON.stringify(pastIt.ending)}`,
    ),
  );
  await waitSimSeconds(page, 1);
  await shoot(page, '02-d-the-flag-without-the-spear.png');

  // A death with the spear: no chores on the retry.
  await page.evaluate(() => window.__game.loadLevel(4));
  await readLetterAhead(page);
  await press(page, 'k');
  await press(page, 'j');
  await holdUntil(page, 'ArrowRight', () => window.__game.getStickMan().action === 'struck');
  await until(page, () => window.__game.getStickMan().action !== 'struck');
  await waitSimSeconds(page, 0.5);
  const retry = await readGame(page);
  await shoot(page, '02-e-a-retry-starts-with-the-spear.png');
  results.push(
    check(
      'struck down with the spear, the stick man starts again with the spear in hand and no letter to read',
      retry.held === 'spear' &&
        retry.itemUse === 'thrust' &&
        retry.letter === null &&
        retry.stickMan.feet.x === retry.levelStart.x,
      `holding ${retry.held}; letter ${retry.letter === null ? 'gone' : 'there'}`,
    ),
  );
  const apartAtThrust = await walkAndThrustAtEnemy(page);
  await page.keyboard.up('ArrowRight');
  await walkToFlag(page);
  const finished = await readGame(page);
  results.push(
    check(
      'and the retry is walk, thrust, walk: the flag is reached',
      finished.flag.isReached === true && finished.ending.isOver === true,
      `J pressed with the two ${apartAtThrust.toFixed(2)} m apart`,
    ),
  );

  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
  Object.assign(report, { struck, again, jumpedAfterTicks, over, pastIt, retry, finished });
} catch (error) {
  results.push(
    check(
      `run completed (${error.message.split('\n')[0]})`,
      false,
      await describeFailure(error, '02-without', game),
    ),
  );
} finally {
  await game?.close();
}

report.results = results;
writeProof('02-without-the-spear.json', report);
process.exit(summarize(results) ? 0 : 1);
