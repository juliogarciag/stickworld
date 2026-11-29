import type { Sim } from '../../core/sim';
import { arePlayerHandsFull } from '../player/body';
import { isItemDefId } from './defs';
import { inventorySlice } from './state';

/**
 * What the stick man holds, for the features whose rules depend on it or change it: a
 * recipe turns the item in the selected slot into another, placing an
 * airplane empties the slot.
 *
 * What is in a slot is not always in the stick man's hand. With both hands on something else
 * (`arePlayerHandsFull`: the airplane over its head, or the one it sits in) every slot is put
 * away: each keeps its item and the selected slot stays the selected one, but nothing is in its
 * hand, so no item is used, shown in its hand or chosen. The moment its hands are free the
 * selected slot's item is in its hand again, with no press: nothing is stored to make it so.
 */

/**
 * True while what the slots hold is put away: the stick man's hands are full of something else.
 */
export function areItemsPutAway(sim: Sim): boolean {
  return arePlayerHandsFull(sim);
}

/**
 * The def id of the item in the stick man's hand: the one in the selected slot, or null when no
 * slot is selected, the selected one is empty, or its items are put away. Every rule about using
 * the held item asks this, never the selected slot itself.
 */
export function getItemInHand(sim: Sim): number | null {
  const { slots, selectedSlot } = sim.getStateOf(inventorySlice);
  const isNothingInHand = selectedSlot === null || areItemsPutAway(sim);
  return isNothingInHand ? null : (slots[selectedSlot - 1] ?? null);
}

/** True when one of the stick man's slots holds the item `itemDefId`. */
export function isHoldingItem(sim: Sim, itemDefId: number): boolean {
  return sim.getStateOf(inventorySlice).slots.includes(itemDefId);
}

/**
 * Selects the slot that holds the item `itemDefId`, and says whether one does. Nothing changes when
 * none does.
 */
export function selectItem(sim: Sim, itemDefId: number): boolean {
  const inventory = sim.getStateOf(inventorySlice);
  const index = inventory.slots.indexOf(itemDefId);
  if (index === -1) {
    return false;
  }
  inventory.selectedSlot = index + 1;
  return true;
}

/**
 * Puts the item `itemDefId` in the selected slot in place of what it holds, or empties the slot for
 * null, and says whether it did. With no slot selected, or for an id that is not an item's, nothing
 * changes.
 */
export function replaceSelectedItem(sim: Sim, itemDefId: number | null): boolean {
  const { slots, selectedSlot } = sim.getStateOf(inventorySlice);
  const isValidItem = itemDefId === null || isItemDefId(itemDefId);
  if (selectedSlot === null) {
    return false;
  }
  if (!isValidItem) {
    return false;
  }
  slots[selectedSlot - 1] = itemDefId;
  return true;
}
