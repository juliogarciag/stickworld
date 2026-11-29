import { describe, expect, it } from 'vitest';
import type { Command } from '../../core/commands';
import { Sim } from '../../core/sim';
import { hashSnapshot } from '../../core/snapshot';
import { getDef } from '../../content/defs';
import { AIRPLANE_DEF_ID } from '../airplane/defs';
import { ITEM_SLOT_COUNT, PAPER_ITEM_ID, SPEAR_ITEM_ID, isItemDefId, itemDefs } from './defs';
import { giveItem, giveOneMoreItem } from './give';
import { getItemInHand, replaceSelectedItem } from './held';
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
    giveItem(sim, SPEAR_ITEM_ID);
    expect(giveItem(sim, PAPER_ITEM_ID)).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ]);
  });

  it('holds only the paper and the spear: there are as many items as slots', () => {
    expect(itemDefs.map((def) => def.id)).toEqual([PAPER_ITEM_ID, SPEAR_ITEM_ID]);
    expect(itemDefs).toHaveLength(ITEM_SLOT_COUNT);
    expect(NOT_ITEM_IDS.map((defId) => isItemDefId(defId))).toEqual(NOT_ITEM_IDS.map(() => false));
  });

  it('always has an empty slot for an item the stick man does not hold: whatever it holds, the one it does not is given', () => {
    const itemIds = itemDefs.map((def) => def.id);
    // Every set of items the stick man can hold, as a list of whether it holds each.
    const combinations = [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ];
    for (const combination of combinations) {
      const heldIds = itemIds.filter((_, index) => combination[index]);
      for (const notHeldId of itemIds.filter((itemId) => !heldIds.includes(itemId))) {
        const sim = createSimOnLevel(1);
        heldIds.forEach((itemId) => giveItem(sim, itemId));
        expect(giveItem(sim, notHeldId)).toBe(true);
        expect(getItemInHand(sim)).toBe(notHeldId);
        const heldNow = getItemSlots(sim).flatMap((itemSlot) => itemSlot.itemDefId ?? []);
        expect(heldNow).toEqual([...heldIds, notHeldId]);
      }
    }
  });

  // 600 is the airplane's def, which is not an item, and 201 the id it had as one, retired.
  it.each([AIRPLANE_DEF_ID, 201, 987654, 0, -1, Number.NaN])(
    "gives nothing for %j, which is not an item's id: nothing changes, with its slots empty or full",
    (defId) => {
      for (const sim of [createSimOnLevel(1), createSimHoldingPaperAndSpear()]) {
        const before = hashSnapshot(sim.takeSnapshot());
        expect(giveItem(sim, defId)).toBe(false);
        expect(hashSnapshot(sim.takeSnapshot())).toBe(before);
      }
    },
  );

  it('does not give an item the stick man already holds a second time: it holds it once, still', () => {
    const sim = createSimOnLevel(1);
    giveItem(sim, PAPER_ITEM_ID);
    const before = hashSnapshot(sim.takeSnapshot());
    expect(giveItem(sim, PAPER_ITEM_ID)).toBe(true);
    expect(hashSnapshot(sim.takeSnapshot())).toBe(before);
  });

  it('takes an item it holds already in its hand when that item is given again', () => {
    const sim = createSimHoldingPaperAndSpear();
    expect(getItemInHand(sim)).toBe(SPEAR_ITEM_ID);
    expect(giveItem(sim, PAPER_ITEM_ID)).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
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
    const sim = createSimHoldingPaperAndSpear();
    sim.step([SELECT_SLOT_1]);
    expect(getItemInHand(sim)).toBe(PAPER_ITEM_ID);
    sim.step();
    expect(getItemInHand(sim)).toBe(PAPER_ITEM_ID);
    sim.step([SELECT_SLOT_1]);
    expect(getItemInHand(sim)).toBe(PAPER_ITEM_ID);
    sim.step([SELECT_SLOT_2]);
    expect(getItemInHand(sim)).toBe(SPEAR_ITEM_ID);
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

    const sim = createSimHoldingPaperAndSpear();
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
    expect(getItemInHand(sim)).toBe(PAPER_ITEM_ID);
  });

  it.each([0, -1, 1.5, ITEM_SLOT_COUNT + 1, Number.NaN, Infinity, '1', null, undefined, {}, [1]])(
    'ignores a select for slot %j',
    (slot) => {
      const sim = createSimHoldingPaperAndSpear();
      const before = sim.takeSnapshot().slices;
      sim.step([{ type: 'inventory/select', slot } as unknown as Command]);
      expect(sim.takeSnapshot().slices).toEqual(before);
    },
  );

  it('keeps what the stick man holds and what is selected when a level restarts and when the next one starts', () => {
    const sim = createSimHoldingPaperAndSpear();
    const held = getItemSlots(sim);
    sim.startLevel(sim.level);
    expect(getItemSlots(sim)).toEqual(held);
    sim.startLevel(2);
    expect(getItemSlots(sim)).toEqual(held);
  });

  it('is in the snapshot: a restored sim holds the same', () => {
    const sim = createSimHoldingPaperAndSpear();
    sim.step([SELECT_SLOT_1]);
    const restored = new Sim({ features, snapshot: sim.takeSnapshot() });
    expect(getItemSlots(restored)).toEqual(getItemSlots(sim));
  });
});

describe('giving one more of an item', () => {
  it('puts a second sheet beside the first, in a slot of its own and in its hand, and says which slot', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 1 } });
    expect(giveOneMoreItem(sim, PAPER_ITEM_ID)).toBe(1);
    expect(giveOneMoreItem(sim, PAPER_ITEM_ID)).toBe(2);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ]);
    expect(getItemArrivals(sim).map((arrival) => arrival.slot)).toEqual([1, 2]);
  });

  it('gives nothing, and changes nothing, with every slot taken or for an id that is not an item’s', () => {
    const full = new Sim({ features, start: { seed: 1, level: 1 } });
    giveItem(full, SPEAR_ITEM_ID);
    giveItem(full, PAPER_ITEM_ID);
    const hashWhenFull = hashSnapshot(full.takeSnapshot());
    expect(giveOneMoreItem(full, PAPER_ITEM_ID)).toBeNull();
    expect(hashSnapshot(full.takeSnapshot())).toBe(hashWhenFull);

    const empty = new Sim({ features, start: { seed: 1, level: 1 } });
    const hashWhenEmpty = hashSnapshot(empty.takeSnapshot());
    for (const invalidId of [AIRPLANE_DEF_ID, 201, 987654, 0, -1, NaN]) {
      expect(giveOneMoreItem(empty, invalidId)).toBeNull();
    }
    expect(hashSnapshot(empty.takeSnapshot())).toBe(hashWhenEmpty);
  });

  it('leaves `giveItem` as it was: that one still gives no item twice', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 1 } });
    giveItem(sim, PAPER_ITEM_ID);
    expect(giveItem(sim, PAPER_ITEM_ID)).toBe(true);
    expect(getItemSlots(sim).map((itemSlot) => itemSlot.itemDefId)).toEqual([PAPER_ITEM_ID, null]);
  });
});

describe('using up the item in its hand', () => {
  it('turns it into another in the same slot, still in its hand', () => {
    const sim = createSimOnLevel(1);
    giveItem(sim, PAPER_ITEM_ID);
    expect(replaceSelectedItem(sim, SPEAR_ITEM_ID)).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });

  it('leaves the other item in its hand when the slot is emptied, and no slot selected when it holds nothing more', () => {
    const sim = createSimHoldingPaperAndSpear();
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

    const sim = createSimHoldingPaperAndSpear();
    const before = hashSnapshot(sim.takeSnapshot());
    for (const defId of NOT_ITEM_IDS) {
      expect(replaceSelectedItem(sim, defId)).toBe(false);
    }
    expect(replaceSelectedItem(sim, PAPER_ITEM_ID)).toBe(false);
    expect(hashSnapshot(sim.takeSnapshot())).toBe(before);
  });
});

// ---- Helpers ----

const SELECT_SLOT_1: Command = { type: 'inventory/select', slot: 1 };
const SELECT_SLOT_2: Command = { type: 'inventory/select', slot: 2 };

/**
 * Ids that are not an item's: the airplane's def, which no slot holds, the id it had as an item in
 * a slot, which is retired, and ones nothing has.
 */
const NOT_ITEM_IDS = [AIRPLANE_DEF_ID, 201, 987654, 0];

function createSimOnLevel(level: number): Sim {
  return new Sim({ features, start: { seed: 1, level } });
}

/** The paper in slot 1 and the spear in slot 2, the spear in its hand. */
function createSimHoldingPaperAndSpear(): Sim {
  const sim = createSimOnLevel(1);
  giveItem(sim, PAPER_ITEM_ID);
  giveItem(sim, SPEAR_ITEM_ID);
  return sim;
}
