import type { Def } from '../../content/defs';
import { AIRPLANE_DEF_ID } from '../airplane/defs';
import { PAPER_ITEM_ID, SPEAR_ITEM_ID } from '../inventory/defs';

/**
 * The recipes: what an item the stick man holds can be made into. Ids 400-499 are this
 * feature's block in content/defs.ts. A new recipe is a new entry here. Two recipes may be made
 * from the same item: the stick man makes the one it has chosen (`chosenRecipeSlice`).
 */
export interface RecipeDef extends Def {
  /** The def id of the item the recipe uses up. */
  readonly madeFrom: number;
  /**
   * The def id of what it makes. An item is left in the same slot. A thing of the world, which
   * the airplane is, leaves the slot empty and is made where that thing's feature says: the
   * airplane over the stick man's head (ADR 0013).
   */
  readonly makes: number;
}

/** The paper folded into a paper airplane. The letter about the airplane teaches it. */
export const PAPER_AIRPLANE_RECIPE_ID = 400;

/** The paper rolled tight into a spear. The letter about the spear teaches it. */
export const SPEAR_RECIPE_ID = 401;

export const recipeDefs: readonly RecipeDef[] = [
  {
    id: PAPER_AIRPLANE_RECIPE_ID,
    name: 'paper airplane',
    madeFrom: PAPER_ITEM_ID,
    makes: AIRPLANE_DEF_ID,
  },
  {
    id: SPEAR_RECIPE_ID,
    name: 'spear',
    madeFrom: PAPER_ITEM_ID,
    makes: SPEAR_ITEM_ID,
  },
];

/** The recipe with this id, or undefined if none has it. */
export function getRecipeDef(id: number): RecipeDef | undefined {
  return recipeDefs.find((def) => def.id === id);
}
