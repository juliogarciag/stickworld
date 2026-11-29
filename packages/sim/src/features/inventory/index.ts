import type { Feature } from '../../core/feature';
import { isPlayerStruck } from '../player/body';
import { areItemsPutAway } from './held';
import { inventorySlice } from './state';

/**
 * What the stick man holds: numbered item slots, one of which can be
 * selected. It hands out nothing itself: the features whose rules do (a
 * letter, a recipe) go through `giveItem` and `giveItemInHand` (give.ts).
 * While both the stick man's hands are on something else its items are put
 * away (held.ts), and `'inventory/select'` does nothing.
 */
export const inventoryFeature: Feature = {
  name: 'inventory',
  slices: [inventorySlice],

  handleCommand(sim, command) {
    // Struck down, the stick man takes no commands. With its items put away it has no hand to
    // take one in: the selected slot stays the selected one until its hands are free.
    const isHeard =
      command.type === 'inventory/select' && !isPlayerStruck(sim) && !areItemsPutAway(sim);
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
    inventory.selectedSlot = inventory.selectedSlot === slot ? null : slot;
  },
};
