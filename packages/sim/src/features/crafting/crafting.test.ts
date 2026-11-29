import { describe, expect, it } from 'vitest';
import { getDef } from '../../content/defs';
import { gapYard } from '../../content/levels/gapYard';
import { TICK_RATE } from '../../content/tuning';
import type { Command } from '../../core/commands';
import { Sim } from '../../core/sim';
import { features } from '..';
import { hasAirplane } from '../airplane';
import { getAirplane } from '../airplane/view';
import { isItemDefId, PAPER_ITEM_ID, SPEAR_ITEM_ID } from '../inventory/defs';
import { giveItem } from '../inventory/give';
import { getHeldItem, getItemSlots } from '../inventory/view';
import { canSwitchItemUse, getItemUse } from '../item/view';
import { getStickMan } from '../player/view';
import { getInteraction } from '../world/view';
import { getRecipeDef, PAPER_AIRPLANE_RECIPE_ID, recipeDefs, SPEAR_RECIPE_ID } from './defs';
import { giveRecipeResult, hasRecipeResult, teachRecipe } from './index';
import { getCrafting } from './view';

describe('making a recipe', () => {
  it('folds the paper into the airplane with one use, once the stick man knows how: the slot is left empty and the airplane is over its head, carried, at once', () => {
    const sim = createSimWithPaperSelected();
    teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
    expect(getItemUse(sim)).toBe('craft');
    expect(getCrafting(sim).canMake).toEqual(PAPER_AIRPLANE);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getStickMan(sim).isCarrying).toBe(true);
    expect(getHeldItem(sim)).toEqual({ slot: null, itemDefId: null, isPutAway: true });
    expect(getCrafting(sim).canMake).toBeNull();
    // The use of an item never puts the airplane down: interacting does.
    expect(getItemUse(sim)).toBeNull();
    expect(getInteraction(sim)).toBe('putDown');
    sim.step([USE_ITEM]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  });

  it('leaves the spear in its other slot the selected one when the paper is folded, put away while the stick man carries the airplane', () => {
    const sim = createSimWithPaperSelected();
    teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
    giveItem(sim, SPEAR_ITEM_ID);
    sim.step([SELECT_SLOT_1]);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: true },
    ]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getHeldItem(sim)).toEqual({ slot: null, itemDefId: null, isPutAway: true });
    expect(getItemUse(sim)).toBeNull();
    // Put down, the spear is in its hand with no press.
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getHeldItem(sim)).toEqual({ slot: 2, itemDefId: SPEAR_ITEM_ID, isPutAway: false });
    expect(getItemUse(sim)).toBe('thrust');
  });

  it('is nothing the paper can do while the stick man knows no recipe for it', () => {
    const sim = createSimWithPaperSelected();
    expect(getItemUse(sim)).toBeNull();
    expect(getCrafting(sim)).toEqual({ knownRecipes: [], canMake: null, couldMakeInstead: null });
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(PAPER_ITEM_ID);
  });

  it("needs the paper in the stick man's hand", () => {
    const unselected = createSimWithPaperSelected();
    teachRecipe(unselected, PAPER_AIRPLANE_RECIPE_ID);
    // The spear in its other slot, and in its hand: the paper is held, and not what is used.
    giveItem(unselected, SPEAR_ITEM_ID);
    expect(getItemUse(unselected)).toBe('thrust');
    expect(getCrafting(unselected)).toEqual({
      knownRecipes: [PAPER_AIRPLANE],
      canMake: null,
      couldMakeInstead: null,
    });
    unselected.step([USE_ITEM]);
    expect(getItemSlots(unselected)[0]?.itemDefId).toBe(PAPER_ITEM_ID);
    expect(hasAirplane(unselected)).toBe(false);

    const emptyHanded = new Sim({ features, start: { seed: 1, level: 1 } });
    teachRecipe(emptyHanded, PAPER_AIRPLANE_RECIPE_ID);
    expect(getItemUse(emptyHanded)).toBeNull();
  });

  it('can be done while the stick man walks or is in the air: there is nothing to stop and look at', () => {
    const walking = createSimWithPaperSelected();
    teachRecipe(walking, PAPER_AIRPLANE_RECIPE_ID);
    walking.step([{ type: 'player/walk', direction: 1 }]);
    walking.step([{ type: 'player/jump' }]);
    expect(getStickMan(walking).action).toBe('jumping');
    expect(getItemUse(walking)).toBe('craft');
    walking.step([USE_ITEM]);
    expect(getStickMan(walking).action).toBe('jumping');
    expect(getItemSlots(walking)[0]?.itemDefId).toBeNull();
    expect(getAirplane(walking)).toMatchObject({ state: 'carried' });
  });

  it('is kept when a level starts again: what the stick man learned it knows', () => {
    const sim = createSimWithPaperSelected();
    teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
    sim.startLevel(sim.level);
    expect(getCrafting(sim)).toEqual({
      knownRecipes: [PAPER_AIRPLANE],
      canMake: PAPER_AIRPLANE,
      couldMakeInstead: null,
    });
  });

  it('teaches a recipe once, and nothing that is not a recipe', () => {
    const sim = createSimWithPaperSelected();
    teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
    teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
    teachRecipe(sim, PAPER_ITEM_ID);
    teachRecipe(sim, Number.NaN);
    expect(getCrafting(sim).knownRecipes).toHaveLength(1);
  });
});

describe('two recipes made from the same item', () => {
  it('makes the one learned last with one press, and says what the other is', () => {
    const sim = createSimKnowingBoth();
    expect(getCrafting(sim)).toMatchObject({ canMake: SPEAR, couldMakeInstead: PAPER_AIRPLANE });
    expect(canSwitchItemUse(sim)).toBe(true);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(SPEAR_ITEM_ID);
    expect(hasAirplane(sim)).toBe(false);
  });

  it('switches to the other and back again, and the press makes the one chosen', () => {
    const sim = createSimKnowingBoth();
    sim.step([SWITCH_USE]);
    expect(getCrafting(sim)).toMatchObject({ canMake: PAPER_AIRPLANE, couldMakeInstead: SPEAR });
    sim.step([SWITCH_USE]);
    expect(getCrafting(sim)).toMatchObject({ canMake: SPEAR, couldMakeInstead: PAPER_AIRPLANE });
    sim.step([SWITCH_USE]);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  });

  it('keeps the choice when a level starts again, and in a snapshot', () => {
    const sim = createSimKnowingBoth();
    sim.step([SWITCH_USE]);
    const restored = new Sim({ features, snapshot: sim.takeSnapshot() });
    expect(getCrafting(restored).canMake).toEqual(PAPER_AIRPLANE);
    sim.startLevel(sim.level);
    expect(getCrafting(sim).canMake).toEqual(PAPER_AIRPLANE);
  });

  it('has nothing to switch with one recipe known, with no paper in its hand, or with an item that makes nothing', () => {
    const one = createSimWithPaperSelected();
    teachRecipe(one, PAPER_AIRPLANE_RECIPE_ID);
    expect(canSwitchItemUse(one)).toBe(false);
    one.step([SWITCH_USE]);
    expect(getCrafting(one).canMake).toEqual(PAPER_AIRPLANE);

    const emptyHanded = new Sim({ features, start: { seed: 1, level: 1 } });
    teachRecipe(emptyHanded, PAPER_AIRPLANE_RECIPE_ID);
    teachRecipe(emptyHanded, SPEAR_RECIPE_ID);
    expect(canSwitchItemUse(emptyHanded)).toBe(false);
    const chosenBefore = emptyHanded.takeSnapshot().slices['chosenRecipe'];
    expect(chosenBefore).toBe(SPEAR_RECIPE_ID);
    emptyHanded.step([SWITCH_USE]);
    expect(emptyHanded.takeSnapshot().slices['chosenRecipe']).toBe(chosenBefore);

    const made = createSimKnowingBoth();
    made.step([USE_ITEM]);
    expect(canSwitchItemUse(made)).toBe(false);
    expect(getCrafting(made).couldMakeInstead).toBeNull();
    made.step([SWITCH_USE]);
    expect(made.takeSnapshot().slices['chosenRecipe']).toBe(SPEAR_RECIPE_ID);
  });

  it('switches and makes in one tick, in the order the two were pressed', () => {
    const switchedFirst = createSimKnowingBoth();
    switchedFirst.step([SWITCH_USE, USE_ITEM]);
    expect(getItemSlots(switchedFirst)[0]?.itemDefId).toBeNull();
    expect(getAirplane(switchedFirst)).toMatchObject({ state: 'carried' });
    const madeFirst = createSimKnowingBoth();
    madeFirst.step([USE_ITEM, SWITCH_USE]);
    expect(getItemSlots(madeFirst)[0]?.itemDefId).toBe(SPEAR_ITEM_ID);
    expect(hasAirplane(madeFirst)).toBe(false);
  });

  it('makes nothing the stick man holds already: with the spear in its other slot the paper is for the airplane, whatever was chosen, and there is nothing to switch', () => {
    const sim = createSimKnowingBoth();
    expect(getCrafting(sim).canMake).toEqual(SPEAR);
    giveItem(sim, SPEAR_ITEM_ID);
    sim.step([SELECT_SLOT_1]);
    expect(getCrafting(sim)).toMatchObject({ canMake: PAPER_AIRPLANE, couldMakeInstead: null });
    expect(canSwitchItemUse(sim)).toBe(false);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: true },
    ]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  });

  it('has no use for the paper once the stick man holds everything it knows to make of it', () => {
    const sim = createSimWithPaperSelected();
    teachRecipe(sim, SPEAR_RECIPE_ID);
    giveItem(sim, SPEAR_ITEM_ID);
    sim.step([SELECT_SLOT_1]);
    expect(getCrafting(sim).canMake).toBeNull();
    expect(getItemUse(sim)).toBeNull();
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(PAPER_ITEM_ID);
  });

  it('makes a recipe learned again the chosen one', () => {
    const sim = createSimKnowingBoth();
    teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
    expect(getCrafting(sim).canMake).toEqual(PAPER_AIRPLANE);
    expect(getCrafting(sim).knownRecipes).toHaveLength(2);
  });
});

describe('one airplane at a time', () => {
  it('does not offer the fold while an airplane is in the world: the paper is for the spear, with no switch, for the stick man that knows the spear and holds none', () => {
    const sim = createSimWithAirplaneOnFloorAndPaper({ isSpearKnown: true });
    expect(getItemUse(sim)).toBe('craft');
    expect(getCrafting(sim)).toMatchObject({ canMake: SPEAR, couldMakeInstead: null });
    expect(canSwitchItemUse(sim)).toBe(false);
    // Switching does nothing: the airplane is what the paper is for here, and is not made.
    sim.step([SWITCH_USE]);
    expect(getCrafting(sim)).toMatchObject({ canMake: SPEAR, couldMakeInstead: null });
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
  });

  it('has no use for the paper while an airplane is in the world and the stick man holds the spear, or does not know the spear: the sheet waits in its slot', () => {
    const withSpear = createSimWithAirplaneOnFloorAndPaper({ isSpearKnown: true });
    giveItem(withSpear, SPEAR_ITEM_ID);
    withSpear.step([SELECT_SLOT_1]);
    expect(getHeldItem(withSpear).itemDefId).toBe(PAPER_ITEM_ID);

    const withoutSpearRecipe = createSimWithAirplaneOnFloorAndPaper({ isSpearKnown: false });

    for (const sim of [withSpear, withoutSpearRecipe]) {
      expect(getItemUse(sim)).toBeNull();
      expect(getCrafting(sim)).toMatchObject({ canMake: null, couldMakeInstead: null });
      expect(canSwitchItemUse(sim)).toBe(false);
      sim.step([USE_ITEM]);
      expect(getItemSlots(sim)[0]).toEqual({ slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true });
      expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    }
  });

  it('folds a new airplane of the same sheet once the airplane is lost: put down past an edge, it falls into the gap', () => {
    const sim = createSimWithAirplaneOnFloorAndPaper({ isSpearKnown: false });
    expect(getItemUse(sim)).toBeNull();
    // Lifted again and put down too far past the edge of the gap.
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    walkTo(sim, GAP_EDGE - 0.2);
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'falling' });
    // As long as it falls it is still the one airplane there is.
    expect(getItemUse(sim)).toBeNull();
    for (let tick = 0; tick < 20 * TICK_RATE && hasAirplane(sim); tick += 1) {
      sim.step();
    }
    expect(hasAirplane(sim)).toBe(false);
    expect(getItemSlots(sim)[0]).toEqual({ slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true });
    expect(getItemUse(sim)).toBe('craft');
    expect(getCrafting(sim).canMake).toEqual(PAPER_AIRPLANE);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  });

  it('folds a new airplane of the same sheet once the level has started again: an airplane left in the world is lost with it', () => {
    const sim = createSimWithAirplaneOnFloorAndPaper({ isSpearKnown: true });
    expect(getCrafting(sim)).toMatchObject({ canMake: SPEAR, couldMakeInstead: null });
    sim.startLevel(sim.level);
    expect(hasAirplane(sim)).toBe(false);
    // Both are possible again, and the switch with them. The spear was learned last.
    expect(getCrafting(sim)).toMatchObject({ canMake: SPEAR, couldMakeInstead: PAPER_AIRPLANE });
    expect(canSwitchItemUse(sim)).toBe(true);
    sim.step([SWITCH_USE]);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  });
});

describe('what a recipe makes, for the features that give it back', () => {
  it('says the stick man has the spear while a slot holds it, in its hand or not, and gives it into a slot and into its hand', () => {
    const sim = createSimWithPaperSelected();
    const spear = getRecipeDef(SPEAR_RECIPE_ID)!;
    expect(hasRecipeResult(sim, spear)).toBe(false);
    // Where a thing of the world would be laid says nothing to an item.
    giveRecipeResult(sim, spear, LAID_AT);
    expect(hasRecipeResult(sim, spear)).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: true },
    ]);
    sim.step([SELECT_SLOT_1]);
    expect(hasRecipeResult(sim, spear)).toBe(true);
    // An airplane is not a spear.
    expect(hasRecipeResult(sim, getRecipeDef(PAPER_AIRPLANE_RECIPE_ID)!)).toBe(false);
  });

  it('says the stick man has the airplane while one is in the world, carried or not, and gives a new one lying on the floor where it is told, with nothing used up and its hands free', () => {
    const sim = createSimWithPaperSelected();
    const airplane = getRecipeDef(PAPER_AIRPLANE_RECIPE_ID)!;
    expect(hasRecipeResult(sim, airplane)).toBe(false);
    giveRecipeResult(sim, airplane, LAID_AT);
    expect(hasRecipeResult(sim, airplane)).toBe(true);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', position: LAID_AT, facing: 1 });
    expect(getStickMan(sim).isCarrying).toBe(false);
    // The paper it held is kept, in its hand.
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getHeldItem(sim)).toEqual({ slot: 1, itemDefId: PAPER_ITEM_ID, isPutAway: false });
    // It is lifted from where it lies, and is still the airplane the stick man has.
    expect(getInteraction(sim)).toBeNull();
    walkTo(sim, LAID_AT.x);
    expect(getInteraction(sim)).toBe('lift');
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(hasRecipeResult(sim, airplane)).toBe(true);
    expect(hasRecipeResult(sim, getRecipeDef(SPEAR_RECIPE_ID)!)).toBe(false);
  });

  it('gives no second airplane while one is in the world, on the floor or over its head: the one there stays as it is', () => {
    const sim = createSimWithPaperSelected();
    const airplane = getRecipeDef(PAPER_AIRPLANE_RECIPE_ID)!;
    giveRecipeResult(sim, airplane, LAID_AT);
    const resting = getAirplane(sim);
    expect(resting).toMatchObject({ state: 'resting', position: LAID_AT });
    sim.step();
    giveRecipeResult(sim, airplane, { x: LAID_AT.x + 3, y: 0 });
    expect(getAirplane(sim)).toEqual(resting);

    walkTo(sim, LAID_AT.x);
    sim.step([INTERACT]);
    const carried = getAirplane(sim);
    expect(carried).toMatchObject({ state: 'carried', madeAtTick: resting!.madeAtTick });
    giveRecipeResult(sim, airplane, LAID_AT);
    expect(getAirplane(sim)).toEqual(carried);
    expect(getStickMan(sim).isCarrying).toBe(true);
  });
});

describe('every recipe', () => {
  it.each(recipeDefs.map((recipe) => [recipe.name, recipe] as const))(
    '%s is a def made from an item into something else that has a def',
    (_, recipe) => {
      expect(getDef(recipe.id)).toBe(recipe);
      expect(isItemDefId(recipe.madeFrom)).toBe(true);
      expect(getDef(recipe.makes)).toBeDefined();
      expect(recipe.makes).not.toBe(recipe.madeFrom);
    },
  );

  it('makes an item, except the airplane, which no slot holds', () => {
    expect(recipeDefs.filter((recipe) => !isItemDefId(recipe.makes))).toEqual([
      getRecipeDef(PAPER_AIRPLANE_RECIPE_ID),
    ]);
  });
});

// ---- Helpers ----

const GAP_EDGE = gapYard.floor[0]!.end.x;
/**
 * Where the tests have an airplane laid: on the floor of the walk yard, out of reach of where the
 * stick man starts.
 */
const LAID_AT = { x: 6, y: 0 };

const SELECT_SLOT_1: Command = { type: 'inventory/select', slot: 1 };
const USE_ITEM: Command = { type: 'item/use' };
const SWITCH_USE: Command = { type: 'item/switchUse' };
const INTERACT: Command = { type: 'world/interact' };
const SPEAR = { defId: SPEAR_RECIPE_ID, name: 'spear' };
const PAPER_AIRPLANE = { defId: PAPER_AIRPLANE_RECIPE_ID, name: 'paper airplane' };

function createSimWithPaperSelected(): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: 1 } });
  giveItem(sim, PAPER_ITEM_ID);
  sim.step([SELECT_SLOT_1]);
  return sim;
}

/** The paper in its hand, and both things it knows to make of it: the airplane, then the spear. */
function createSimKnowingBoth(): Sim {
  const sim = createSimWithPaperSelected();
  teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
  teachRecipe(sim, SPEAR_RECIPE_ID);
  return sim;
}

/**
 * In the yard with a gap: the stick man has folded a sheet into the airplane and put it down on
 * the floor in front of it, and has another sheet in its hand. It knows the airplane, and the
 * spear, learned after it, when `isSpearKnown`.
 */
function createSimWithAirplaneOnFloorAndPaper(options: { isSpearKnown: boolean }): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: gapYard.id } });
  teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
  giveItem(sim, PAPER_ITEM_ID);
  sim.step([USE_ITEM]);
  sim.step([INTERACT]);
  expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
  if (options.isSpearKnown) {
    teachRecipe(sim, SPEAR_RECIPE_ID);
  }
  giveItem(sim, PAPER_ITEM_ID);
  expect(getItemSlots(sim)[0]).toEqual({ slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true });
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
