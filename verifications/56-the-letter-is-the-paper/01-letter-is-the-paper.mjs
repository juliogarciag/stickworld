/* global window */
/**
 * The ticket from the player's side, in the real app, with the keys: a letter held up gives
 * nothing, says its few lines, loops its drawing and holds the stick man where it stands; put
 * away, which only the key does, it is the paper in the slot at once, the key that uses it answers during the half second the sheet
 * takes to fold and fly there, and the slot knows when the paper arrived. A letter that gives
 * nothing is folded and gone with no flight. How all of it looks is `02-stills-and-recording.mjs`.
 */
import path from 'node:path';
import {
  AIRPLANE_YARD,
  CLUB_YARD,
  getDefId,
  holdClock,
  loadLevel,
  openGame,
  pressInteract,
  pressUseItem,
  readGame,
  walkToLetter,
} from './game.mjs';
import { PROOF, check, summarize, writeProof } from './lib.mjs';

const PORT = 5957;
const results = [];
const report = {};
let game;
try {
  game = await openGame(PORT, results);
  const { page } = game;

  for (const [name, level, made] of [
    ['airplane', AIRPLANE_YARD, 'paper airplane'],
    ['spear', CLUB_YARD, 'spear'],
  ]) {
    // ---- Held up: nothing is given, the words are the def's, the drawing loops.
    await loadLevel(page, level);
    const placed = await walkToLetter(page);
    const before = await readGame(page);
    const paper = getDefId(before, 'paper');
    const letterDef = before.defs.find((def) => def.id === placed.defId);
    await pressInteract(page);
    await page.waitForFunction(() => window.__game.getLetters()[0]?.isBeingRead === true);
    const justRead = await readGame(page);
    await page.waitForTimeout(1500);
    const reading = await readGame(page);
    const held = reading.letters[0];
    results.push(
      check(
        `${name}: while the letter is held up the slot is as it was and nothing is learned`,
        JSON.stringify(reading.slots.map(getHeld)) === JSON.stringify(before.slots.map(getHeld)) &&
          reading.slots[0].itemDefId === null &&
          reading.crafting.knownRecipes.length === 0 &&
          reading.itemUse === null &&
          reading.letterPutAway === undefined,
        `slot holds ${reading.slots[0].itemDefId}, knows ${reading.crafting.knownRecipes.length} recipes, J: ${reading.itemUse}`,
      ),
    );
    results.push(
      check(
        `${name}: the letter says its two lines between the greeting and the sign-off every letter has`,
        held.words.fact === letterDef.fact &&
          held.words.request === letterDef.request &&
          /\bme\b/.test(held.words.request) &&
          held.words.greeting === 'Dear stick man,' &&
          held.words.signOff === '— your letter',
        Object.values(held.words).join(' / '),
      ),
    );
    results.push(
      check(
        `${name}: the sim counts how long the letter has been read, which the drawing loops by`,
        held.readFor - justRead.letters[0].readFor > 1.2,
        `${justRead.letters[0].readFor.toFixed(2)} s, then ${held.readFor.toFixed(2)} s`,
      ),
    );
    // ---- Put away with the key: the paper is in the slot on that tick, the sheet takes its time.
    await pressInteract(page);
    await page.waitForFunction(() => window.__game.getLetterPutAway() !== undefined, null, {
      polling: 'raf',
    });
    const putAway = await readGame(page);
    results.push(
      check(
        `${name}: put away with the key, the letter is the paper in the selected slot at once`,
        putAway.slots[0].itemDefId === paper &&
          putAway.slots[0].isSelected &&
          putAway.letters.length === 0 &&
          putAway.letterPutAway.gave?.slot === 1 &&
          putAway.letterPutAway.gave?.itemDefId === paper,
        `slot holds ${putAway.slots[0].itemDefId} ${putAway.letterPutAway.putAwayFor.toFixed(3)} s after`,
      ),
    );
    results.push(
      check(
        `${name}: it has taught its recipe, and the key that uses the paper answers before the sheet has landed`,
        putAway.crafting.canMake?.name === made && putAway.itemUse === 'craft',
        `would make: ${putAway.crafting.canMake?.name}, J: ${putAway.itemUse}`,
      ),
    );
    results.push(
      check(
        `${name}: the slot knows the paper has just arrived, on the tick the letter was put away`,
        Math.abs(putAway.slots[0].arrivedFor - putAway.letterPutAway.putAwayFor) < putAway.dt,
        `arrived ${putAway.slots[0].arrivedFor.toFixed(3)} s ago`,
      ),
    );
    // Long after the sheet has landed and the ticks around the slot are rubbed out.
    await page.waitForTimeout(1700);
    const after = await readGame(page);
    results.push(
      check(
        `${name}: afterwards the paper is still in the slot, and the key folds or rolls it`,
        after.slots[0].itemDefId === paper && after.itemUse === 'craft',
        `slot holds ${after.slots[0].itemDefId}, J: ${after.itemUse}`,
      ),
    );
    await pressUseItem(page);
    await page.waitForFunction(
      (id) => window.__game.getItemSlots()[0].itemDefId !== id,
      paper,
    );
    const crafted = await readGame(page);
    results.push(
      check(
        `${name}: one press makes the ${made} of it`,
        crafted.slots[0].itemDefId === getDefId(crafted, made),
        `slot holds ${crafted.slots[0].itemDefId}`,
      ),
    );
    report[name] = { reading, putAway, after, crafted };
  }

  // ---- A press of the use key during the flight works at once.
  await loadLevel(page, AIRPLANE_YARD);
  await walkToLetter(page);
  await pressInteract(page);
  await page.waitForFunction(() => window.__game.getLetters()[0]?.isBeingRead === true);
  // The page's clock is held, so the two presses are a few frames apart whatever the machine.
  const clock = await holdClock(page);
  await pressInteract(page);
  await clock.step(3);
  await pressUseItem(page);
  await clock.step(3);
  const early = await readGame(page);
  results.push(
    check(
      'a press of the use key a few frames after the letter is put away, while the sheet is still folding, makes the airplane then and there',
      early.slots[0].itemDefId === getDefId(early, 'paper airplane') &&
        early.letterPutAway.putAwayFor < 0.2,
      `airplane in the slot ${early.letterPutAway.putAwayFor.toFixed(3)} s after the letter was put away`,
    ),
  );
  await page.screenshot({ path: path.join(PROOF, 'use-during-put-away.png') });
  await clock.resume();

  // ---- Any arrival is the slot's to mark, not only a letter's: the airplane, put down and left
  // behind, is given back when the level starts again after a death.
  await pressUseItem(page);
  await page.waitForFunction(() => window.__game.getAirplane() !== undefined);
  const gap = await page.evaluate(() => window.__game.level.floor[0].end.x);
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction((edge) => window.__game.getStickMan().feet.x > edge, gap, {
    timeout: 20000,
    polling: 'raf',
  });
  await page.keyboard.up('ArrowRight');
  await page.waitForFunction(
    (edge) =>
      window.__game.getStickMan().feet.x < edge &&
      window.__game.getItemSlots()[0].itemDefId !== null,
    gap,
    { timeout: 20000, polling: 'raf' },
  );
  const givenBack = await readGame(page);
  results.push(
    check(
      'what a level gives back when it starts again arrives in the slot then, with no letter put away',
      givenBack.slots[0].itemDefId === getDefId(givenBack, 'paper airplane') &&
        givenBack.slots[0].arrivedFor !== null &&
        givenBack.slots[0].arrivedFor < 0.5 &&
        givenBack.letterPutAway === undefined,
      `the airplane arrived ${givenBack.slots[0].arrivedFor?.toFixed(3)} s ago`,
    ),
  );

  // ---- Reading holds the stick man where it stands: the keys that walk and jump it do nothing,
  // and only the key that interacts puts the letter away. A walk key still held then walks it on.
  await loadLevel(page, AIRPLANE_YARD);
  await walkToLetter(page);
  await pressInteract(page);
  await page.waitForFunction(() => window.__game.getLetters()[0]?.isBeingRead === true);
  const readAt = await readGame(page);
  await page.keyboard.down('ArrowRight');
  await page.keyboard.press('Space');
  await pressUseItem(page);
  await page.waitForTimeout(1200);
  const held = await readGame(page);
  results.push(
    check(
      'while the letter is held up the stick man stands where it is: walking, jumping and the use key do nothing',
      held.letters[0]?.isBeingRead === true &&
        held.stickMan.feet.x === readAt.stickMan.feet.x &&
        held.stickMan.feet.y === readAt.stickMan.feet.y &&
        held.slots[0].itemDefId === null &&
        held.interaction === 'putLetterAway',
      `at ${held.stickMan.feet.x.toFixed(2)} m after ${(held.letters[0].readFor - readAt.letters[0].readFor).toFixed(1)} s of holding the right arrow`,
    ),
  );
  await pressInteract(page);
  await page.waitForFunction((x) => window.__game.getStickMan().feet.x > x + 0.5, readAt.stickMan.feet.x, {
    timeout: 5000,
    polling: 'raf',
  });
  await page.keyboard.up('ArrowRight');
  const walkedOn = await readGame(page);
  results.push(
    check(
      'put away, the letter is the paper and the walk key that was still held walks the stick man on',
      walkedOn.letters.length === 0 &&
        walkedOn.slots[0].itemDefId === getDefId(walkedOn, 'paper') &&
        walkedOn.stickMan.feet.x > readAt.stickMan.feet.x,
      `at ${walkedOn.stickMan.feet.x.toFixed(2)} m, slot holds ${walkedOn.slots[0].itemDefId}`,
    ),
  );

  // ---- A letter that gives nothing: the stick man that holds the paper already.
  await loadLevel(page, CLUB_YARD);
  await page.evaluate(() => {
    const api = window.__game;
    const snapshot = api.takeSnapshot();
    const paperId = api.defs.find((def) => def.name === 'paper').id;
    snapshot.slices.inventory.slots = [paperId];
    api.loadSnapshot(snapshot);
  });
  await walkToLetter(page);
  await pressInteract(page);
  await page.waitForFunction(() => window.__game.getLetters()[0]?.isBeingRead === true);
  const holding = await readGame(page);
  await pressInteract(page);
  await page.waitForFunction(() => window.__game.getLetterPutAway() !== undefined, null, {
    polling: 'raf',
  });
  const nothing = await readGame(page);
  results.push(
    check(
      'the letter gives nothing to the stick man that holds the paper already: no arrival in the slot, and the paper is for the spear',
      holding.slots[0].itemDefId === getDefId(holding, 'paper') &&
        nothing.letterPutAway.gave === null &&
        nothing.slots[0].itemDefId === getDefId(nothing, 'paper') &&
        nothing.slots[0].arrivedFor === null &&
        nothing.crafting.canMake?.name === 'spear',
      `gave: ${JSON.stringify(nothing.letterPutAway.gave)}, arrived: ${nothing.slots[0].arrivedFor}`,
    ),
  );

  results.push(check('no page errors', game.pageErrors.length === 0, game.pageErrors.join(' | ')));
} catch (error) {
  results.push(check(`run completed (${error.message})`, false));
} finally {
  await game?.close();
}
report.results = results;
writeProof('01-letter-is-the-paper.json', report);
process.exit(summarize(results) ? 0 : 1);

// ---- Helpers ----

/** What a slot holds and whether it is selected, without where it is drawn or when it arrived. */
function getHeld(slot) {
  return { itemDefId: slot.itemDefId, isSelected: slot.isSelected };
}
