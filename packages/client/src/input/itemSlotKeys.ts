import type { Command } from '@stickworld/sim';
import type Phaser from 'phaser';

/**
 * The keys that take the item in a slot in the stick man's hand: 1 for the first slot and 2 for the
 * second, on the row of numbers or the number pad. This is the only file that knows which keys
 * those are; `ITEM_SLOT_KEY_NAMES` is how the HUD names them to the player, the first for slot 1.
 */
export const ITEM_SLOT_KEY_NAMES: readonly string[] = ['1', '2'];

/** Which item slot each key means, by Phaser's name for the key. */
const SLOT_OF_KEY: Readonly<Record<string, number>> = {
  ONE: 1,
  NUMPAD_ONE: 1,
  TWO: 2,
  NUMPAD_TWO: 2,
};

/**
 * Hands `send` an 'inventory/select' for a slot each time that slot's key goes down in `scene`. A
 * key held down counts once.
 */
export function sendItemSlotCommands(scene: Phaser.Scene, send: (command: Command) => void): void {
  for (const [key, slot] of Object.entries(SLOT_OF_KEY)) {
    scene.input.keyboard?.on(`keydown-${key}`, (event: KeyboardEvent) => {
      if (!event.repeat) {
        send({ type: 'inventory/select', slot });
      }
    });
  }
}
