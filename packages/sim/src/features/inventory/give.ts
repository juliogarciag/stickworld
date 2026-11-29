import type { Sim } from '../../core/sim';
import { isItemDefId } from './defs';
import { inventorySlice } from './state';

/**
 * How an item gets into a slot, for the features whose rules hand out items (a letter, a sheet
 * picked up). An item only ever goes into an empty slot: nothing the stick man holds is replaced
 * by what it is given (ADR 0012).
 */

/**
 * Puts the item `itemDefId` in the first empty slot and selects that slot, so it is in the stick
 * man's hand, and says whether the stick man holds it afterwards. An item the stick man already
 * holds is not given twice: its slot is selected. With every slot taken, or for an id that is not
 * an item's, nothing changes and it says false: whoever gives it leaves it in the world.
 */
export function giveItem(sim: Sim, itemDefId: number): boolean {
  if (!isItemDefId(itemDefId)) {
    return false;
  }
  const inventory = sim.getStateOf(inventorySlice);
  const isHeld = inventory.slots.includes(itemDefId);
  const emptySlot = inventory.slots.indexOf(null);
  const canHold = isHeld || emptySlot !== -1;
  if (!canHold) {
    return false;
  }
  if (!isHeld) {
    inventory.slots[emptySlot] = itemDefId;
  }
  inventory.selectedSlot = inventory.slots.indexOf(itemDefId) + 1;
  return true;
}

/**
 * True when giving the stick man the item `itemDefId` would put one more item in its slots: it has
 * an empty slot and does not hold that item already.
 */
export function canTakeItem(sim: Sim, itemDefId: number): boolean {
  const { slots } = sim.getStateOf(inventorySlice);
  return isItemDefId(itemDefId) && slots.includes(null) && !slots.includes(itemDefId);
}
