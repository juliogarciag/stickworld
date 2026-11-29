import { Sim, type SimHandle } from '../../core/sim';
import { areItemsPutAway, getItemInHand } from './held';
import { inventorySlice } from './state';

/** One item slot as a view shows it. */
export interface ItemSlot {
  /** The slot's number, counted from 1 as the player counts them. */
  readonly slot: number;
  /** The def id of the item in the slot, or null when it is empty. */
  readonly itemDefId: number | null;
  /**
   * True for the slot whose item comes to the stick man's hand. It stays the selected one while
   * the slots are put away, though its item is not in its hand then: `getHeldItem` says which
   * slot's is, and a view marks that one.
   */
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

/** What the stick man has in its hand of what its slots hold, as a view shows it. */
export interface HeldItemView {
  /**
   * The number of the slot whose item is in the stick man's hand, counted from 1, or null when
   * nothing is: no slot is selected, the selected one is empty, or the slots are put away.
   */
  readonly slot: number | null;
  /** The def id of the item in its hand, or null when nothing is. */
  readonly itemDefId: number | null;
  /**
   * True while both the stick man's hands are on something else (the airplane it carries or sits
   * in): every slot keeps its item, but nothing comes out of one and selecting does nothing until
   * its hands are free, when the selected slot's item is in its hand again.
   */
  readonly isPutAway: boolean;
}

/**
 * The item in the stick man's hand right now and the slot it is from, and whether what the slots
 * hold is put away.
 */
export function getHeldItem(handle: SimHandle): HeldItemView {
  if (!(handle instanceof Sim)) {
    throw new TypeError('not a sim made by createSim or restoreSim');
  }
  const itemDefId = getItemInHand(handle);
  const { selectedSlot } = handle.getStateOf(inventorySlice);
  return {
    slot: itemDefId === null ? null : selectedSlot,
    itemDefId,
    isPutAway: areItemsPutAway(handle),
  };
}
