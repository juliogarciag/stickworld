/* global window */
/**
 * What the owner did on this branch, in the real app: with the walk speed turned up in the
 * movement panel's terms, the long gap is jumped and the paper of the airplane's letter is never
 * folded. Putting the spear's letter away then has to leave two sheets of paper, one in each slot:
 * each letter is a sheet of its own.
 */
import { check, summarize, writeProof } from './lib.mjs';
import {
  jumpOver,
  openGame,
  pressKey,
  readGame,
  readLevel,
  takeScreenshot,
  waitTicks,
  walkTo,
} from './play.mjs';

const PORT = 5365;
/** Metres before an edge at which a jump takes off: a player's choice, as in script 01. */
const TAKE_OFF_BEFORE_EDGE = 0.2;
/** Where the movement panel keeps its choice in the browser (`client/src/movementPanel.ts`). */
const PANEL_STORAGE_KEY = 'stickworld.movementPanel.2';
const results = [];
const report = {};
let game;

try {
  game = await openGame({ port: PORT, results });
  const { page } = game;
  const level = await readLevel(page);
  const [smallGap, , longGap] = level.gaps;
  const [airplaneLetter, spearLetter] = level.placements.filter((placement) =>
    placement.name?.includes('letter'),
  );
  const idOf = (name) =>
    Number(Object.entries(level.itemNames).find(([, itemName]) => itemName === name)[0]);
  const paperId = idOf('paper');
  const spearId = idOf('spear');

  // The walk speed is turned up the way the owner did it: in the movement panel, which keeps its
  // choice in the browser and sends it to the sim. A jump takes the walk speed with it, and this
  // one crosses the long gap and a third more in the time a jump lasts, inside what the panel
  // allows. (A command sent past the panel would be undone by it.)
  const fastest = await page.evaluate(
    (input) => {
      const tuning = window.__game.getMovementTuning();
      const airSeconds = 2 * Math.sqrt((2 * tuning.jumpHeight) / tuning.riseGravity);
      const walkSpeed = (1.3 * (input.gap.end - input.gap.start)) / airSeconds;
      window.localStorage.setItem(
        input.storageKey,
        JSON.stringify({ preset: 'current', tuning: { ...tuning, walkSpeed }, isOpen: false }),
      );
      return walkSpeed;
    },
    { gap: longGap, storageKey: PANEL_STORAGE_KEY },
  );
  await page.reload();
  await page.waitForFunction(
    (walkSpeed) => window.__game && window.__game.getMovementTuning().walkSpeed === walkSpeed,
    fastest,
    { timeout: 15000 },
  );

  // At this speed one jump clears both of the gaps to jump.
  await jumpOver(page, smallGap, TAKE_OFF_BEFORE_EDGE);
  await walkTo(page, airplaneLetter.x);
  await pressKey(page, 'k');
  await pressKey(page, 'k');
  const oneSheet = await readGame(page);
  results.push(
    check(
      'the airplane’s letter put away is one sheet of paper, in its hand',
      oneSheet.slots[0].itemDefId === paperId && oneSheet.slots[1].itemDefId === null,
      JSON.stringify(oneSheet.slots),
    ),
  );
  await jumpOver(page, longGap, 2 * TAKE_OFF_BEFORE_EDGE);
  const across = await readGame(page);
  results.push(
    check(
      'with the walk speed turned up in the movement panel the long gap is jumped, the paper still unfolded and no airplane made',
      across.stickMan.feet.x > longGap.end &&
        across.airplane === null &&
        across.slots[0].itemDefId === paperId,
      `walk speed ${fastest.toFixed(1)} m/s, stands at ${across.stickMan.feet.x.toFixed(2)}`,
    ),
  );
  await walkTo(page, spearLetter.x);
  await pressKey(page, 'k');
  await pressKey(page, 'k');
  // The letter folds itself away and flies to its slot: let the view finish before the picture.
  await waitTicks(page, 90);
  const twoSheets = await readGame(page);
  results.push(
    check(
      'the spear’s letter put away is a second sheet, in the other slot and in its hand: two letters, two sheets',
      twoSheets.slots.every((slot) => slot.itemDefId === paperId) &&
        twoSheets.slots[1].isSelected === true &&
        twoSheets.slots[0].isKeyShown === true,
      JSON.stringify(twoSheets.slots),
    ),
  );
  results.push(
    check(
      'J would roll the spear and L would fold the airplane instead',
      twoSheets.itemUse === 'craft' &&
        twoSheets.crafting.canMake?.name === 'spear' &&
        twoSheets.crafting.couldMakeInstead?.name === 'paper airplane',
      JSON.stringify(twoSheets.crafting),
    ),
  );
  await takeScreenshot(page, '12-two-letters-two-sheets');

  await pressKey(page, 'j');
  const spearAndSheet = await readGame(page);
  results.push(
    check(
      'one sheet is rolled into the spear, and the other is still there, in its slot',
      spearAndSheet.slots[0].itemDefId === paperId &&
        spearAndSheet.slots[1].itemDefId === spearId &&
        spearAndSheet.itemUse === 'thrust',
      JSON.stringify(spearAndSheet.slots),
    ),
  );
  await pressKey(page, '1');
  const otherSheet = await readGame(page);
  await pressKey(page, 'j');
  const folded = await readGame(page);
  results.push(
    check(
      'the other sheet is for the airplane, with nothing to switch, and folds over the stick man’s head with the spear kept',
      otherSheet.crafting.canMake?.name === 'paper airplane' &&
        otherSheet.canSwitchItemUse === false &&
        folded.airplane?.state === 'carried' &&
        folded.slots[0].itemDefId === null &&
        folded.slots[1].itemDefId === spearId,
      JSON.stringify({ slots: folded.slots, airplane: folded.airplane?.state }),
    ),
  );
  await takeScreenshot(page, '13-one-rolled-the-other-folded');
  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game?.close();
}

report.results = results;
writeProof('03-two-letters-two-sheets.json', report);
process.exit(summarize(results) ? 0 : 1);
