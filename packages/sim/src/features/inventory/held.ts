import type { Sim } from '../../core/sim';
import { arePlayerHandsFull } from '../player/body';
import { isItemDefId } from './defs';
import { inventorySlice } from './state';

/**
 * What the stick man holds, for the features whose rules depend on it or change it: a
 * recipe turns the item in the selected slot into another, or, folding the paper into the
 * airplane, which no slot holds, leaves the slot empty. Using an item up like that
 * (`replaceSelectedItem`) is the only way an item leaves a slot (ADR 0012).
 *
 * What is in a slot is not always in the stick man's hand. With both hands on something else
 * (`arePlayerHandsFull`: the airplane over its head, or the one it sits in) every slot is put
 * away: each keeps its item and the selected slot stays the selected one, but nothing is in its
 * hand, so no item is used, shown in its hand or chosen. The moment its hands are free the
 * selected slot's item is in its hand again, with no press: nothing is stored to make it so.
 */

/**
 * The def id of the item in the stick man's hand: the one in the selected slot, or null when no
 * slot is selected, the selected one is empty, or its hands are full and its items put away.
 * Every rule about using the held item asks this, never the selected slot itself.
 */
export function getItemInHand(sim: Sim): number | null {
  const { slots, selectedSlot } = sim.getStateOf(inventorySlice);
  const isNothingInHand = selectedSlot === null || arePlayerHandsFull(sim);
  return isNothingInHand ? null : (slots[selectedSlot - 1] ?? null);
}

/** True when one of the stick man's slots holds the item `itemDefId`. */
export function isHoldingItem(sim: Sim, itemDefId: number): boolean {
  return sim.getStateOf(inventorySlice).slots.includes(itemDefId);
}

/**
 * How many of the stick man's slots hold the item `itemDefId`: two, for a sheet from each of two
 * letters.
 */
export function countHeldItems(sim: Sim, itemDefId: number): number {
  return sim.getStateOf(inventorySlice).slots.filter((held) => held === itemDefId).length;
}

/**
 * The number of the slot that holds the item `itemDefId`, counted from 1, or null when none does.
 */
export function findSlotHolding(sim: Sim, itemDefId: number): number | null {
  const index = sim.getStateOf(inventorySlice).slots.indexOf(itemDefId);
  return index === -1 ? null : index + 1;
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
 * Uses up the item in the selected slot: the item `itemDefId` is there in its place (what a recipe
 * made of it), or for null the slot is empty (the paper folded into the airplane, which is made in
 * the world), and it says whether it did.
 * A slot left empty is not left selected: the other item the stick man holds is in its hand, or
 * nothing when it holds none. With no slot selected, for an id that is not an item's, or for an
 * item another slot holds already, nothing changes.
 */
export function replaceSelectedItem(sim: Sim, itemDefId: number | null): boolean {
  const inventory = sim.getStateOf(inventorySlice);
  const { slots, selectedSlot } = inventory;
  const isValidItem = itemDefId === null || isItemDefId(itemDefId);
  const isHeldElsewhere =
    itemDefId !== null &&
    slots.some((held, index) => held === itemDefId && index + 1 !== selectedSlot);
  const canReplace = selectedSlot !== null && isValidItem && !isHeldElsewhere;
  if (!canReplace) {
    return false;
  }
  slots[selectedSlot - 1] = itemDefId;
  if (itemDefId === null) {
    const otherHeldIndex = slots.findIndex((held) => held !== null);
    inventory.selectedSlot = otherHeldIndex === -1 ? null : otherHeldIndex + 1;
  }
  return true;
}
