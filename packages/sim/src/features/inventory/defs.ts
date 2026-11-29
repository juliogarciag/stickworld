import type { Def } from '../../content/defs';

/**
 * The items the stick man can hold, and how many slots it has for them.
 * Ids 200-299 are this feature's block in content/defs.ts.
 */

/** The sheet of paper a letter gives: what the stick man makes things of. */
export const PAPER_ITEM_ID = 200;

/*
 * 201 was the paper airplane as an item in a slot. It is retired and never used again (ADR 0013):
 * the airplane is too big for a slot, and is only ever a thing of the world (`AIRPLANE_DEF_ID`,
 * the `airplane` feature's).
 */

/**
 * The spear the stick man rolls the paper into: a sheet rolled tight to a point (the `crafting`
 * feature's recipe). Using it is a thrust (the `spear` feature), which never loses it.
 */
export const SPEAR_ITEM_ID = 202;

/**
 * How many item slots the stick man has. The player counts them from 1. Two, and two items that
 * go in them, the paper and the spear, of which no slot ever holds what another does (ADR 0012):
 * so there is always an empty slot for an item the stick man does not hold (ADR 0013).
 */
export const ITEM_SLOT_COUNT = 2;

export const itemDefs: readonly Def[] = [
  { id: PAPER_ITEM_ID, name: 'paper' },
  { id: SPEAR_ITEM_ID, name: 'spear' },
];

/** True when `defId` is the id of an item, the only kind of thing a slot can hold. */
export function isItemDefId(defId: number): boolean {
  return itemDefs.some((def) => def.id === defId);
}
