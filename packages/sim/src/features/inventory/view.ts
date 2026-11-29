import { Sim, type SimHandle } from '../../core/sim';
import { arePlayerHandsFull } from '../player/body';
import { getItemInHand } from './held';
import { canSelectSlot } from './index';
import { inventorySlice } from './state';

/** One item slot as a view shows it. */
export interface ItemSlot {
  /** The slot's number, counted from 1 as the player counts them. */
  readonly slot: number;
  /** The def id of the item in the slot, or null when it is empty. */
  readonly itemDefId: number | null;
  /**
   * True for the slot whose item comes to the stick man's hand. It stays the selected one while
   * the slots are put away, though its item is not in its hand then: `getHeldItem` says which
   * slot's is, and a view marks that one.
   */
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

/** What the stick man has in its hand of what its slots hold, as a view shows it. */
export interface HeldItemView {
  /**
   * The number of the slot the stick man's hand is on, counted from 1: the selected one. Null
   * when none is selected, which is while no slot holds an item, and while the slots are put away.
   */
  readonly slot: number | null;
  /**
   * The def id of the item in its hand, or null when nothing is. No view draws from it yet (only
   * the spear is drawn in its hand, from `getSpear`); checks read it.
   */
  readonly itemDefId: number | null;
  /**
   * True while both the stick man's hands are on something else (the airplane it carries or sits
   * in): every slot keeps its item, but nothing comes out of one and selecting does nothing until
   * its hands are free, when the selected slot's item is in its hand again.
   */
  readonly isPutAway: boolean;
}

/**
 * The slot the stick man's hand is on and the item in its hand right now, and whether what the
 * slots hold is put away.
 */
export function getHeldItem(handle: SimHandle): HeldItemView {
  if (!(handle instanceof Sim)) {
    throw new TypeError('not a sim made by createSim or restoreSim');
  }
  const isPutAway = arePlayerHandsFull(handle);
  const { selectedSlot } = handle.getStateOf(inventorySlice);
  return { slot: isPutAway ? null : selectedSlot, itemDefId: getItemInHand(handle), isPutAway };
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
