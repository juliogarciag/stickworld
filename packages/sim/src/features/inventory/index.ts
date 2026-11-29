import type { Feature } from '../../core/feature';
import type { Sim } from '../../core/sim';
import { isPlayerStruck } from '../player/body';
import { inventorySlice } from './state';

/**
 * What the stick man holds: numbered item slots, of which the selected one
 * is the item in its hand. It hands out nothing itself: the features whose
 * rules do (a letter, a sheet picked up) go through `giveItem` (give.ts), and
 * those that use an item up through `replaceSelectedItem` (held.ts). The
 * selected slot always holds an item while any slot does: `'inventory/select'`
 * only chooses between the items held, since an empty hand has no use
 * (ADR 0012).
 */
export const inventoryFeature: Feature = {
  name: 'inventory',
  slices: [inventorySlice],

  handleCommand(sim, command) {
    if (command.type !== 'inventory/select') {
      return;
    }
    const { slot } = command as { slot?: unknown };
    const isSelectable = typeof slot === 'number' && canSelectSlot(sim, slot);
    if (isSelectable) {
      sim.getStateOf(inventorySlice).selectedSlot = slot;
    }
  },
};

/**
 * True when `'inventory/select'` for `slot` would take another item in the stick man's hand: it is
 * the number of a slot that holds an item and is not the selected one, and the stick man is not
 * struck down, when it takes no commands. An empty slot is not selected, and the selected one
 * stays selected when it is asked for again: there is no use for an empty hand.
 */
export function canSelectSlot(sim: Sim, slot: number): boolean {
  const inventory = sim.getStateOf(inventorySlice);
  const isSlotNumber = Number.isInteger(slot) && slot >= 1 && slot <= inventory.slots.length;
  if (!isSlotNumber) {
    return false;
  }
  const isHoldingItemThere = inventory.slots[slot - 1] !== null;
  return isHoldingItemThere && inventory.selectedSlot !== slot && !isPlayerStruck(sim);
}
