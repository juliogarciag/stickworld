import { Sim, type SimHandle } from '../../core/sim';
import { canSelectSlot } from './index';
import { inventorySlice } from './state';

/** One item slot as a view shows it. */
export interface ItemSlot {
  /** The slot's number, counted from 1 as the player counts them. */
  readonly slot: number;
  /** The def id of the item in the slot, or null when it is empty. */
  readonly itemDefId: number | null;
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

/**
 * True while the key of slot `slot` would do something: it would take the item in that slot in the
 * stick man's hand. For a view that shows the key.
 */
export function canSelectItemSlot(handle: SimHandle, slot: number): boolean {
  if (!(handle instanceof Sim)) {
    throw new TypeError('not a sim made by createSim or restoreSim');
  }
  return canSelectSlot(handle, slot);
}

/** An item that was given into a slot, as a view marks it. */
export interface ItemArrival {
  /** The slot's number, counted from 1 as the player counts them. */
  readonly slot: number;
  /** The def id of the item the slot holds now. */
  readonly itemDefId: number;
  /**
   * How long ago the slot was last given an item, in seconds, counted from the start of the tick it
   * arrived on: one tick's length once that tick has run. An item
   * made of the one that was in the slot (a recipe) did not arrive: it goes on counting from when
   * that one did.
   */
  readonly arrivedFor: number;
}

/**
 * For every slot that holds an item and was given one, how long ago that was, however long: how a
 * view marks a slot that something has just arrived in. How long the mark lasts is the view's.
 */
export function getItemArrivals(handle: SimHandle): ItemArrival[] {
  if (!(handle instanceof Sim)) {
    throw new TypeError('not a sim made by createSim or restoreSim');
  }
  const { slots, arrivalTicks } = handle.getStateOf(inventorySlice);
  return slots.flatMap((itemDefId, index) => {
    // A snapshot from before slots noted arrivals has none.
    const arrivalTick = arrivalTicks?.[index] ?? null;
    const hasArrived = itemDefId !== null && arrivalTick !== null;
    return hasArrived
      ? [{ slot: index + 1, itemDefId, arrivedFor: (handle.tick - arrivalTick) * handle.dt }]
      : [];
  });
}
