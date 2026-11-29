import { describe, expect, it } from 'vitest';
import type { Command } from '../../core/commands';
import { Sim } from '../../core/sim';
import { hashSnapshot } from '../../core/snapshot';
import { getDef } from '../../content/defs';
import { AIRPLANE_ITEM_ID, ITEM_SLOT_COUNT, PAPER_ITEM_ID, SPEAR_ITEM_ID } from './defs';
import { canTakeItem, giveItem } from './give';
import { getSelectedItem, replaceSelectedItem } from './held';
import { features } from '..';
import { strikePlayerWith } from '../player/body';
import { canSelectItemSlot, getItemArrivals, getItemSlots } from './view';

describe('inventory', () => {
  it('has two slots, and starts with both empty and none selected', () => {
    const sim = createSimOnLevel(1);
    expect(ITEM_SLOT_COUNT).toBe(2);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });

  it('holds the paper in slot 1 once it is given, in its hand, and the paper is a def', () => {
    const sim = createSimOnLevel(1);
    expect(giveItem(sim, PAPER_ITEM_ID)).toBe(true);
    expect(getItemSlots(sim)[0]).toEqual({ slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true });
    expect(getDef(PAPER_ITEM_ID)?.name).toBe('paper');
  });

  it('puts a second item in the empty slot and in its hand, and keeps the first', () => {
    const sim = createSimOnLevel(1);
    giveItem(sim, AIRPLANE_ITEM_ID);
    expect(canTakeItem(sim, PAPER_ITEM_ID)).toBe(true);
    expect(giveItem(sim, PAPER_ITEM_ID)).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ]);
  });

  it('takes no third item: with both slots full nothing is given and nothing held is replaced', () => {
    const sim = createSimHoldingAirplaneAndSpear();
    const before = hashSnapshot(sim.takeSnapshot());
    expect(canTakeItem(sim, PAPER_ITEM_ID)).toBe(false);
    expect(giveItem(sim, PAPER_ITEM_ID)).toBe(false);
    expect(hashSnapshot(sim.takeSnapshot())).toBe(before);
  });

  it('does not give an item the stick man already holds a second time, nor something that is not an item', () => {
    const sim = createSimOnLevel(1);
    giveItem(sim, PAPER_ITEM_ID);
    const before = hashSnapshot(sim.takeSnapshot());
    expect(canTakeItem(sim, PAPER_ITEM_ID)).toBe(false);
    expect(giveItem(sim, PAPER_ITEM_ID)).toBe(true);
    expect(canTakeItem(sim, 0)).toBe(false);
    expect(giveItem(sim, 0)).toBe(false);
    expect(giveItem(sim, Number.NaN)).toBe(false);
    expect(hashSnapshot(sim.takeSnapshot())).toBe(before);
  });

  it('takes an item it holds already in its hand when that item is given again', () => {
    const sim = createSimHoldingAirplaneAndSpear();
    expect(getSelectedItem(sim)).toBe(SPEAR_ITEM_ID);
    expect(giveItem(sim, AIRPLANE_ITEM_ID)).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: false },
    ]);
  });

  it('says how long ago an item arrived in a slot, from 0 on, and nothing for a slot given nothing', () => {
    const sim = createSimOnLevel(1);
    expect(getItemArrivals(sim)).toEqual([]);
    sim.step();
    giveItem(sim, PAPER_ITEM_ID);
    expect(getItemArrivals(sim)).toEqual([{ slot: 1, itemDefId: PAPER_ITEM_ID, arrivedFor: 0 }]);
    sim.step();
    sim.step();
    expect(getItemArrivals(sim)[0]!.arrivedFor).toBeCloseTo(2 * sim.dt);
    // Given what it holds already, nothing arrives.
    giveItem(sim, PAPER_ITEM_ID);
    expect(getItemArrivals(sim)).toHaveLength(1);
    expect(getItemArrivals(sim)[0]!.arrivedFor).toBeCloseTo(2 * sim.dt);
  });

  it('counts an item given into the other slot as arrived, not one made of the item in the slot, and says nothing for a slot that was emptied', () => {
    const sim = createSimOnLevel(1);
    giveItem(sim, PAPER_ITEM_ID);
    sim.step();
    replaceSelectedItem(sim, SPEAR_ITEM_ID);
    expect(getItemArrivals(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, arrivedFor: sim.dt },
    ]);
    giveItem(sim, PAPER_ITEM_ID);
    expect(getItemArrivals(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, arrivedFor: sim.dt },
      { slot: 2, itemDefId: PAPER_ITEM_ID, arrivedFor: 0 },
    ]);
    replaceSelectedItem(sim, null);
    expect(getItemArrivals(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, arrivedFor: sim.dt },
    ]);
  });

  it("chooses between the two items on 'inventory/select', and the selected one stays selected when it is asked for again", () => {
    const sim = createSimHoldingAirplaneAndSpear();
    sim.step([SELECT_SLOT_1]);
    expect(getSelectedItem(sim)).toBe(AIRPLANE_ITEM_ID);
    sim.step();
    expect(getSelectedItem(sim)).toBe(AIRPLANE_ITEM_ID);
    sim.step([SELECT_SLOT_1]);
    expect(getSelectedItem(sim)).toBe(AIRPLANE_ITEM_ID);
    sim.step([SELECT_SLOT_2]);
    expect(getSelectedItem(sim)).toBe(SPEAR_ITEM_ID);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.isSelected)).toEqual([false, true]);
  });

  it('does not select a slot that holds nothing: there is no use for an empty hand', () => {
    const emptyHanded = createSimOnLevel(1);
    emptyHanded.step([SELECT_SLOT_1]);
    emptyHanded.step([SELECT_SLOT_2]);
    expect(getItemSlots(emptyHanded).some((itemSlot) => itemSlot.isSelected)).toBe(false);

    const withPaper = createSimOnLevel(1);
    giveItem(withPaper, PAPER_ITEM_ID);
    withPaper.step([SELECT_SLOT_2]);
    expect(getItemSlots(withPaper)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });

  it('says which slot’s key would do something: the one that holds an item and is not in its hand, and none while the stick man is struck down', () => {
    const emptyHanded = createSimOnLevel(1);
    expect([1, 2].map((slot) => canSelectItemSlot(emptyHanded, slot))).toEqual([false, false]);
    const withPaper = createSimOnLevel(1);
    giveItem(withPaper, PAPER_ITEM_ID);
    expect([1, 2].map((slot) => canSelectItemSlot(withPaper, slot))).toEqual([false, false]);

    const sim = createSimHoldingAirplaneAndSpear();
    expect([0, 1, 2, 3].map((slot) => canSelectItemSlot(sim, slot))).toEqual([
      false,
      true,
      false,
      false,
    ]);
    sim.step([SELECT_SLOT_1]);
    expect([1, 2].map((slot) => canSelectItemSlot(sim, slot))).toEqual([false, true]);
    strikePlayerWith(sim, {
      start: { x: -100, y: -1 },
      end: { x: 100, y: -1 },
      thickness: 1,
      direction: 1,
    });
    expect([1, 2].map((slot) => canSelectItemSlot(sim, slot))).toEqual([false, false]);
    sim.step([SELECT_SLOT_2]);
    expect(getSelectedItem(sim)).toBe(AIRPLANE_ITEM_ID);
  });

  it.each([0, -1, 1.5, ITEM_SLOT_COUNT + 1, Number.NaN, Infinity, '1', null, undefined, {}, [1]])(
    'ignores a select for slot %j',
    (slot) => {
      const sim = createSimHoldingAirplaneAndSpear();
      const before = sim.takeSnapshot().slices;
      sim.step([{ type: 'inventory/select', slot } as unknown as Command]);
      expect(sim.takeSnapshot().slices).toEqual(before);
    },
  );

  it('keeps what the stick man holds and what is selected when a level restarts and when the next one starts', () => {
    const sim = createSimHoldingAirplaneAndSpear();
    const held = getItemSlots(sim);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)).toEqual(held);
    sim.startLevel(2);
    expect(getItemSlots(sim)).toEqual(held);
  });

  it('is in the snapshot: a restored sim holds the same', () => {
    const sim = createSimHoldingAirplaneAndSpear();
    sim.step([SELECT_SLOT_1]);
    const restored = new Sim({ features, snapshot: sim.takeSnapshot() });
    expect(getItemSlots(restored)).toEqual(getItemSlots(sim));
  });
});

describe('using up the item in its hand', () => {
  it('turns it into another in the same slot, still in its hand', () => {
    const sim = createSimOnLevel(1);
    giveItem(sim, AIRPLANE_ITEM_ID);
    giveItem(sim, PAPER_ITEM_ID);
    expect(replaceSelectedItem(sim, SPEAR_ITEM_ID)).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: true },
    ]);
  });

  it('leaves the other item in its hand when the slot is emptied, and no slot selected when it holds nothing more', () => {
    const sim = createSimHoldingAirplaneAndSpear();
    sim.step([SELECT_SLOT_1]);
    expect(replaceSelectedItem(sim, null)).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: true },
    ]);
    expect(replaceSelectedItem(sim, null)).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });

  it('changes nothing with no item in its hand, for something that is not an item, or for an item the other slot holds', () => {
    const emptyHanded = createSimOnLevel(1);
    expect(replaceSelectedItem(emptyHanded, PAPER_ITEM_ID)).toBe(false);
    expect(replaceSelectedItem(emptyHanded, null)).toBe(false);

    const sim = createSimHoldingAirplaneAndSpear();
    const before = hashSnapshot(sim.takeSnapshot());
    expect(replaceSelectedItem(sim, 0)).toBe(false);
    expect(replaceSelectedItem(sim, AIRPLANE_ITEM_ID)).toBe(false);
    expect(hashSnapshot(sim.takeSnapshot())).toBe(before);
  });
});

// ---- Helpers ----

const SELECT_SLOT_1: Command = { type: 'inventory/select', slot: 1 };
const SELECT_SLOT_2: Command = { type: 'inventory/select', slot: 2 };

function createSimOnLevel(level: number): Sim {
  return new Sim({ features, start: { seed: 1, level } });
}

/** The airplane in slot 1 and the spear in slot 2, the spear in its hand. */
function createSimHoldingAirplaneAndSpear(): Sim {
  const sim = createSimOnLevel(1);
  giveItem(sim, AIRPLANE_ITEM_ID);
  giveItem(sim, SPEAR_ITEM_ID);
  return sim;
}
