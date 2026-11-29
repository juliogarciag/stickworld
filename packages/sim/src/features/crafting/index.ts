import type { Feature } from '../../core/feature';
import type { Sim } from '../../core/sim';
import type { Point } from '../../content/levels/types';
import { hasAirplane, putNewAirplaneOnFloor, putNewAirplaneOverHead } from '../airplane';
import { AIRPLANE_DEF_ID } from '../airplane/defs';
import { giveItem } from '../inventory/give';
import { getItemInHand, isHoldingItem, replaceSelectedItem } from '../inventory/held';
import { getRecipeDef, type RecipeDef } from './defs';
import { chosenRecipeSlice, knownRecipesSlice } from './state';

/**
 * Making something out of an item. Using an item that a recipe the stick man knows is
 * made from makes it, with one press: an item turns into another in the same slot (the
 * paper rolled into the spear), and a thing too big for a slot is made in the world,
 * leaving the slot empty (the paper folded into the airplane, which is over the stick
 * man's head at once, ADR 0013). Recipes are learned (`teachRecipe`), which a letter
 * does; an item the stick man knows no recipe for has no use here. When the item makes
 * more than one recipe the stick man knows (the paper: an airplane, a spear), one of
 * them is the chosen one, which the press makes, and switching the use of the item
 * chooses the next (ADR 0009). A recipe is not made while the stick man has what it
 * makes (`hasRecipeResult`): the spear in its other slot (ADR 0012), an airplane in the
 * world. The paper is then for the other recipe, or waits in its slot.
 */
export const craftingFeature: Feature = {
  name: 'crafting',
  slices: [knownRecipesSlice, chosenRecipeSlice],
};

/**
 * The stick man knows the recipe `recipeDefId` from now on, and it is the one it means to make.
 * Nothing changes for an id that is not a recipe's.
 */
export function teachRecipe(sim: Sim, recipeDefId: number): void {
  if (getRecipeDef(recipeDefId) === undefined) {
    return;
  }
  const known = sim.getStateOf(knownRecipesSlice);
  if (!known.includes(recipeDefId)) {
    known.push(recipeDefId);
  }
  sim.setStateOf(chosenRecipeSlice, recipeDefId);
}

/**
 * The recipe `recipeDefId` is the one the stick man means to make from now on. Nothing changes for
 * one it does not know.
 */
export function selectRecipe(sim: Sim, recipeDefId: number): void {
  if (sim.getStateOf(knownRecipesSlice).includes(recipeDefId)) {
    sim.setStateOf(chosenRecipeSlice, recipeDefId);
  }
}

/**
 * True while the stick man has what `recipe` makes: the item in one of its slots, or the thing in
 * the world, wherever it is.
 */
export function hasRecipeResult(sim: Sim, recipe: RecipeDef): boolean {
  const thing = THINGS_MADE_IN_WORLD[recipe.makes];
  return thing ? thing.isInWorld(sim) : isHoldingItem(sim, recipe.makes);
}

/**
 * The stick man has what `recipe` makes, with nothing used up for it: the item in a slot and in
 * its hand, or the thing of the world lying at `position`, to be lifted. What a level that starts
 * again does for the stick man that lost it. Nothing changes while the stick man has it already.
 */
export function giveRecipeResult(sim: Sim, recipe: RecipeDef, position: Point): void {
  const thing = THINGS_MADE_IN_WORLD[recipe.makes];
  if (thing) {
    thing.layDown(sim, position);
  } else {
    giveItem(sim, recipe.makes);
  }
}

/** The recipes the stick man knows, in the order it learned them. */
export function getKnownRecipes(sim: Sim): RecipeDef[] {
  return sim.getStateOf(knownRecipesSlice).flatMap((id) => getRecipeDef(id) ?? []);
}

/**
 * The recipe that using the held item would make, or undefined when the stick man knows none made
 * from it: the chosen one when it is made from that item, and otherwise the last it learned that
 * is.
 */
export function findCraftableRecipe(sim: Sim): RecipeDef | undefined {
  const recipes = getRecipesFromHeldItem(sim);
  const chosen = sim.getStateOf(chosenRecipeSlice);
  return recipes.find((recipe) => recipe.id === chosen) ?? recipes.at(-1);
}

/**
 * The recipe that using the held item would make once its use is switched, or undefined when the
 * stick man knows no second recipe made from it: the next it learned after the one it would make
 * now, and after the last, the first.
 */
export function findRecipeToSwitchTo(sim: Sim): RecipeDef | undefined {
  const recipes = getRecipesFromHeldItem(sim);
  const craftable = findCraftableRecipe(sim);
  const hasChoice = craftable !== undefined && recipes.length > 1;
  if (!hasChoice) {
    return undefined;
  }
  return recipes[(recipes.indexOf(craftable) + 1) % recipes.length];
}

/**
 * What using the held item does for crafting, for `features/item`: it makes the recipe the stick
 * man knows for it, and when it knows another, switching chooses that one. Undefined when the
 * stick man knows none, and while nothing is in its hand: its items are put away with both hands
 * on the airplane.
 */
export function getCraftingUse(sim: Sim) {
  const recipe = findCraftableRecipe(sim);
  if (!recipe) {
    return undefined;
  }
  const next = findRecipeToSwitchTo(sim);
  return {
    means: 'craft' as const,
    perform: () => {
      const thing = THINGS_MADE_IN_WORLD[recipe.makes];
      // An item takes the place of the one it is made from. A thing of the world leaves the slot
      // empty, and the other item the stick man holds, if any, is the selected one.
      const isUsedUp = replaceSelectedItem(sim, thing ? null : recipe.makes);
      if (isUsedUp) {
        thing?.make(sim);
      }
    },
    switchUse: next ? () => sim.setStateOf(chosenRecipeSlice, next.id) : undefined,
  };
}

// ---- Helpers ----

/**
 * What a recipe makes that is not an item, by its def id: a thing of the world, made by the
 * feature whose it is. Whatever is not listed here is an item, made in the slot.
 */
const THINGS_MADE_IN_WORLD: Readonly<Record<number, ThingMadeInWorld | undefined>> = {
  [AIRPLANE_DEF_ID]: {
    isInWorld: hasAirplane,
    make: putNewAirplaneOverHead,
    layDown: putNewAirplaneOnFloor,
  },
};

interface ThingMadeInWorld {
  /** True while there is one in the world: no second is made or given. */
  readonly isInWorld: (sim: Sim) => boolean;
  /** Makes one of the item the stick man had in its hand: where the stick man is. */
  readonly make: (sim: Sim) => void;
  /** Gives one back with nothing used up for it: lying at `position`. */
  readonly layDown: (sim: Sim, position: Point) => void;
}

/**
 * The recipes the stick man knows that are made from the item it has in its hand, as it learned
 * them. One whose result the stick man has is not among them: it makes nothing it already has, so
 * no two slots hold the same made thing (ADR 0012) and there is one airplane at a time (ADR 0013).
 */
function getRecipesFromHeldItem(sim: Sim): RecipeDef[] {
  const held = getItemInHand(sim);
  if (held === null) {
    return [];
  }
  return getKnownRecipes(sim).filter(
    (known) => known.madeFrom === held && !hasRecipeResult(sim, known),
  );
}
