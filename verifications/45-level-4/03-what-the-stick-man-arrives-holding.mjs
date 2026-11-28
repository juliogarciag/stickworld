/* global window */
/**
 * Level 4 for the stick man that arrives from level 3 with something in its one slot: the paper,
 * or an airplane. (Arriving with nothing, the airplane it flew left on level 3's floor, is script
 * 01.) Each plays level 3 as far as it needs with the keyboard, then goes on as level 4 with what
 * carries across levels: its slot, what it knows, the letters it has read. In both the letter
 * gives a sheet for the spear, with the airplane as the other thing to make, and nothing says to
 * take an airplane to an edge on a sheet with no gap. The stick man with the paper also makes the
 * wrong thing on purpose, an airplane: a new sheet falls, and it is for the spear again.
 */
import { check, summarize, writeProof } from './lib.mjs';
import {
  describeFailure,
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

const PORT = 5947;
const results = [];
const report = {};
let game;
try {
  game = await openGame({ port: PORT, level: 3, results });
  const { page } = game;

  // ---- With the paper ----
  await readLetterAhead(page);
  await press(page, 'k');
  await goOnToLevel4(page);
  await waitSimSeconds(page, 0.5);
  const withPaper = await readGame(page);
  await shoot(page, '03-a-arrives-with-the-paper.png');
  results.push(
    check(
      'with the paper: level 4 starts with it in the slot, and J would fold the one thing it knows',
      withPaper.level === 4 &&
        withPaper.held === 'paper' &&
        withPaper.wouldMake === 'paper airplane' &&
        withPaper.canSwitchItemUse === false,
      `holding ${withPaper.held}; J makes ${withPaper.wouldMake}`,
    ),
  );
  await readLetterAhead(page);
  await press(page, 'k');
  const paperAfterLetter = await readGame(page);
  results.push(
    check(
      'with the paper: after the letter the same sheet is for the spear, the airplane one switch away',
      paperAfterLetter.held === 'paper' &&
        paperAfterLetter.wouldMake === 'spear' &&
        paperAfterLetter.couldMakeInstead === 'paper airplane' &&
        paperAfterLetter.fallenItem === null,
      `J makes ${paperAfterLetter.wouldMake}; L ${paperAfterLetter.couldMakeInstead}`,
    ),
  );
  // The wrong thing, on purpose: L, then J folds an airplane.
  await press(page, 'l');
  const switched = await readGame(page);
  await shoot(page, '03-b-switched-to-the-airplane.png');
  await press(page, 'j');
  const foldedHere = await readGame(page);
  results.push(
    check(
      'L switches what J makes, and J then folds an airplane; nothing says to take it to an edge',
      switched.wouldMake === 'paper airplane' &&
        switched.couldMakeInstead === 'spear' &&
        foldedHere.held === 'paper airplane' &&
        foldedHere.flyingHint === null,
      `after L, J makes ${switched.wouldMake}; then holding ${foldedHere.held}, hint ${foldedHere.flyingHint}`,
    ),
  );
  await until(page, () => window.__game.getInteraction() === 'pickUp');
  await shoot(page, '03-c-a-new-sheet-fell.png');
  await press(page, 'k');
  const pickedUp = await readGame(page);
  results.push(
    check(
      'a new sheet fell where the stick man stands; picked up, it takes the place of the airplane and is for the spear',
      pickedUp.held === 'paper' && pickedUp.wouldMake === 'spear' && pickedUp.airplane === null,
      `holding ${pickedUp.held}; J makes ${pickedUp.wouldMake}`,
    ),
  );
  await press(page, 'j');
  await walkAndThrustAtEnemy(page);
  await page.keyboard.up('ArrowRight');
  await walkToFlag(page);
  const paperFinished = await readGame(page);
  results.push(
    check(
      'with the paper: the spear gets the stick man to the flag and the game is over',
      paperFinished.flag.isReached === true && paperFinished.ending.isOver === true,
    ),
  );

  // ---- With an airplane in the slot ----
  await page.evaluate(() => window.__game.loadLevel(3));
  await readLetterAhead(page);
  await press(page, 'k');
  await press(page, 'j');
  await goOnToLevel4(page);
  await waitSimSeconds(page, 0.5);
  const withAirplane = await readGame(page);
  await shoot(page, '03-d-arrives-with-an-airplane.png');
  results.push(
    check(
      'with an airplane: level 4 starts with it in the slot, and nothing says to take it to an edge',
      withAirplane.level === 4 &&
        withAirplane.held === 'paper airplane' &&
        withAirplane.flyingHint === null,
      `holding ${withAirplane.held}; J would ${withAirplane.itemUse}; hint ${withAirplane.flyingHint}`,
    ),
  );
  await readLetterAhead(page);
  await shoot(page, '03-e-reads-the-letter-holding-an-airplane.png');
  await press(page, 'k');
  const airplaneAfterLetter = await readGame(page);
  await shoot(page, '03-f-the-sheet-took-the-place-of-the-airplane.png');
  results.push(
    check(
      'with an airplane: the sheet the letter gives takes its place in the one slot, and is for the spear',
      airplaneAfterLetter.held === 'paper' &&
        airplaneAfterLetter.wouldMake === 'spear' &&
        airplaneAfterLetter.couldMakeInstead === 'paper airplane' &&
        airplaneAfterLetter.airplane === null,
      `holding ${airplaneAfterLetter.held}; J makes ${airplaneAfterLetter.wouldMake}`,
    ),
  );
  await press(page, 'j');
  await walkAndThrustAtEnemy(page);
  await page.keyboard.up('ArrowRight');
  await walkToFlag(page);
  const airplaneFinished = await readGame(page);
  results.push(
    check(
      'with an airplane: the spear gets the stick man to the flag and the game is over',
      airplaneFinished.flag.isReached === true && airplaneFinished.ending.isOver === true,
    ),
  );

  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
  Object.assign(report, {
    withPaper,
    paperAfterLetter,
    switched,
    foldedHere,
    pickedUp,
    withAirplane,
    airplaneAfterLetter,
  });
} catch (error) {
  results.push(
    check(
      `run completed (${error.message.split('\n')[0]})`,
      false,
      await describeFailure(error, '03-what', game),
    ),
  );
} finally {
  await game?.close();
}

report.results = results;
writeProof('03-what-the-stick-man-arrives-holding.json', report);
process.exit(summarize(results) ? 0 : 1);

// ---- Helpers ----

/**
 * Plays on as level 4 with what the stick man has on level 3 right now: a fresh level 4 with the
 * slices that carry across levels taken from the level being played, which is what the sim does
 * when a level follows another (`startLevel`; `level4.test.ts` holds the same arrivals headless).
 * Flying level 3 for real would leave the airplane on its floor, which is script 01.
 */
function goOnToLevel4(page) {
  return page.evaluate(() => {
    const api = window.__game;
    const before = api.takeSnapshot();
    api.loadLevel(4);
    const fresh = api.takeSnapshot();
    const carried = ['inventory', 'knownRecipes', 'chosenRecipe', 'lettersRead', 'movementTuning'];
    const slices = { ...fresh.slices };
    for (const key of carried) {
      slices[key] = before.slices[key];
    }
    api.loadSnapshot({ ...fresh, slices });
  });
}
