import { describe, expect, it } from 'vitest';
import { levels, practiceLevels } from '../../content/levels';
import { clubYard } from '../../content/levels/clubYard';
import { airplaneYard } from '../../content/levels/airplaneYard';
import { STICK_MAN_HEIGHT, TICK_RATE } from '../../content/tuning';
import type { Command } from '../../core/commands';
import { Sim } from '../../core/sim';
import { features } from '..';
import { hasAirplane, putNewAirplaneOverHead } from '../airplane';
import { AIRPLANE } from '../airplane/defs';
import { getAirplane, getFlyingHint } from '../airplane/view';
import { teachRecipe } from '../crafting';
import { getRecipeDef, PAPER_AIRPLANE_RECIPE_ID, SPEAR_RECIPE_ID } from '../crafting/defs';
import { getCrafting } from '../crafting/view';
import { findFlagPlacedIn } from '../flag';
import { isItemDefId, PAPER_ITEM_ID, SPEAR_ITEM_ID } from '../inventory/defs';
import { giveItem } from '../inventory/give';
import { replaceSelectedItem } from '../inventory/held';
import { getHeldItem, getItemArrivals, getItemSlots } from '../inventory/view';
import { getItemUse } from '../item/view';
import { strikePlayerWith } from '../player/body';
import { getStickMan } from '../player/view';
import { getInteraction } from '../world/view';
import { AIRPLANE_LETTER_ID, LETTER, LETTER_WORDS, letterDefs, SPEAR_LETTER_ID } from './defs';
import { findLettersPlacedIn } from './index';
import { getLetterPutAway, getLetters, getSpareItems } from './view';

describe('reading the letter', () => {
  it('lies on the floor where the level places it, and is read only from within reach', () => {
    const sim = createSimInAirplaneYardWithPaper();
    expect(getLetters(sim)[0]).toEqual({
      defId: AIRPLANE_LETTER_ID,
      position: LETTER_AT,
      isBeingRead: false,
      readFor: null,
      words: {
        greeting: LETTER_WORDS.greeting,
        fact: letterDefs[0]!.fact,
        request: letterDefs[0]!.request,
        signOff: LETTER_WORDS.signOff,
      },
      recipeDefId: PAPER_AIRPLANE_RECIPE_ID,
    });
    walkTo(sim, LETTER_AT.x + LETTER.reach + 0.3);
    expect(getInteraction(sim)).toBeNull();
    sim.step([INTERACT]);
    expect(getLetters(sim)[0]!.isBeingRead).toBe(false);
    walkTo(sim, LETTER_AT.x + LETTER.reach - 0.2);
    sim.step([INTERACT]);
    expect(getLetters(sim)[0]!.isBeingRead).toBe(true);
  });

  it('gives and teaches nothing while the stick man reads: its slot is as it was, and it counts how long it has read', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    const slotsBefore = getItemSlots(sim);
    readLetter(sim);
    expect(getLetters(sim)[0]!.readFor).toBe(sim.dt);
    for (let tick = 0; tick < 3 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getItemSlots(sim)).toEqual(slotsBefore);
      expect(getItemArrivals(sim)).toEqual([]);
      expect(getCrafting(sim)).toMatchObject({ knownRecipes: [], canMake: null });
      expect(getLetterPutAway(sim)).toBeUndefined();
    }
    expect(getLetters(sim)[0]!.readFor).toBeCloseTo(3 + sim.dt);
  });

  it.each(getWaysToPutAway())(
    'is the paper once it is put away by %s: it teaches its recipe and is in the hand of the stick man who had none',
    (_, putAway) => {
      const sim = new Sim({ features, start: { seed: 1, level: 3 } });
      readLetter(sim);
      putAway(sim);
      const taught = { defId: letterDefs[0]!.teachesRecipe, name: 'paper airplane' };
      expect(getLetters(sim)[0]).toBeUndefined();
      expect(getCrafting(sim).knownRecipes).toEqual([taught]);
      expect(getItemSlots(sim)).toEqual([
        { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
        { slot: 2, itemDefId: null, isSelected: false },
      ]);
      expect(getItemArrivals(sim)).toEqual([
        { slot: 1, itemDefId: PAPER_ITEM_ID, arrivedFor: sim.dt },
      ]);
      expect(getLetterPutAway(sim)).toMatchObject({
        defId: AIRPLANE_LETTER_ID,
        recipeDefId: PAPER_AIRPLANE_RECIPE_ID,
        putAwayFor: sim.dt,
        gave: { itemDefId: PAPER_ITEM_ID, slot: 1 },
      });
      // It says how long it had been read, for the drawing on it to leave as it was.
      expect(getLetterPutAway(sim)!.readFor).toBeGreaterThan(0);
    },
  );

  it('has a use for the paper on the very next press: putting it away takes no time in the sim', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(sim);
    sim.step([INTERACT]);
    expect(getItemUse(sim)).toBe('craft');
    sim.step([USE_ITEM]);
    // Folded, the paper has left its slot for the airplane over the stick man's head, and an empty
    // slot has no arrival to mark.
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    expect(getItemArrivals(sim)).toEqual([]);
  });

  it('does not count what is made of the paper in its slot as an arrival: the slot counts on from when the paper did', () => {
    const sim = new Sim({ features, start: { seed: 1, level: clubYard.id } });
    readSpearLetter(sim);
    expect(getItemUse(sim)).toBe('craft');
    sim.step([USE_ITEM]);
    expect(getItemArrivals(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, arrivedFor: 2 * sim.dt },
    ]);
  });

  it('teaches its recipe and, to the stick man with no slot empty, a sheet in one and a spear in the other, gives nothing: the sheet it holds comes to its hand', () => {
    const sim = createSimInAirplaneYardWithPaper();
    // A spear in its other slot, and in its hand, which no stick man that has not read a letter
    // can hold: put there by hand so that the paper is not in its hand before it reads.
    giveItem(sim, SPEAR_ITEM_ID);
    expect(getCrafting(sim)).toMatchObject({ knownRecipes: [], canMake: null });
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.isSelected)).toEqual([false, true]);
    readLetter(sim);
    sim.step([INTERACT]);
    const taught = { defId: letterDefs[0]!.teachesRecipe, name: 'paper airplane' };
    expect(getCrafting(sim)).toMatchObject({ knownRecipes: [taught], canMake: taught });
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: false },
    ]);
    expect(getLetterPutAway(sim)).toMatchObject({ putAwayFor: sim.dt, gave: null });
    // The paper it held did not arrive again: its slot counts on from the first tick.
    expect(getItemArrivals(sim)[0]!.arrivedFor).toBeCloseTo(sim.tick * sim.dt);
    expect(sim.tick).toBeGreaterThan(10);
  });

  it('says how long ago it was put away, and no longer once the level starts again', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(sim);
    sim.step([INTERACT]);
    for (let tick = 0; tick < TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getLetterPutAway(sim)!.putAwayFor).toBeCloseTo(1 + sim.dt);
    expect(getItemArrivals(sim)[0]!.arrivedFor).toBeCloseTo(1 + sim.dt);
    sim.startLevel(sim.level);
    expect(getLetterPutAway(sim)).toBeUndefined();
  });

  it('is put away by interacting again, and then it is gone: what it taught the stick man knows for good', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(sim);
    sim.step([INTERACT]);
    expect(getLetters(sim)[0]).toBeUndefined();
    expect(getInteraction(sim)).toBeNull();
    expect(getCrafting(sim).knownRecipes).toHaveLength(1);
  });

  it('holds the stick man where it stands: only interacting again puts it away, not walking, jumping or using an item', () => {
    const sim = createSimInAirplaneYardWithPaper();
    readLetter(sim);
    const readAt = getStickMan(sim).feet;
    sim.step([{ type: 'player/walk', direction: 1 }]);
    sim.step([{ type: 'player/jump' }]);
    sim.step([{ type: 'item/use' }]);
    for (let tick = 0; tick < 2 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getStickMan(sim).feet).toEqual(readAt);
      expect(getStickMan(sim).action).toBe('standing');
      expect(getLetters(sim)[0]!.isBeingRead).toBe(true);
    }
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(PAPER_ITEM_ID);
    expect(getInteraction(sim)).toBe('putLetterAway');
  });

  it('lets the stick man go once it is put away: a walk key still held walks it on, and a jump asked for while it read is forgotten', () => {
    const sim = createSimInAirplaneYardWithPaper();
    readLetter(sim);
    const readAt = getStickMan(sim).feet;
    sim.step([{ type: 'player/walk', direction: 1 }, { type: 'player/jump' }]);
    sim.step([INTERACT]);
    sim.step();
    expect(getStickMan(sim).action).toBe('walking');
    expect(getStickMan(sim).feet.x).toBeGreaterThan(readAt.x);
    expect(getStickMan(sim).feet.y).toBe(readAt.y);
  });

  it('stops the stick man that was walking when it took the letter up', () => {
    const sim = createSimInAirplaneYardWithPaper();
    sim.step([{ type: 'player/walk', direction: 1 }]);
    for (let tick = 0; tick < 10 * TICK_RATE && getInteraction(sim) !== 'read'; tick += 1) {
      sim.step();
    }
    sim.step([INTERACT]);
    const readAt = getStickMan(sim).feet;
    for (let tick = 0; tick < TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getStickMan(sim).feet).toEqual(readAt);
    expect(getLetters(sim)[0]!.isBeingRead).toBe(true);
  });

  it('lets the stick man walk and jump again when the level starts again while it reads', () => {
    const sim = createSimInAirplaneYardWithPaper();
    readLetter(sim);
    sim.startLevel(sim.level);
    const startedAt = getStickMan(sim).feet;
    sim.step([{ type: 'player/walk', direction: 1 }]);
    sim.step();
    expect(getStickMan(sim).feet.x).toBeGreaterThan(startedAt.x);
  });

  it('gives no paper to the stick man that has an airplane already, on the floor next to it: it teaches its recipe, and no sheet falls while the airplane is there', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    // An airplane no stick man that has not read the letter can have: put over its head by hand.
    putNewAirplaneOverHead(sim);
    walkTo(sim, LETTER_AT.x);
    // What is in its hands comes first: the press puts the airplane down, and reads nothing.
    expect(getInteraction(sim)).toBe('putDown');
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getLetters(sim)[0]!.isBeingRead).toBe(false);
    // The next press reads the letter where the stick man stands, though the airplane is within
    // reach: a letter comes before the airplane on the floor.
    expect(getInteraction(sim)).toBe('read');
    sim.step([INTERACT]);
    expect(getLetters(sim)[0]!.isBeingRead).toBe(true);
    sim.step([INTERACT]);
    // Put away, it has taught its recipe and given nothing.
    expect(getCrafting(sim).knownRecipes.map((recipe) => recipe.name)).toEqual(['paper airplane']);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([null, null]);
    expect(getLetterPutAway(sim)).toMatchObject({ gave: null });
    // And the airplane is lifted with the press after the letter is put away.
    expect(getInteraction(sim)).toBe('lift');
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getSpareItems(sim)[0]).toBeUndefined();
    }
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
  });

  it('does not lie there again when the level starts again, and no new one comes as long as the stick man has what it was for', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(sim);
    sim.step([INTERACT]);
    sim.startLevel(sim.level);
    for (let tick = 0; tick < 10 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getLetters(sim)[0]).toBeUndefined();
    }
    expect(getCrafting(sim).knownRecipes).toHaveLength(1);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(PAPER_ITEM_ID);
  });
});

describe('a level that starts again', () => {
  it('gives the stick man a new airplane at once, lying where its letter was, its hands free, however the stick man died without it, and no sheet falls', () => {
    for (const [way, die] of WAYS_TO_DIE_WITHOUT_AIRPLANE) {
      const sim = createSimCarryingAirplane();
      const madeAtTickBefore = getAirplane(sim)!.madeAtTick;
      die(sim);
      stepUntilNewAirplane(sim, madeAtTickBefore);
      expect(getStickMan(sim).feet, way).toEqual(airplaneYard.start);
      expect(getAirplane(sim), way).toMatchObject({
        state: 'resting',
        position: LETTER_AT,
        facing: 1,
        isOnEdge: false,
      });
      expect(getAirplane(sim)!.madeAtTick, way).toBeGreaterThan(madeAtTickBefore);
      expect(getStickMan(sim).isCarrying, way).toBe(false);
      expect(getHeldItem(sim).isPutAway, way).toBe(false);
      expect(getFlyingHint(sim), way).toBe('takeToEdge');
      expect(getItemSlots(sim), way).toEqual([
        { slot: 1, itemDefId: null, isSelected: false },
        { slot: 2, itemDefId: null, isSelected: false },
      ]);
      // Out of reach where the level starts, and lifted where the letter was.
      expect(getInteraction(sim), way).toBeNull();
      for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
        sim.step();
        expect(getLetters(sim)[0], way).toBeUndefined();
        expect(getSpareItems(sim)[0], way).toBeUndefined();
      }
      expect(getAirplane(sim), way).toMatchObject({ state: 'resting', position: LETTER_AT });
      walkTo(sim, LETTER_AT.x);
      expect(getInteraction(sim), way).toBe('lift');
      sim.step([INTERACT]);
      expect(getAirplane(sim), way).toMatchObject({ state: 'carried' });
    }
  });

  it('leaves the letter where it lay for the stick man that had not put it away, with nothing taught, and gives the stick man the airplane when the stick man dies while a new sheet of paper is on its way down', () => {
    const reading = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(reading);
    reading.startLevel(reading.level);
    expect(getLetters(reading)[0]).toMatchObject({ isBeingRead: false, readFor: null });
    expect(getCrafting(reading).knownRecipes).toEqual([]);
    expect(getItemSlots(reading)[0]?.itemDefId).toBeNull();

    const sim = createSimCarryingAirplane();
    const madeAtTickBefore = getAirplane(sim)!.madeAtTick;
    WAYS_TO_LOSE_AIRPLANE_AND_LIVE[0]![1](sim);
    for (let tick = 0; tick < 20 * TICK_RATE && !getSpareItems(sim)[0]; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)[0]!.height).toBeGreaterThan(0);
    expect(hasAirplane(sim)).toBe(false);
    sim.step([{ type: 'player/walk', direction: 1 }]);
    stepUntilNewAirplane(sim, madeAtTickBefore);
    expect(getStickMan(sim).feet).toEqual(airplaneYard.start);
    expect(getLetters(sim)[0]).toBeUndefined();
    expect(getSpareItems(sim)[0]).toBeUndefined();
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', position: LETTER_AT });
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([null, null]);
  });

  it('gives nothing to the stick man who has not read the letter: the stick man has not learned what to make', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    expect(hasAirplane(sim)).toBe(false);
    expect(getLetters(sim)[0]).toMatchObject({ isBeingRead: false });
    expect(getSpareItems(sim)[0]).toBeUndefined();
  });

  it('gives no airplane to the stick man who still has the paper: the paper is what it has of the letter, and it is in its hand', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(sim);
    sim.step([INTERACT]);
    sim.startLevel(sim.level);
    expect(hasAirplane(sim)).toBe(false);
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getHeldItem(sim)).toEqual({ slot: 1, itemDefId: PAPER_ITEM_ID, isPutAway: false });
    expect(getItemUse(sim)).toBe('craft');
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getSpareItems(sim)[0]).toBeUndefined();
    }
    expect(hasAirplane(sim)).toBe(false);
  });

  it('gives one airplane, not a second, to the stick man that starts the level again while it carries one: the one it carried is lost with the level, and the new one lies where the letter was', () => {
    const sim = createSimCarryingAirplane();
    const madeAtTickBefore = getAirplane(sim)!.madeAtTick;
    walkTo(sim, LETTER_AT.x + 2);
    sim.startLevel(sim.level);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', position: LETTER_AT });
    expect(getAirplane(sim)!.madeAtTick).toBeGreaterThan(madeAtTickBefore);
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([null, null]);
  });
});

describe('a new sheet of paper', () => {
  it("falls from the sky to where the stick man stands however the airplane is lost by the stick man who lives, and is picked up into the stick man's hand", () => {
    for (const [way, lose] of WAYS_TO_LOSE_AIRPLANE_AND_LIVE) {
      const sim = createSimCarryingAirplane();
      lose(sim);
      for (let tick = 0; tick < 20 * TICK_RATE && hasAirplane(sim); tick += 1) {
        sim.step();
      }
      expect(hasAirplane(sim), way).toBe(false);
      expect(getItemSlots(sim)[0]?.itemDefId, way).toBeNull();
      expect(getSpareItems(sim)[0], way).toBeUndefined();

      // Nothing at first, then a sheet high above the place, coming down, and at last lying there.
      // It is the paper, and no letter.
      for (let tick = 0; tick < TICK_RATE && !getSpareItems(sim)[0]; tick += 1) {
        sim.step();
      }
      const heights: number[] = [];
      // The stick man lost it at an end of the floor line, far from where the letter lay: the
      // sheet comes to the stick man.
      const stoodAt = getStickMan(sim).feet;
      expect(Math.abs(stoodAt.x - LETTER_AT.x), way).toBeGreaterThan(3);
      for (
        let tick = 0;
        tick < 20 * TICK_RATE && (heights.length === 0 || getSpareItems(sim)[0]!.height !== 0);
        tick += 1
      ) {
        const fallen = getSpareItems(sim)[0]!;
        heights.push(fallen.height);
        expect(fallen, way).toMatchObject({ position: stoodAt, itemDefId: PAPER_ITEM_ID });
        expect(getLetters(sim)[0], way).toBeUndefined();
        sim.step();
      }
      expect(heights[0], way).toBeGreaterThan(LETTER.fallsFromHeight - 1);
      expect(heights, way).toEqual([...heights].sort((one, other) => other - one));
      expect(getSpareItems(sim)[0]!.height, way).toBe(0);

      // It lies at the stick man's feet. One press picks it up: nothing is read, and it is in the
      // stick man's hand, where the next press folds it.
      expect(getInteraction(sim), way).toBe('pickUp');
      sim.step([INTERACT]);
      expect(getSpareItems(sim)[0], way).toBeUndefined();
      expect(getLetters(sim)[0], way).toBeUndefined();
      expect(getItemSlots(sim), way).toEqual([
        { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
        { slot: 2, itemDefId: null, isSelected: false },
      ]);
      expect(getInteraction(sim), way).toBeNull();
      expect(getItemUse(sim), way).toBe('craft');
      sim.step([USE_ITEM]);
      expect(getItemSlots(sim)[0]?.itemDefId, way).toBeNull();
      expect(getAirplane(sim), way).toMatchObject({ state: 'carried' });

      // No further sheet comes while the stick man has it.
      for (let tick = 0; tick < 10 * TICK_RATE; tick += 1) {
        sim.step();
        expect(getSpareItems(sim)[0], way).toBeUndefined();
      }
    }
  });

  it('does not fall for the stick man who has not read the letter: the letter lies there and gives the paper', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    for (let tick = 0; tick < 10 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getSpareItems(sim)[0]).toBeUndefined();
    }
    expect(getLetters(sim)[0]).toBeDefined();
  });

  it('is in the snapshot: restored on its way down, it lands and is picked up the same', () => {
    const sim = createSimCarryingAirplane();
    WAYS_TO_LOSE_AIRPLANE_AND_LIVE[0]![1](sim);
    for (let tick = 0; tick < 20 * TICK_RATE && !getSpareItems(sim)[0]; tick += 1) {
      sim.step();
    }
    for (let tick = 0; tick < 20; tick += 1) {
      sim.step();
    }
    const restored = new Sim({ features, snapshot: sim.takeSnapshot() });
    expect(getSpareItems(restored)[0]).toEqual(getSpareItems(sim)[0]);
    for (const each of [sim, restored]) {
      for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
        each.step();
      }
    }
    expect(restored.takeSnapshot()).toEqual(sim.takeSnapshot());
    expect(getSpareItems(restored)[0]!.height).toBe(0);
  });

  it('does not fall once the flag is reached: the stick man who jumped out near the far side and lost the airplane needs none', () => {
    // The letter read, and neither the paper nor an airplane: a sheet would fall.
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(sim);
    sim.step([INTERACT]);
    const snapshot = sim.takeSnapshot();
    const flagAt = findFlagPlacedIn(airplaneYard)!.position;
    // Put next to the flag with nothing in the stick man's slot: the next tick reaches it.
    const atFlag = new Sim({
      features,
      snapshot: {
        ...snapshot,
        slices: {
          ...snapshot.slices,
          inventory: { slots: [null, null], selectedSlot: null },
          player: { ...(snapshot.slices.player as object), x: flagAt.x, y: flagAt.y },
        },
      },
    });
    for (let tick = 0; tick < 10 * TICK_RATE; tick += 1) {
      atFlag.step();
      expect(getSpareItems(atFlag)[0]).toBeUndefined();
    }
    expect(hasAirplane(atFlag)).toBe(false);
    expect(getItemSlots(atFlag).map((itemSlot) => itemSlot.itemDefId)).toEqual([null, null]);
    expect(getStickMan(atFlag).action).toBe('cheering');
  });

  it('cannot be picked up while it is still coming down, nor from out of reach once it lies there', () => {
    const sim = createSimCarryingAirplane();
    WAYS_TO_LOSE_AIRPLANE_AND_LIVE[0]![1](sim);
    for (let tick = 0; tick < 20 * TICK_RATE && !getSpareItems(sim)[0]; tick += 1) {
      sim.step();
    }
    for (let tick = 0; tick < 20 * TICK_RATE && getSpareItems(sim)[0]!.height > 0; tick += 1) {
      expect(getInteraction(sim)).toBeNull();
      sim.step([INTERACT]);
      expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    }
    expect(getInteraction(sim)).toBe('pickUp');
    // It stays where it fell when the stick man walks away from it, and is out of reach from there.
    const fellAt = getSpareItems(sim)[0]!.position;
    walkTo(sim, fellAt.x - LETTER.reach - 0.3);
    expect(getSpareItems(sim)[0]).toMatchObject({ position: fellAt, height: 0 });
    expect(getInteraction(sim)).toBeNull();
    walkTo(sim, fellAt.x - LETTER.reach + 0.2);
    expect(getInteraction(sim)).toBe('pickUp');
  });

  it('waits for the stick man to land: one the stick man lost in the air gets its sheet where the stick man comes down, never over a gap', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - 1);
    sim.step([{ type: 'player/jump' }]);
    for (let tick = 0; tick < 3; tick += 1) {
      sim.step();
    }
    // In the air the stick man puts nothing down: the stick man lands, and then puts it down past
    // the edge to lose it.
    expect(getStickMan(sim).action).toBe('jumping');
    expect(getInteraction(sim)).toBeNull();
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    for (let tick = 0; tick < TICK_RATE; tick += 1) {
      sim.step();
    }
    walkTo(sim, EDGE - 0.2);
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'falling' });
    sim.step([{ type: 'player/jump' }]);
    let hasSeenStartMidAir = false;
    let ticksAirborneAfterDue = 0;
    for (let tick = 0; tick < 20 * TICK_RATE && !(getSpareItems(sim)[0]?.height === 0); tick += 1) {
      const wasThere = getSpareItems(sim)[0] !== undefined;
      sim.step(tick % 30 === 0 ? [{ type: 'player/jump' }] : []);
      const isAirborne = getStickMan(sim).action === 'jumping';
      // The tick it appears on, the stick man is on the floor.
      const hasAppearedMidAir = !wasThere && getSpareItems(sim)[0] && isAirborne;
      if (hasAppearedMidAir) {
        hasSeenStartMidAir = true;
      }
      const isOverdueMidAir =
        !getSpareItems(sim)[0] && isAirborne && tick > LETTER.fallsAfter * TICK_RATE + 2;
      if (isOverdueMidAir) {
        ticksAirborneAfterDue += 1;
      }
    }
    // It was due while the stick man was in a jump, and did wait.
    expect(ticksAirborneAfterDue).toBeGreaterThan(0);
    expect(hasSeenStartMidAir).toBe(false);
    const fellAt = getSpareItems(sim)[0]!.position;
    expect(fellAt.y).toBe(0);
    expect(
      airplaneYard.floor.some(
        (segment) => segment.start.x <= fellAt.x && fellAt.x <= segment.end.x,
      ),
    ).toBe(true);
  });

  it('does not fall while the airplane is anywhere in the world: over its head, on the floor, or flying with the stick man in it', () => {
    const sim = createSimCarryingAirplane();
    const expectUntouched = (): void => {
      for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
        sim.step();
        expect(getSpareItems(sim)[0]).toBeUndefined();
      }
    };
    expect(getAirplane(sim)!.state).toBe('carried');
    expectUntouched();
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('resting');
    expectUntouched();
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('carried');
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - 0.2);
    sim.step([INTERACT]);
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('flying');
    let ticksInFlight = 0;
    for (let tick = 0; tick < 20 * TICK_RATE && getStickMan(sim).action === 'seated'; tick += 1) {
      sim.step();
      ticksInFlight += 1;
      expect(getSpareItems(sim)[0]).toBeUndefined();
    }
    expect(ticksInFlight).toBeGreaterThan(TICK_RATE / 2);
  });

  it('is not picked up while there is an airplane in the world: a sheet for the airplane stays where it lies until the airplane is lost', () => {
    // A sheet for the airplane at the feet of a stick man that carries one: neither falls while the
    // other is there, so the sheet is put there by hand.
    const carrying = createSimCarryingAirplane();
    const snapshot = carrying.takeSnapshot();
    const sheet = { letterDefId: AIRPLANE_LETTER_ID, x: getStickMan(carrying).feet.x, y: 0 };
    const sim = new Sim({
      features,
      snapshot: {
        ...snapshot,
        slices: {
          ...snapshot.slices,
          spareItems: { inLevel: [{ ...sheet, height: 0 }], ticksUntilFall: null },
        },
      },
    });
    // What is in its hands comes first.
    expect(getInteraction(sim)).toBe('putDown');
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    // Next to the airplane the press lifts it, and never picks the sheet up. Out of the
    // airplane's reach, with the sheet still within the stick man's, it does nothing.
    expect(getInteraction(sim)).toBe('lift');
    stepBackFromAirplane(sim);
    expect(getInteraction(sim)).toBeNull();
    sim.step([INTERACT]);
    expect(getSpareItems(sim)).toHaveLength(1);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([null, null]);

    // Lifted again, and lost past the edge: now the sheet is what the stick man needs, and no
    // second one falls while it lies there.
    walkTo(sim, getAirplane(sim)!.position.x);
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    walkTo(sim, EDGE - 0.2);
    sim.step([INTERACT]);
    for (let tick = 0; tick < 20 * TICK_RATE && hasAirplane(sim); tick += 1) {
      sim.step();
    }
    expect(hasAirplane(sim)).toBe(false);
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)).toHaveLength(1);
    walkTo(sim, sheet.x);
    expect(getInteraction(sim)).toBe('pickUp');
    sim.step([INTERACT]);
    expect(getSpareItems(sim)).toHaveLength(0);
    expect(getItemSlots(sim)[0]).toEqual({ slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true });
  });
});

describe('every letter', () => {
  it.each(letterDefs.map((def) => [def.name, def] as const))(
    '%s says something, teaches a recipe made from the item it gives',
    (_, def) => {
      expect(def.fact.trim().length).toBeGreaterThan(0);
      expect(def.request.trim().length).toBeGreaterThan(0);
      // The letter is the paper and speaks as "me".
      expect(def.request).toMatch(/\bme\b/);
      expect(isItemDefId(def.gives)).toBe(true);
      expect(getRecipeDef(def.teachesRecipe)?.madeFrom).toBe(def.gives);
    },
  );

  it.each([...levels, ...practiceLevels].map((level) => [level.id, level] as const))(
    'level %i places each letter once, over the floor, on a floor line that has no other: a letter is for its line and the lines after it',
    (_, level) => {
      const placed = findLettersPlacedIn(level);
      expect(new Set(placed.map((letter) => letter.def.id)).size).toBe(placed.length);
      const linesWithLetter = placed.map((letter) =>
        level.floor.findIndex(
          (segment) =>
            segment.start.x <= letter.position.x - LETTER.reach &&
            letter.position.x + LETTER.reach <= segment.end.x,
        ),
      );
      expect(linesWithLetter).not.toContain(-1);
      expect(new Set(linesWithLetter).size).toBe(placed.length);
    },
  );
});

describe('the letter about the spear', () => {
  it('teaches the spear, names it, and gives a sheet of paper as the letter about the airplane does', () => {
    const sim = new Sim({ features, start: { seed: 1, level: clubYard.id } });
    expect(getLetters(sim)[0]).toMatchObject({ recipeDefId: SPEAR_RECIPE_ID, isBeingRead: false });
    expect(letterDefs.find((def) => def.id === SPEAR_LETTER_ID)!.gives).toBe(PAPER_ITEM_ID);
    readSpearLetter(sim);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });

  it('is a sheet of its own: the stick man that comes with the sheet of the airplane’s letter still unfolded has two, each in its slot, the new one in its hand', () => {
    const sim = createSimInClubYardKnowingAirplaneWithPaper();
    readSpearLetter(sim);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ]);
    expect(getLetterPutAway(sim)).toMatchObject({ gave: { itemDefId: PAPER_ITEM_ID, slot: 2 } });
    expect(getItemArrivals(sim).map((arrival) => arrival.slot)).toEqual([1, 2]);
    expect(getCrafting(sim).canMake?.name).toBe('spear');
    expect(getCrafting(sim).couldMakeInstead?.name).toBe('paper airplane');
    // One is rolled into the spear, and the other is then for the airplane, with no switch.
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: true },
    ]);
    sim.step([{ type: 'inventory/select', slot: 1 }]);
    expect(getCrafting(sim)).toMatchObject({
      canMake: { name: 'paper airplane' },
      couldMakeInstead: null,
    });
    sim.step([USE_ITEM]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([null, SPEAR_ITEM_ID]);
    // It has everything both letters were for: no sheet falls.
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)).toEqual([]);
  });

  it('lays no third sheet where the letter was when the level starts again for the stick man that holds both sheets: two letters are never three sheets', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 5 } });
    // Both letters read and both sheets unmade, as the stick man that jumped the long gap has them.
    const snapshot = sim.takeSnapshot();
    const twoSheets = new Sim({
      features,
      snapshot: {
        ...snapshot,
        slices: {
          ...snapshot.slices,
          inventory: {
            slots: [PAPER_ITEM_ID, PAPER_ITEM_ID],
            selectedSlot: 2,
            arrivalTicks: [null, null],
          },
          lettersRead: [AIRPLANE_LETTER_ID, SPEAR_LETTER_ID],
          knownRecipes: [PAPER_AIRPLANE_RECIPE_ID, SPEAR_RECIPE_ID],
        },
      },
    });
    twoSheets.startLevel(twoSheets.level);
    expect(getSpareItems(twoSheets)).toEqual([]);
    expect(getItemSlots(twoSheets).map((itemSlot) => itemSlot.itemDefId)).toEqual([
      PAPER_ITEM_ID,
      PAPER_ITEM_ID,
    ]);
    expect(getAirplane(twoSheets)).toBeUndefined();
    expect(getCrafting(twoSheets).canMake?.name).toBe('paper airplane');

    // With one sheet only, it is the start letter's, and the other letter's sheet waits there.
    const oneSheet = new Sim({ features, snapshot: twoSheets.takeSnapshot() });
    replaceSelectedItem(oneSheet, null);
    oneSheet.startLevel(oneSheet.level);
    expect(getSpareItems(oneSheet)).toMatchObject([
      { itemDefId: PAPER_ITEM_ID, recipeDefId: SPEAR_RECIPE_ID, height: 0 },
    ]);
  });

  it('gives no sheet to the stick man that already has what it teaches, nor to one with no slot empty: nothing it holds changes', () => {
    const withSpear = new Sim({ features, start: { seed: 1, level: clubYard.id } });
    giveItem(withSpear, SPEAR_ITEM_ID);
    readSpearLetter(withSpear);
    expect(getLetterPutAway(withSpear)).toMatchObject({ gave: null });
    expect(getItemSlots(withSpear).map((itemSlot) => itemSlot.itemDefId)).toEqual([
      SPEAR_ITEM_ID,
      null,
    ]);
    expect(getCrafting(withSpear).knownRecipes.map((recipe) => recipe.name)).toEqual(['spear']);

    // Two sheets and a third letter: no level has one yet, so the slots are filled by hand.
    const start = new Sim({ features, start: { seed: 1, level: clubYard.id } }).takeSnapshot();
    (start.slices['inventory'] as { slots: (number | null)[]; selectedSlot: number }) = {
      slots: [PAPER_ITEM_ID, PAPER_ITEM_ID],
      selectedSlot: 1,
    };
    const full = new Sim({ features, snapshot: start });
    readSpearLetter(full);
    expect(getLetterPutAway(full)).toMatchObject({ gave: null });
    expect(getItemSlots(full)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: false },
    ]);
    expect(getCrafting(full).canMake?.name).toBe('spear');
  });

  it('gives the paper to the stick man that comes carrying an airplane, once it has put the airplane down: the airplane is kept, and the paper is for the spear and for nothing else', () => {
    const sim = createSimInClubYardCarryingAirplane();
    walkTo(sim, SPEAR_LETTER_AT.x);
    // What is in its hands comes first: the press puts the airplane down, and reads nothing.
    expect(getInteraction(sim)).toBe('putDown');
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getLetters(sim)[0]!.isBeingRead).toBe(false);
    // The next press reads the letter, though the airplane is within reach.
    expect(getInteraction(sim)).toBe('read');
    sim.step([INTERACT]);
    expect(getLetters(sim)[0]!.isBeingRead).toBe(true);
    sim.step([INTERACT]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getItemUse(sim)).toBe('craft');
    // The paper is for the spear, and for nothing else: there is an airplane already.
    expect(getCrafting(sim)).toMatchObject({ canMake: { name: 'spear' }, couldMakeInstead: null });
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    // Nothing falls from the sky afterwards: the stick man has what the letter was for.
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)[0]).toBeUndefined();
  });

  it('gives the paper to the stick man that has an airplane on the floor: only the letter about the airplane counts an airplane as what it was for', () => {
    const sim = createSimInClubYardCarryingAirplane();
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    readSpearLetter(sim);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });

  it('never leaves the stick man without a way on: the paper folded into an airplane instead, a new sheet falls, and it is picked up once the airplane is put down, to be rolled', () => {
    const sim = createSimInClubYardKnowingAirplane();
    readSpearLetter(sim);
    sim.step([INTERACT]);
    sim.step([SWITCH_USE]);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([null, null]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    for (let tick = 0; tick < 10 * TICK_RATE && !(getSpareItems(sim)[0]?.height === 0); tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)[0]).toMatchObject({ itemDefId: PAPER_ITEM_ID, height: 0 });
    // It lies at its feet, and its hands are full: the airplane is put down first.
    expect(getInteraction(sim)).toBe('putDown');
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getSpareItems(sim)).toHaveLength(1);
    // The next press picks the sheet up, though the airplane is within reach, and the one after
    // would lift the airplane.
    expect(getInteraction(sim)).toBe('pickUp');
    sim.step([INTERACT]);
    expect(getInteraction(sim)).toBe('lift');
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getSpareItems(sim)[0]).toBeUndefined();
    expect(getCrafting(sim)).toMatchObject({ canMake: { name: 'spear' }, couldMakeInstead: null });
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
  });

  it('is not picked up by the stick man that holds a sheet already: K offers nothing, and the sheet stays where it lies', () => {
    // The letter read and the paper it gave gone: the sheet falls for the stick man that has none.
    const read = new Sim({ features, start: { seed: 1, level: clubYard.id } });
    readSpearLetter(read);
    read.step([INTERACT]);
    const withoutPaper = read.takeSnapshot();
    const sim = new Sim({
      features,
      snapshot: {
        ...withoutPaper,
        slices: {
          ...withoutPaper.slices,
          inventory: { slots: [null, null], selectedSlot: null },
        },
      },
    });
    for (let tick = 0; tick < 10 * TICK_RATE && getInteraction(sim) !== 'pickUp'; tick += 1) {
      sim.step();
    }
    expect(getInteraction(sim)).toBe('pickUp');

    const holdingPaper = new Sim({ features, snapshot: sim.takeSnapshot() });
    holdingPaper.step([INTERACT]);
    expect(getSpareItems(holdingPaper)).toHaveLength(0);
    expect(getItemSlots(holdingPaper)[0]?.itemDefId).toBe(PAPER_ITEM_ID);
    // A second sheet, as a level that starts again may leave one: it is not taken while the stick
    // man holds the first.
    const second = holdingPaper.takeSnapshot();
    (second.slices['spareItems'] as { inLevel: unknown[] }).inLevel.push(
      ...(sim.takeSnapshot().slices['spareItems'] as { inLevel: unknown[] }).inLevel,
    );
    const withSecondSheet = new Sim({ features, snapshot: second });
    expect(getInteraction(withSecondSheet)).toBeNull();
    withSecondSheet.step([INTERACT]);
    expect(getSpareItems(withSecondSheet)).toHaveLength(1);
    expect(getItemSlots(withSecondSheet).map((itemSlot) => itemSlot.itemDefId)).toEqual([
      PAPER_ITEM_ID,
      null,
    ]);
  });

  it('is not picked up by the stick man that holds what it is for: a sheet for the spear stays where it lies once the spear is rolled from another', () => {
    // On the Starter level: the stick man that dies with the paper unrolled finds a sheet where
    // the spear's letter was, and may have rolled the paper it carried before it gets there.
    const sim = new Sim({ features, start: { seed: 1, level: clubYard.id } });
    readSpearLetter(sim);
    sim.step([INTERACT]);
    const snapshot = sim.takeSnapshot();
    const withSheet = new Sim({
      features,
      snapshot: {
        ...snapshot,
        slices: {
          ...snapshot.slices,
          inventory: { slots: [PAPER_ITEM_ID, null], selectedSlot: 1 },
          spareItems: {
            inLevel: [
              { letterDefId: SPEAR_LETTER_ID, x: getStickMan(sim).feet.x, y: 0, height: 0 },
            ],
            ticksUntilFall: null,
          },
        },
      },
    });
    expect(getInteraction(withSheet)).toBeNull();
    withSheet.step([USE_ITEM]);
    expect(getItemSlots(withSheet)[0]?.itemDefId).toBe(SPEAR_ITEM_ID);
    expect(getInteraction(withSheet)).toBeNull();
    withSheet.step([INTERACT]);
    expect(getSpareItems(withSheet)).toHaveLength(1);
    expect(getItemSlots(withSheet)[1]?.itemDefId).toBeNull();
  });

  it('gives the spear back, in its hand, to the stick man that dies carrying an airplane it folded of the paper instead: the airplane is lost with the level', () => {
    const sim = createSimInClubYardKnowingAirplane();
    readSpearLetter(sim);
    sim.step([INTERACT]);
    sim.step([SWITCH_USE]);
    sim.step([USE_ITEM]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    sim.startLevel(sim.level);
    expect(hasAirplane(sim)).toBe(false);
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getHeldItem(sim)).toEqual({ slot: 1, itemDefId: SPEAR_ITEM_ID, isPutAway: false });
  });
});

describe('the yard with the airplane’s letter, for the stick man that knows the spear too', () => {
  it('gives the airplane on a retry, lying where its letter was, to the stick man that died with the spear only: the spear is kept in its slot and is in its hand', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(sim);
    sim.step([INTERACT]);
    teachRecipe(sim, SPEAR_RECIPE_ID);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(SPEAR_ITEM_ID);
    expect(hasAirplane(sim)).toBe(false);
    sim.startLevel(sim.level);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', position: LETTER_AT });
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getHeldItem(sim)).toEqual({ slot: 1, itemDefId: SPEAR_ITEM_ID, isPutAway: false });
    expect(getItemUse(sim)).toBe('thrust');
    // No sheet falls: the airplane is what the letter of this part was for.
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getSpareItems(sim)[0]).toBeUndefined();
    }
    // Lifted, the spear is put away, and it is still in its slot.
    walkTo(sim, LETTER_AT.x);
    expect(getInteraction(sim)).toBe('lift');
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getHeldItem(sim)).toEqual({ slot: null, itemDefId: null, isPutAway: true });
    expect(getItemSlots(sim)[0]).toEqual({ slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true });
  });

  it('starts a retry with what the letter of its start part was for in its hand when that is an item it holds, whatever it had in its hand before', () => {
    // In the yard with the spear's letter: the spear rolled, and a sheet in its other slot, in its
    // hand, as one that fell or was picked up is.
    const sim = new Sim({ features, start: { seed: 1, level: clubYard.id } });
    readSpearLetter(sim);
    sim.step([INTERACT]);
    sim.step([USE_ITEM]);
    giveItem(sim, PAPER_ITEM_ID);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ]);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: false },
    ]);
    expect(getHeldItem(sim)).toEqual({ slot: 1, itemDefId: SPEAR_ITEM_ID, isPutAway: false });
    expect(getItemUse(sim)).toBe('thrust');
  });

  it('starts a retry with the paper in its hand when the paper is what it has of the airplane, whatever it chose before', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(sim);
    sim.step([INTERACT]);
    giveItem(sim, SPEAR_ITEM_ID);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.isSelected)).toEqual([false, true]);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: false },
    ]);
    expect(hasAirplane(sim)).toBe(false);
    expect(getCrafting(sim)).toMatchObject({
      canMake: { name: 'paper airplane' },
      couldMakeInstead: null,
    });
  });

  it('still folds the airplane with one press after its letter is read: the letter read last is what the paper is for', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    teachRecipe(sim, SPEAR_RECIPE_ID);
    readLetter(sim);
    sim.step([INTERACT]);
    expect(getCrafting(sim).canMake?.name).toBe('paper airplane');
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  });

  it('still gives the airplane on a retry, and the paper is for the airplane again whatever was chosen before', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(sim);
    sim.step([INTERACT]);
    teachRecipe(sim, SPEAR_RECIPE_ID);
    expect(getCrafting(sim).canMake?.name).toBe('spear');
    // It loses the paper with the level: rolled into a spear, and the spear taken away.
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]).toMatchObject({ itemDefId: SPEAR_ITEM_ID, isSelected: true });
    replaceSelectedItem(sim, null);
    expect(sim.takeSnapshot().slices['chosenRecipe']).toBe(SPEAR_RECIPE_ID);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([null, null]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', position: LETTER_AT });
    expect(sim.takeSnapshot().slices['chosenRecipe']).toBe(PAPER_AIRPLANE_RECIPE_ID);
    // Once that airplane is lost, the sheet that falls is folded with one press, with the spear
    // to be made instead.
    walkTo(sim, LETTER_AT.x);
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    walkTo(sim, EDGE - 0.2);
    sim.step([INTERACT]);
    for (let tick = 0; tick < 20 * TICK_RATE && getInteraction(sim) !== 'pickUp'; tick += 1) {
      sim.step();
    }
    sim.step([INTERACT]);
    expect(getCrafting(sim)).toMatchObject({
      canMake: { name: 'paper airplane' },
      couldMakeInstead: { name: 'spear' },
    });
  });
});

// ---- Helpers ----

const LETTER_AT = findLettersPlacedIn(airplaneYard)[0]!.position;
const SPEAR_LETTER_AT = findLettersPlacedIn(clubYard)[0]!.position;
const EDGE = airplaneYard.floor[0]!.end.x;
const PAPER_START = airplaneYard.floor[0]!.start.x;

const USE_ITEM: Command = { type: 'item/use' };
const INTERACT: Command = { type: 'world/interact' };
const SWITCH_USE: Command = { type: 'item/switchUse' };

/**
 * Every way there is to lose the airplane and stay alive, each as what the stick man does from the
 * moment it carries the airplane over its head.
 */
const WAYS_TO_LOSE_AIRPLANE_AND_LIVE: readonly (readonly [string, (sim: Sim) => void])[] = [
  [
    'putting it down too far past the edge of the gap',
    (sim) => {
      walkTo(sim, EDGE - 0.2);
      sim.step([INTERACT]);
      expect(getAirplane(sim)!.state).toBe('falling');
    },
  ],
  [
    'putting it down too far past the start of the paper',
    (sim) => {
      walkTo(sim, PAPER_START + 0.2);
      sim.step([INTERACT]);
      expect(getAirplane(sim)!.state).toBe('falling');
    },
  ],
];

/**
 * Every way there is to die and lose the airplane with it, each as what the stick man does from
 * the moment it carries the airplane over its head.
 */
const WAYS_TO_DIE_WITHOUT_AIRPLANE: readonly (readonly [string, (sim: Sim) => void])[] = [
  [
    'carrying it off the edge',
    (sim) => {
      sim.step([{ type: 'player/walk', direction: 1 }]);
    },
  ],
  [
    'flying it into the gap',
    (sim) => {
      walkTo(sim, EDGE - AIRPLANE.putDownAhead - 0.2);
      sim.step([INTERACT]);
      sim.step([INTERACT]);
      expect(getAirplane(sim)!.state).toBe('flying');
    },
  ],
  [
    'jumping out of it over the gap',
    (sim) => {
      walkTo(sim, EDGE - AIRPLANE.putDownAhead - 0.2);
      sim.step([INTERACT]);
      sim.step([INTERACT]);
      for (let tick = 0; tick < 20; tick += 1) {
        sim.step();
      }
      sim.step([{ type: 'player/jump' }]);
      expect(getStickMan(sim).action).toBe('jumping');
    },
  ],
  [
    'dying while it rests on the floor',
    (sim) => {
      sim.step([INTERACT]);
      expect(getAirplane(sim)!.state).toBe('resting');
      sim.step([{ type: 'player/walk', direction: -1 }]);
    },
  ],
];

/** Every way a letter the stick man reads is put away. Each ends on the tick it is. */
function getWaysToPutAway(): [string, (sim: Sim) => void][] {
  return [
    ['interacting again', (sim) => sim.step([INTERACT])],
    [
      'being struck down',
      (sim) => {
        const { x, y } = getStickMan(sim).feet;
        const wasStruck = strikePlayerWith(sim, {
          start: { x: x - 1, y: y - STICK_MAN_HEIGHT / 2 },
          end: { x: x + 1, y: y - STICK_MAN_HEIGHT / 2 },
          thickness: 0.2,
          direction: 1,
        });
        expect(wasStruck).toBe(true);
        sim.step();
      },
    ],
  ];
}

/**
 * Steps the sim until the level has started again with a new airplane given back: one made after
 * the tick `madeAtTickBefore`, which the airplane the stick man had before was made on.
 */
function stepUntilNewAirplane(sim: Sim, madeAtTickBefore: number): void {
  for (let tick = 0; tick < 20 * TICK_RATE && !hasNewAirplane(sim, madeAtTickBefore); tick += 1) {
    sim.step();
  }
}

function hasNewAirplane(sim: Sim, madeAtTickBefore: number): boolean {
  const airplane = getAirplane(sim);
  return airplane !== undefined && airplane.madeAtTick !== madeAtTickBefore;
}

function createSimInAirplaneYardWithPaper(): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: 3 } });
  giveItem(sim, PAPER_ITEM_ID);
  return sim;
}

/**
 * A sim in the yard with the club for the stick man that has read the airplane's letter before: it
 * knows the airplane and holds the paper in a slot, in its hand.
 */
function createSimInClubYardKnowingAirplaneWithPaper(): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: clubYard.id } });
  teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
  giveItem(sim, PAPER_ITEM_ID);
  return sim;
}

/**
 * A sim in the yard with the club for the stick man that has read the airplane's letter before and
 * has nothing left of it: it knows the airplane and holds nothing.
 */
function createSimInClubYardKnowingAirplane(): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: clubYard.id } });
  teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
  return sim;
}

/**
 * A sim in the yard with the club for the stick man that has read the airplane's letter before: it
 * knows the airplane and carries one over its head.
 */
function createSimInClubYardCarryingAirplane(): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: clubYard.id } });
  teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
  putNewAirplaneOverHead(sim);
  expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  return sim;
}

/** The stick man walks to the yard's letter, reads it and puts it away. */
function readSpearLetter(sim: Sim): void {
  walkTo(sim, SPEAR_LETTER_AT.x);
  sim.step([INTERACT]);
  expect(getLetters(sim)[0]!.isBeingRead).toBe(true);
  sim.step([INTERACT]);
  expect(getLetters(sim)[0]).toBeUndefined();
}

function readLetter(sim: Sim): void {
  walkTo(sim, LETTER_AT.x);
  sim.step([INTERACT]);
  expect(getLetters(sim)[0]!.isBeingRead).toBe(true);
}

/**
 * The stick man has read the letter, put it away and folded the paper: its slots are empty and the
 * airplane is over its head, carried.
 */
function createSimCarryingAirplane(): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: 3 } });
  readLetter(sim);
  for (const command of [INTERACT, USE_ITEM]) {
    sim.step([command]);
  }
  expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([null, null]);
  expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  return sim;
}

/**
 * The stick man that has just put the airplane down in front of it walks back until the airplane
 * is out of its reach, and what lies where it stood is still within it: for a test of a press
 * that answers nothing, which next to the airplane would lift it.
 */
function stepBackFromAirplane(sim: Sim): void {
  const stickMan = getStickMan(sim);
  const airplane = getAirplane(sim)!;
  const direction = airplane.position.x > stickMan.feet.x ? -1 : 1;
  walkTo(sim, airplane.position.x + direction * (AIRPLANE.reach + 0.2));
  const distanceWalked = Math.abs(getStickMan(sim).feet.x - stickMan.feet.x);
  expect(distanceWalked).toBeLessThan(LETTER.reach);
}

/** Walks the stick man to `x` and stops it there, within one tick's walk. */
function walkTo(sim: Sim, x: number): void {
  const direction = x > getStickMan(sim).feet.x ? 1 : -1;
  sim.step([{ type: 'player/walk', direction }]);
  for (let tick = 0; tick < 3000 && (x - getStickMan(sim).feet.x) * direction > 0; tick += 1) {
    sim.step();
  }
  sim.step([{ type: 'player/walk', direction: 0 }]);
}
