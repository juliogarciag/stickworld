import { describe, expect, it } from 'vitest';
import { levels, practiceLevels } from '../../content/levels';
import { clubYard } from '../../content/levels/clubYard';
import { airplaneYard } from '../../content/levels/airplaneYard';
import { STICK_MAN_HEIGHT, TICK_RATE } from '../../content/tuning';
import type { Command } from '../../core/commands';
import { Sim } from '../../core/sim';
import { features } from '..';
import { hasAirplane } from '../airplane';
import { AIRPLANE } from '../airplane/defs';
import { getAirplane } from '../airplane/view';
import { teachRecipe } from '../crafting';
import { getRecipeDef, PAPER_AIRPLANE_RECIPE_ID, SPEAR_RECIPE_ID } from '../crafting/defs';
import { getCrafting } from '../crafting/view';
import { findFlagPlacedIn } from '../flag';
import { AIRPLANE_ITEM_ID, isItemDefId, PAPER_ITEM_ID, SPEAR_ITEM_ID } from '../inventory/defs';
import { giveItem } from '../inventory/give';
import { replaceSelectedItem } from '../inventory/held';
import { getItemArrivals, getItemSlots } from '../inventory/view';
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
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(AIRPLANE_ITEM_ID);
    // What was made of the paper did not arrive: the slot counts on from when the paper did.
    expect(getItemArrivals(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, arrivedFor: 2 * sim.dt },
    ]);
  });

  it("teaches its recipe, gives nothing to the stick man who has the paper already, and puts that paper in the stick man's hand", () => {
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
    const sim = createSimInAirplaneYardWithPaper();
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

  it('does not lie there again when the level starts again, and no new one comes as long as the stick man has what it was for', () => {
    const sim = createSimInAirplaneYardWithPaper();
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
  it("gives the stick man the airplane at once, in the stick man's hand, however the stick man died without it, and no letter falls", () => {
    for (const [way, die] of WAYS_TO_DIE_WITHOUT_AIRPLANE) {
      const sim = createSimHoldingAirplane();
      die(sim);
      for (
        let tick = 0;
        tick < 20 * TICK_RATE &&
        (getAirplane(sim) || !isSameSpot(getStickMan(sim).feet, airplaneYard.start));
        tick += 1
      ) {
        sim.step();
      }
      expect(getStickMan(sim).feet, way).toEqual(airplaneYard.start);
      expect(getAirplane(sim), way).toBeUndefined();
      expect(getItemSlots(sim), way).toEqual([
        { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: true },
        { slot: 2, itemDefId: null, isSelected: false },
      ]);
      for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
        sim.step();
        expect(getLetters(sim)[0], way).toBeUndefined();
        expect(getSpareItems(sim)[0], way).toBeUndefined();
      }
    }
  });

  it('leaves the letter where it lay for the stick man that had not put it away, with nothing taught, and gives the stick man the airplane when the stick man dies while a new sheet of paper is on its way down', () => {
    const reading = new Sim({ features, start: { seed: 1, level: 3 } });
    readLetter(reading);
    reading.startLevel(reading.level);
    expect(getLetters(reading)[0]).toMatchObject({ isBeingRead: false, readFor: null });
    expect(getCrafting(reading).knownRecipes).toEqual([]);
    expect(getItemSlots(reading)[0]?.itemDefId).toBeNull();

    const sim = createSimHoldingAirplane();
    WAYS_TO_LOSE_AIRPLANE_AND_LIVE[0]![1](sim);
    for (let tick = 0; tick < 20 * TICK_RATE && !getSpareItems(sim)[0]; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)[0]!.height).toBeGreaterThan(0);
    sim.step([{ type: 'player/walk', direction: 1 }]);
    for (
      let tick = 0;
      tick < 5 * TICK_RATE && !isSameSpot(getStickMan(sim).feet, airplaneYard.start);
      tick += 1
    ) {
      sim.step();
    }
    expect(getStickMan(sim).feet).toEqual(airplaneYard.start);
    expect(getLetters(sim)[0]).toBeUndefined();
    expect(getSpareItems(sim)[0]).toBeUndefined();
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });

  it('gives nothing to the stick man who has not read the letter: the stick man has not learned what to make', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    expect(getLetters(sim)[0]).toMatchObject({ isBeingRead: false });
    expect(getSpareItems(sim)[0]).toBeUndefined();
  });

  it("gives nothing more to the stick man who still has the paper or the airplane in the stick man's slot", () => {
    const withPaper = createSimInAirplaneYardWithPaper();
    readLetter(withPaper);
    withPaper.step([INTERACT]);
    withPaper.startLevel(withPaper.level);
    expect(getItemSlots(withPaper)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);

    const withAirplane = createSimHoldingAirplane();
    withAirplane.startLevel(withAirplane.level);
    expect(getItemSlots(withAirplane)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });
});

describe('a new sheet of paper', () => {
  it("falls from the sky to where the stick man stands however the airplane is lost by the stick man who lives, and is picked up into the stick man's hand", () => {
    for (const [, lose] of WAYS_TO_LOSE_AIRPLANE_AND_LIVE) {
      const sim = createSimHoldingAirplane();
      lose(sim);
      for (let tick = 0; tick < 20 * TICK_RATE && hasAirplane(sim); tick += 1) {
        sim.step();
      }
      expect(hasAirplane(sim)).toBe(false);
      expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
      expect(getSpareItems(sim)[0]).toBeUndefined();

      // Nothing at first, then a sheet high above the place, coming down, and at last lying there.
      // It is the paper, and no letter.
      for (let tick = 0; tick < TICK_RATE && !getSpareItems(sim)[0]; tick += 1) {
        sim.step();
      }
      const heights: number[] = [];
      // The stick man lost it at the edge, far from where the letter lay: the sheet comes to the
      // stick man.
      const stoodAt = getStickMan(sim).feet;
      expect(stoodAt.x).toBeGreaterThan(LETTER_AT.x + 3);
      for (
        let tick = 0;
        tick < 20 * TICK_RATE && (heights.length === 0 || getSpareItems(sim)[0]!.height !== 0);
        tick += 1
      ) {
        const fallen = getSpareItems(sim)[0]!;
        heights.push(fallen.height);
        expect(fallen).toMatchObject({ position: stoodAt, itemDefId: PAPER_ITEM_ID });
        expect(getLetters(sim)[0]).toBeUndefined();
        sim.step();
      }
      expect(heights[0]).toBeGreaterThan(LETTER.fallsFromHeight - 1);
      expect(heights).toEqual([...heights].sort((one, other) => other - one));
      expect(getSpareItems(sim)[0]!.height).toBe(0);

      // It lies at the stick man's feet. One press picks it up: nothing is read, and it is in the
      // stick man's hand, where the next press folds it.
      expect(getInteraction(sim)).toBe('pickUp');
      sim.step([INTERACT]);
      expect(getSpareItems(sim)[0]).toBeUndefined();
      expect(getLetters(sim)[0]).toBeUndefined();
      expect(getItemSlots(sim)).toEqual([
        { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
        { slot: 2, itemDefId: null, isSelected: false },
      ]);
      expect(getInteraction(sim)).toBeNull();
      sim.step([USE_ITEM]);
      expect(getItemSlots(sim)[0]?.itemDefId).toBe(AIRPLANE_ITEM_ID);

      // No further sheet comes while the stick man has it.
      for (let tick = 0; tick < 10 * TICK_RATE; tick += 1) {
        sim.step();
        expect(getSpareItems(sim)[0]).toBeUndefined();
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
    const sim = createSimHoldingAirplane();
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
    const sim = createSimHoldingAirplane();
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
  });

  it('cannot be picked up while it is still coming down, nor from out of reach once it lies there', () => {
    const sim = createSimHoldingAirplane();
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
    const sim = createSimHoldingAirplane();
    for (const command of [USE_ITEM, INTERACT]) {
      sim.step([command]);
    }
    walkTo(sim, EDGE - 1);
    sim.step([{ type: 'player/jump' }]);
    for (let tick = 0; tick < 3; tick += 1) {
      sim.step();
    }
    // In the air the stick man puts nothing down: the stick man lands, and then sets it down past
    // the edge to lose it.
    for (let tick = 0; tick < TICK_RATE; tick += 1) {
      sim.step();
    }
    walkTo(sim, EDGE - 0.2);
    sim.step([INTERACT]);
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

  it("does not fall while the airplane is anywhere: in the stick man's slot, on the floor or over its head", () => {
    const sim = createSimHoldingAirplane();
    const expectUntouched = (): void => {
      for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
        sim.step();
        expect(getSpareItems(sim)[0]).toBeUndefined();
      }
    };
    expectUntouched();
    sim.step([USE_ITEM]);
    expectUntouched();
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('carried');
    expectUntouched();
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

  it('gives no second sheet to the stick man that has the paper: that one is for the spear now', () => {
    const sim = createSimKnowingAirplaneInYard(PAPER_ITEM_ID);
    readSpearLetter(sim);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getCrafting(sim).canMake?.name).toBe('spear');
    expect(getCrafting(sim).couldMakeInstead?.name).toBe('paper airplane');
  });

  it('puts the paper in the empty slot, in its hand, of the stick man that holds a paper airplane: the airplane is kept, and both are held once the paper is rolled', () => {
    const sim = createSimKnowingAirplaneInYard(AIRPLANE_ITEM_ID);
    readSpearLetter(sim);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ]);
    sim.step([INTERACT]);
    expect(getItemUse(sim)).toBe('craft');
    // The paper is for the spear, and for nothing else: it holds an airplane already.
    expect(getCrafting(sim)).toMatchObject({ canMake: { name: 'spear' }, couldMakeInstead: null });
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: true },
    ]);
    // Nothing falls from the sky afterwards: the stick man has what the letter was for.
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)[0]).toBeUndefined();
  });

  it('gives the paper to the stick man that has an airplane on the floor: only the letter about the airplane counts an airplane as what it was for', () => {
    const sim = createSimKnowingAirplaneInYard(AIRPLANE_ITEM_ID);
    sim.step([{ type: 'inventory/select', slot: 1 }]);
    sim.step([USE_ITEM]);
    expect(hasAirplane(sim)).toBe(true);
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    readSpearLetter(sim);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });

  it('never leaves the stick man without a way on: the paper folded into an airplane instead, a new sheet falls, and it is picked up into the empty slot, beside the airplane', () => {
    const sim = createSimKnowingAirplaneInYard(PAPER_ITEM_ID);
    readSpearLetter(sim);
    sim.step([INTERACT]);
    sim.step([SWITCH_USE]);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]).toMatchObject({ itemDefId: AIRPLANE_ITEM_ID, isSelected: true });
    for (let tick = 0; tick < 10 * TICK_RATE && getInteraction(sim) !== 'pickUp'; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)[0]).toMatchObject({ itemDefId: PAPER_ITEM_ID, height: 0 });
    sim.step([INTERACT]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ]);
    expect(getSpareItems(sim)[0]).toBeUndefined();
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: true },
    ]);
  });

  it('is not picked up by the stick man whose slots are both full, nor by one that holds a sheet already: K offers nothing, and the sheet stays where it lies', () => {
    const full = createSimKnowingAirplaneInYard(AIRPLANE_ITEM_ID);
    readSpearLetter(full);
    full.step([INTERACT]);
    full.step([USE_ITEM]);
    full.step([{ type: 'inventory/select', slot: 1 }]);
    // An airplane cannot be set down twice, so the spear is what the test takes away: the sheet
    // falls for the stick man that has none.
    const withoutSpear = full.takeSnapshot();
    const inventory = withoutSpear.slices['inventory'] as { slots: (number | null)[] };
    inventory.slots[1] = null;
    const sim = new Sim({ features, snapshot: withoutSpear });
    for (let tick = 0; tick < 10 * TICK_RATE && getInteraction(sim) !== 'pickUp'; tick += 1) {
      sim.step();
    }
    expect(getInteraction(sim)).toBe('pickUp');

    const holdingBoth = new Sim({ features, snapshot: sim.takeSnapshot() });
    giveItem(holdingBoth, SPEAR_ITEM_ID);
    expect(getInteraction(holdingBoth)).toBeNull();
    holdingBoth.step([INTERACT]);
    expect(getSpareItems(holdingBoth)).toHaveLength(1);
    expect(getItemSlots(holdingBoth).map((itemSlot) => itemSlot.itemDefId)).toEqual([
      AIRPLANE_ITEM_ID,
      SPEAR_ITEM_ID,
    ]);

    const holdingPaper = new Sim({ features, snapshot: sim.takeSnapshot() });
    holdingPaper.step([INTERACT]);
    expect(getSpareItems(holdingPaper)).toHaveLength(0);
    // A second sheet, as a level that starts again may leave one: it is not taken while the stick
    // man holds the first.
    const second = holdingPaper.takeSnapshot();
    (second.slices['spareItems'] as { inLevel: unknown[] }).inLevel.push(
      ...(sim.takeSnapshot().slices['spareItems'] as { inLevel: unknown[] }).inLevel,
    );
    const withSecondSheet = new Sim({ features, snapshot: second });
    expect(getInteraction(withSecondSheet)).toBeNull();
  });

  it('is not picked up by the stick man that holds what it is for: a sheet for the spear stays where it lies once the spear is rolled from another', () => {
    // On the Starter level: the stick man that dies with the paper unrolled finds a sheet where
    // the spear's letter was, and may have rolled the paper it carried before it gets there.
    const sim = createSimKnowingAirplaneInYard(AIRPLANE_ITEM_ID);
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

  it('teaches its recipe to the stick man whose slots are both full of something else, and leaves its sheet where the letter was: nothing held is replaced', () => {
    // No two items the game has yet fill both slots and leave a letter's sheet wanted: a third
    // thing to make will. Until then the test fills them by hand, with what is not this letter's.
    const start = new Sim({ features, start: { seed: 1, level: airplaneYard.id } }).takeSnapshot();
    (start.slices['inventory'] as { slots: (number | null)[]; selectedSlot: number }) = {
      slots: [SPEAR_ITEM_ID, SPEAR_ITEM_ID],
      selectedSlot: 1,
    };
    const sim = new Sim({ features, snapshot: start });
    readLetter(sim);
    sim.step([INTERACT]);
    expect(getCrafting(sim).knownRecipes.map((recipe) => recipe.name)).toEqual(['paper airplane']);
    // It flies to no slot: the view folds it and rubs it out where it is.
    expect(getLetterPutAway(sim)).toMatchObject({ gave: null });
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([
      SPEAR_ITEM_ID,
      SPEAR_ITEM_ID,
    ]);
    expect(getSpareItems(sim)).toEqual([
      {
        position: LETTER_AT,
        height: 0,
        itemDefId: PAPER_ITEM_ID,
        recipeDefId: PAPER_AIRPLANE_RECIPE_ID,
      },
    ]);
    expect(getLetters(sim)).toHaveLength(0);
    expect(getInteraction(sim)).toBeNull();
    // No second sheet falls while that one lies there.
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)).toHaveLength(1);
  });

  it('gives the spear back, in its hand and beside the airplane, to the stick man that dies holding an airplane it folded of the paper instead', () => {
    const sim = createSimKnowingAirplaneInYard(PAPER_ITEM_ID);
    readSpearLetter(sim);
    sim.step([INTERACT]);
    sim.step([SWITCH_USE]);
    sim.step([USE_ITEM]);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: true },
    ]);
  });
});

describe('the yard with the airplane’s letter, for the stick man that knows the spear too', () => {
  it('gives the airplane on a retry beside the spear, and in its hand: what a level gives back takes the place of nothing', () => {
    const sim = createSimInAirplaneYardWithPaper();
    readLetter(sim);
    sim.step([INTERACT]);
    teachRecipe(sim, SPEAR_RECIPE_ID);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(SPEAR_ITEM_ID);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: AIRPLANE_ITEM_ID, isSelected: true },
    ]);
    // And the airplane it still holds is in its hand on the next retry, whatever it chose since.
    sim.step([{ type: 'inventory/select', slot: 1 }]);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.isSelected)).toEqual([false, true]);
  });

  it('starts a retry with the paper in its hand when the paper is what it has of the airplane, whatever it chose before', () => {
    const sim = createSimInAirplaneYardWithPaper();
    readLetter(sim);
    sim.step([INTERACT]);
    giveItem(sim, SPEAR_ITEM_ID);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.isSelected)).toEqual([false, true]);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: false },
    ]);
  });

  it('leaves the sheet where the letter was on a retry with both slots full of something else: nothing held is replaced', () => {
    // As for the letter read with full slots: no two items the game has yet fill both slots and
    // leave this wanted, so the test fills them by hand.
    const played = createSimInAirplaneYardWithPaper();
    readLetter(played);
    played.step([INTERACT]);
    const snapshot = played.takeSnapshot();
    const sim = new Sim({
      features,
      snapshot: {
        ...snapshot,
        slices: {
          ...snapshot.slices,
          inventory: { slots: [SPEAR_ITEM_ID, SPEAR_ITEM_ID], selectedSlot: 1 },
        },
      },
    });
    sim.startLevel(sim.level);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([
      SPEAR_ITEM_ID,
      SPEAR_ITEM_ID,
    ]);
    expect(getSpareItems(sim)).toMatchObject([{ position: LETTER_AT, height: 0 }]);
  });

  it('still folds the airplane with one press after its letter is read: the letter read last is what the paper is for', () => {
    const sim = createSimInAirplaneYardWithPaper();
    teachRecipe(sim, SPEAR_RECIPE_ID);
    readLetter(sim);
    sim.step([INTERACT]);
    expect(getCrafting(sim).canMake?.name).toBe('paper airplane');
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(AIRPLANE_ITEM_ID);
  });

  it('still gives the airplane on a retry, and the paper is for the airplane again whatever was chosen before', () => {
    const sim = createSimInAirplaneYardWithPaper();
    readLetter(sim);
    sim.step([INTERACT]);
    teachRecipe(sim, SPEAR_RECIPE_ID);
    expect(getCrafting(sim).canMake?.name).toBe('spear');
    // It loses the paper with the level: rolled into a spear, and the spear taken away.
    sim.step([USE_ITEM]);
    sim.step([{ type: 'inventory/select', slot: 1 }]);
    replaceSelectedItem(sim, null);
    sim.step([{ type: 'inventory/select', slot: 1 }]);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getItemUse(sim)).toBe('place');
  });
});

// ---- Helpers ----

const LETTER_AT = findLettersPlacedIn(airplaneYard)[0]!.position;
const EDGE = airplaneYard.floor[0]!.end.x;

const USE_ITEM: Command = { type: 'item/use' };
const INTERACT: Command = { type: 'world/interact' };
const SWITCH_USE: Command = { type: 'item/switchUse' };

/**
 * Every way there is to lose the airplane and stay alive, each as what the stick man does from the
 * moment it is an item in the stick man's selected slot.
 */
const WAYS_TO_LOSE_AIRPLANE_AND_LIVE: readonly (readonly [string, (sim: Sim) => void])[] = [
  [
    'putting it down too far past the edge',
    (sim) => {
      sim.step([USE_ITEM]);
      sim.step([INTERACT]);
      walkTo(sim, EDGE - 0.2);
      sim.step([INTERACT]);
    },
  ],
  [
    'setting it down from the slot too far past the edge',
    (sim) => {
      walkTo(sim, EDGE - 0.2);
      sim.step([USE_ITEM]);
    },
  ],
];

/**
 * Every way there is to die once the airplane is out of the stick man's slot, each as what the
 * stick man does from the moment it is an item in the stick man's selected slot.
 */
const WAYS_TO_DIE_WITHOUT_AIRPLANE: readonly (readonly [string, (sim: Sim) => void])[] = [
  [
    'carrying it off the edge',
    (sim) => {
      sim.step([USE_ITEM]);
      sim.step([INTERACT]);
      sim.step([{ type: 'player/walk', direction: 1 }]);
    },
  ],
  [
    'flying it into the gap',
    (sim) => {
      sim.step([USE_ITEM]);
      sim.step([INTERACT]);
      walkTo(sim, EDGE - AIRPLANE.putDownAhead - 0.2);
      sim.step([INTERACT]);
      sim.step([INTERACT]);
      expect(getAirplane(sim)!.state).toBe('flying');
    },
  ],
  [
    'jumping out of it over the gap',
    (sim) => {
      sim.step([USE_ITEM]);
      sim.step([INTERACT]);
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
      sim.step([USE_ITEM]);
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

function isSameSpot(one: { x: number; y: number }, other: { x: number; y: number }): boolean {
  return one.x === other.x && one.y === other.y;
}

function createSimInAirplaneYardWithPaper(): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: 3 } });
  giveItem(sim, PAPER_ITEM_ID);
  return sim;
}

/**
 * A sim in the yard for the stick man that has read the airplane's letter before: it knows the
 * airplane and holds `itemDefId` in a slot, in its hand.
 */
function createSimKnowingAirplaneInYard(itemDefId: number): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: clubYard.id } });
  teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
  giveItem(sim, itemDefId);
  return sim;
}

/** The stick man walks to the yard's letter, reads it and puts it away. */
function readSpearLetter(sim: Sim): void {
  walkTo(sim, findLettersPlacedIn(clubYard)[0]!.position.x);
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
 * The stick man has read the letter, put it away and folded the paper: the airplane is the item in
 * the stick man's selected slot.
 */
function createSimHoldingAirplane(): Sim {
  const sim = createSimInAirplaneYardWithPaper();
  readLetter(sim);
  for (const command of [INTERACT, USE_ITEM]) {
    sim.step([command]);
  }
  expect(getItemSlots(sim)).toEqual([
    { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: true },
    { slot: 2, itemDefId: null, isSelected: false },
  ]);
  return sim;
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
