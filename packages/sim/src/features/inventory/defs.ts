import type { Def } from '../../content/defs';

/**
 * The items the stick man can hold, and how many slots it has for them.
 * Ids 200-299 are this feature's block in content/defs.ts.
 */

/** The sheet of paper a letter gives: what the stick man makes things of. */
export const PAPER_ITEM_ID = 200;

/**
 * The paper airplane the stick man folds the paper into (the `crafting` feature's recipe). Placed
 * on the floor it is the `airplane` feature's.
 */
export const AIRPLANE_ITEM_ID = 201;

/**
 * The spear the stick man rolls the paper into: a sheet rolled tight to a point (the `crafting`
 * feature's recipe). Using it is a thrust (the `spear` feature), which never loses it.
 */
export const SPEAR_ITEM_ID = 202;

/**
 * How many item slots the stick man has. The player counts them from 1. Two: what the stick man
 * flies and what it fights with can both be held, and no slot ever holds what another does
 * (ADR 0012).
 */
export const ITEM_SLOT_COUNT = 2;

export const itemDefs: readonly Def[] = [
  { id: PAPER_ITEM_ID, name: 'paper' },
  { id: AIRPLANE_ITEM_ID, name: 'paper airplane' },
  { id: SPEAR_ITEM_ID, name: 'spear' },
];

/** True when `defId` is the id of an item, the only kind of thing a slot can hold. */
export function isItemDefId(defId: number): boolean {
  return itemDefs.some((def) => def.id === defId);
}
