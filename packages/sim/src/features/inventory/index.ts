import type { Feature } from '../../core/feature';
import type { Sim } from '../../core/sim';
import { arePlayerHandsFull, isPlayerStruck } from '../player/body';
import { inventorySlice } from './state';

/**
 * What the stick man holds: numbered item slots, of which the selected one
 * is the item in its hand. It hands out nothing itself: the features whose
 * rules do go through give.ts (`giveOneMoreItem` for a letter, `giveItem` for a
 * sheet picked up and a spear given back), and
 * those that use an item up through `replaceSelectedItem` (held.ts). The
 * selected slot always holds an item while any slot does: `'inventory/select'`
 * only chooses between the items held, since an empty hand has no use
 * (ADR 0012). While both the stick man's hands are on something else its items
 * are put away (held.ts), and `'inventory/select'` does nothing.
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
 * the number of a slot that holds an item and is not the selected one, and the stick man is neither
 * struck down, when it takes no commands, nor has its hands full, when its items are put away and
 * the selected slot stays the selected one until its hands are free. An empty slot is not
 * selected, and the selected one stays selected when it is asked for again: there is no use for an
 * empty hand.
 */
export function canSelectSlot(sim: Sim, slot: number): boolean {
  const inventory = sim.getStateOf(inventorySlice);
  const isSlotNumber = Number.isInteger(slot) && slot >= 1 && slot <= inventory.slots.length;
  if (!isSlotNumber) {
    return false;
  }
  const isHoldingItemThere = inventory.slots[slot - 1] !== null;
  const isHeard = !isPlayerStruck(sim) && !arePlayerHandsFull(sim);
  return isHoldingItemThere && inventory.selectedSlot !== slot && isHeard;
}
