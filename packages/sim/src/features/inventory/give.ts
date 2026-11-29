import type { Sim } from '../../core/sim';
import { isItemDefId } from './defs';
import { inventorySlice } from './state';

/**
 * How an item gets into a slot, for the features whose rules hand out items (a letter, a sheet
 * picked up, a level that gives the spear back). An item only ever goes into an empty slot:
 * nothing the stick man holds is replaced by what it is given (ADR 0012). And there is always an
 * empty slot for an item it does not hold: there are as many slots as items, and no slot holds
 * what another does (ADR 0013).
 */

/**
 * Puts the item `itemDefId` in the first empty slot and selects that slot, so it is in the stick
 * man's hand, and says whether the stick man holds it afterwards. An item the stick man already
 * holds is not given twice: its slot is selected. For an id that is not an item's nothing changes
 * and it says false, and so it would with every slot taken, which the items there are never do.
 * The slot remembers the tick the item arrived on, which is how the HUD marks the slot for a
 * moment (`getItemArrivals`).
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
    setArrivalTick(sim, emptySlot);
  }
  inventory.selectedSlot = inventory.slots.indexOf(itemDefId) + 1;
  return true;
}

// ---- Helpers ----

/** Has the slot at `index` (counted from 0) remember that it was given an item on this tick. */
function setArrivalTick(sim: Sim, index: number): void {
  const inventory = sim.getStateOf(inventorySlice);
  // A snapshot from before slots noted arrivals has no list of them yet.
  inventory.arrivalTicks ??= inventory.slots.map(() => null);
  inventory.arrivalTicks[index] = sim.tick;
}
