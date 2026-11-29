import type { Feature } from '../../core/feature';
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
    // Struck down, the stick man takes no commands.
    const isHeard = command.type === 'inventory/select' && !isPlayerStruck(sim);
    if (!isHeard) {
      return;
    }
    const { slot } = command as { slot?: unknown };
    const inventory = sim.getStateOf(inventorySlice);
    const isValidSlot =
      typeof slot === 'number' &&
      Number.isInteger(slot) &&
      slot >= 1 &&
      slot <= inventory.slots.length;
    if (!isValidSlot) {
      return;
    }
    // An empty slot is not selected, and the selected one stays selected when it is asked for
    // again: there is no use for an empty hand.
    const isHoldingItemThere = inventory.slots[slot - 1] !== null;
    if (isHoldingItemThere) {
      inventory.selectedSlot = slot;
    }
  },
};
