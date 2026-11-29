import { Sim, type SimHandle } from '../../core/sim';
import { canSelectSlot } from './index';
import { inventorySlice } from './state';

/** One item slot as a view shows it. */
export interface ItemSlot {
  /** The slot's number, counted from 1 as the player counts them. */
  readonly slot: number;
  /** The def id of the item in the slot, or null when it is empty. */
  readonly itemDefId: number | null;
  readonly isSelected: boolean;
}

/** Every item slot the stick man has, in order, with what it holds and whether it is selected. */
export function getItemSlots(handle: SimHandle): ItemSlot[] {
  if (!(handle instanceof Sim)) {
    throw new TypeError('not a sim made by createSim or restoreSim');
  }
  const { slots, selectedSlot } = handle.getStateOf(inventorySlice);
  return slots.map((itemDefId, index) => ({
    slot: index + 1,
    itemDefId,
    isSelected: selectedSlot === index + 1,
  }));
}

/**
 * True while the key of slot `slot` would do something: it would take the item in that slot in the
 * stick man's hand. For a view that shows the key.
 */
export function canSelectItemSlot(handle: SimHandle, slot: number): boolean {
  if (!(handle instanceof Sim)) {
    throw new TypeError('not a sim made by createSim or restoreSim');
  }
  return canSelectSlot(handle, slot);
}
