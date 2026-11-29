import { defineSlice } from '../../core/slice';
import { ITEM_SLOT_COUNT } from './defs';

export interface Inventory {
  /** What each slot holds: an item's def id, or null when it is empty. Slot 1 is `slots[0]`. */
  slots: (number | null)[];
  /**
   * The number of the selected slot, counted from 1 as the player counts them: the item in it is
   * the one in the stick man's hand. Null only while every slot is empty.
   */
  selectedSlot: number | null;
  /**
   * For each slot, the tick on which the item it holds was given into it, or null for a slot that
   * was given nothing yet: how a view knows that something has just arrived. An item made of the
   * one in the slot (a recipe) is not an arrival and leaves it as it was.
   */
  arrivalTicks: (number | null)[];
}

/**
 * What the stick man holds. It carries across levels, so starting the next
 * level and restarting one after a death both keep it: a spear is not lost
 * with a life.
 */
export const inventorySlice = defineSlice<Inventory>(
  'inventory',
  () => ({
    slots: Array.from({ length: ITEM_SLOT_COUNT }, () => null),
    selectedSlot: null,
    arrivalTicks: Array.from({ length: ITEM_SLOT_COUNT }, () => null),
  }),
  {
    isCarriedAcrossLevels: true,
  },
);
