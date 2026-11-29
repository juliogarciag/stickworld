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
}

/**
 * What the stick man holds. It carries across levels, so starting the next
 * level and restarting one after a death both keep it: a spear is not lost
 * with a life.
 */
export const inventorySlice = defineSlice<Inventory>(
  'inventory',
  () => ({ slots: Array.from({ length: ITEM_SLOT_COUNT }, () => null), selectedSlot: null }),
  {
    isCarriedAcrossLevels: true,
  },
);
