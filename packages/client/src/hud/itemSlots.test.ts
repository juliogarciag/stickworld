import {
  createSim,
  getItemSlots,
  PAPER_ITEM_ID,
  SPEAR_ITEM_ID,
  type HeldItemView,
  type ItemSlot,
} from '@stickworld/sim';
import { describe, expect, it } from 'vitest';
import { ITEM_SLOT_KEY_NAMES } from '../input/itemSlotKeys';
import type { Stroke } from '../render/strokes';
import { buildItemSlotStrokes, getItemSlotBox, measureItemSlotsRoom } from './itemSlots';
import { buildLetterSheetStrokes } from './panels';

describe('buildItemSlotStrokes', () => {
  it('draws an empty slot as its box and nothing else: no number that could be read as a count', () => {
    const strokes = buildItemSlotStrokes({
      slots: [EMPTY_SLOT],
      seen: CAMERA_SEES,
      heldItem: EMPTY_HAND,
    });
    expect(strokes).toHaveLength(1);
    expect(strokes[0]).toMatchObject({ isClosed: true });
    expect(strokes[0]?.points).toHaveLength(4);
    const box = getItemSlotBox(1, 1, CAMERA_SEES);
    expect(Math.max(...getPoints(strokes).map((point) => point.y))).toBe(box.y + box.height);
  });

  it('draws the paper inside the box of the slot that holds it', () => {
    const empty = buildItemSlotStrokes({
      slots: [EMPTY_SLOT],
      seen: CAMERA_SEES,
      heldItem: EMPTY_HAND,
    });
    const withPaper = buildItemSlotStrokes({
      slots: [{ ...EMPTY_SLOT, itemDefId: PAPER_ITEM_ID }],
      seen: CAMERA_SEES,
      heldItem: EMPTY_HAND,
    });
    const paper = withPaper.slice(empty.length);
    expect(paper.length).toBeGreaterThan(0);
    const box = getItemSlotBox(1, 1, CAMERA_SEES);
    for (const point of getPoints(paper)) {
      expect(point.x).toBeGreaterThan(box.x);
      expect(point.x).toBeLessThan(box.x + box.width);
      expect(point.y).toBeGreaterThan(box.y);
      expect(point.y).toBeLessThan(box.y + box.height);
    }
  });

  it('draws the spear inside the box of the slot that holds it, with a drawing of its own that comes to a point', () => {
    const empty = buildItemSlotStrokes({
      slots: [EMPTY_SLOT],
      seen: CAMERA_SEES,
      heldItem: EMPTY_HAND,
    });
    const getItemStrokes = (itemDefId: number) =>
      buildItemSlotStrokes({
        slots: [{ ...EMPTY_SLOT, itemDefId }],
        seen: CAMERA_SEES,
        heldItem: EMPTY_HAND,
      }).slice(empty.length);
    const spear = getItemStrokes(SPEAR_ITEM_ID);
    expect(spear.length).toBeGreaterThan(0);
    expect(spear).not.toEqual(getItemStrokes(987654));
    expect(spear).not.toEqual(getItemStrokes(PAPER_ITEM_ID));
    const box = getItemSlotBox(1, 1, CAMERA_SEES);
    for (const point of getPoints(spear)) {
      expect(point.x).toBeGreaterThan(box.x);
      expect(point.x).toBeLessThan(box.x + box.width);
      expect(point.y).toBeGreaterThan(box.y);
      expect(point.y).toBeLessThan(box.y + box.height);
    }
  });

  it('shows an item it has no drawing for, so a held item never looks like an empty slot', () => {
    expect(
      buildItemSlotStrokes({
        slots: [{ ...EMPTY_SLOT, itemDefId: 987654 }],
        seen: CAMERA_SEES,
        heldItem: EMPTY_HAND,
      }).length,
    ).toBeGreaterThan(
      buildItemSlotStrokes({ slots: [EMPTY_SLOT], seen: CAMERA_SEES, heldItem: EMPTY_HAND }).length,
    );
  });

  it('draws a second, heavier box around the slot the hand of the stick man is on', () => {
    const unselected = buildItemSlotStrokes({
      slots: [EMPTY_SLOT],
      seen: CAMERA_SEES,
      heldItem: EMPTY_HAND,
    });
    const selected = buildItemSlotStrokes({
      slots: [{ ...EMPTY_SLOT, isSelected: true }],
      seen: CAMERA_SEES,
      heldItem: SLOT_1_IN_HAND,
    });
    expect(selected).toHaveLength(unselected.length + 1);
    const outer = selected[selected.length - 1]!;
    const box = getItemSlotBox(1, 1, CAMERA_SEES);
    expect(outer.isClosed).toBe(true);
    expect(outer.thickness).toBeGreaterThan(unselected[0]!.thickness);
    expect(Math.min(...outer.points.map((point) => point.x))).toBeLessThan(box.x);
    expect(Math.max(...outer.points.map((point) => point.x))).toBeGreaterThan(box.x + box.width);
  });

  it('draws the slots faint while they are put away, in the pale pencil, with no second box though one is still the selected one', () => {
    const slots = [
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ];
    const inHand = buildItemSlotStrokes({
      slots: slots,
      seen: CAMERA_SEES,
      heldItem: SLOT_1_IN_HAND,
    });
    const putAway = buildItemSlotStrokes({ slots: slots, seen: CAMERA_SEES, heldItem: PUT_AWAY });
    expect(inHand.every((stroke) => stroke.colour === undefined)).toBe(true);
    expect(putAway.every((stroke) => stroke.colour === 'pale')).toBe(true);
    // The same boxes and the same spear, without the second box, which is the heaviest line.
    expect(putAway).toHaveLength(inHand.length - 1);
    const heaviest = Math.max(...inHand.map((stroke) => stroke.thickness));
    expect(putAway.map((stroke) => stroke.points)).toEqual(
      inHand.filter((stroke) => stroke.thickness < heaviest).map((stroke) => stroke.points),
    );
  });

  it('keeps the slots in the top right corner of what the camera sees, wherever that is and however wide, side by side and in the order of their keys', () => {
    const moved = { ...CAMERA_SEES, x: 500, y: -300 };
    const first = getItemSlotBox(1, 2, moved);
    const second = getItemSlotBox(2, 2, moved);
    const measureFromRight = (
      box: { x: number; width: number },
      seen: typeof CAMERA_SEES,
    ): number => seen.x + seen.width - (box.x + box.width);
    expect(measureFromRight(second, moved)).toBe(
      measureFromRight(getItemSlotBox(2, 2, CAMERA_SEES), CAMERA_SEES),
    );
    expect(second.y - moved.y).toBe(getItemSlotBox(2, 2, CAMERA_SEES).y - CAMERA_SEES.y);
    expect(measureFromRight(second, moved)).toBeGreaterThan(0);
    expect(second.x).toBeGreaterThan(moved.x + moved.width * 0.9);
    expect(second.y).toBeGreaterThan(moved.y);
    // The first slot is to its left, clear of it: 1 then 2, as on the keyboard.
    expect(first.x + first.width).toBeLessThan(second.x);
    expect(first.y).toBe(second.y);
    // On a narrow view it is the same distance from the right side.
    const narrow = { ...CAMERA_SEES, width: 1200 };
    expect(measureFromRight(getItemSlotBox(2, 2, narrow), narrow)).toBe(
      measureFromRight(second, moved),
    );
  });

  it('draws the key it is given for a slot in a box under that slot, and none where it is given none', () => {
    const held: ItemSlot[] = [
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: false },
    ];
    const withoutKeys = buildItemSlotStrokes({
      slots: held,
      seen: CAMERA_SEES,
      heldItem: SLOT_1_IN_HAND,
    });
    expect(
      buildItemSlotStrokes({
        slots: held,
        seen: CAMERA_SEES,
        heldItem: SLOT_1_IN_HAND,
        keyNames: [undefined, undefined],
      }),
    ).toEqual(withoutKeys);
    const withKey = buildItemSlotStrokes({
      slots: held,
      seen: CAMERA_SEES,
      heldItem: SLOT_1_IN_HAND,
      keyNames: [undefined, '2'],
    });
    const keyStrokes = withKey.filter(
      (stroke) => !withoutKeys.some((other) => JSON.stringify(other) === JSON.stringify(stroke)),
    );
    // A box, and the 2 in it: under the second slot, within its width.
    expect(keyStrokes.length).toBeGreaterThan(1);
    expect(keyStrokes[0]).toMatchObject({ isClosed: true });
    const second = getItemSlotBox(2, 2, CAMERA_SEES);
    for (const point of getPoints(keyStrokes)) {
      expect(point.y).toBeGreaterThan(second.y + second.height);
      expect(point.x).toBeGreaterThanOrEqual(second.x);
      expect(point.x).toBeLessThanOrEqual(second.x + second.width);
    }
    // And under the first slot for the first slot's key.
    const first = getItemSlotBox(1, 2, CAMERA_SEES);
    const underFirst = getPoints(
      buildItemSlotStrokes({
        slots: held,
        seen: CAMERA_SEES,
        heldItem: SLOT_1_IN_HAND,
        keyNames: ['1', undefined],
      }),
    ).filter((point) => point.y > first.y + first.height + 12);
    expect(underFirst.length).toBeGreaterThan(0);
    expect(Math.max(...underFirst.map((point) => point.x))).toBeLessThanOrEqual(
      first.x + first.width,
    );
  });

  it('has a key for every slot the stick man has', () => {
    const sim = createSim({ level: 1 });
    expect(ITEM_SLOT_KEY_NAMES).toHaveLength(getItemSlots(sim).length);
  });

  it('is small and clear of the letter the stick man holds up, on the narrowest view the HUD has', () => {
    const narrow = { ...CAMERA_SEES, width: 1200 };
    const box = getItemSlotBox(1, 1, narrow);
    expect(box.width).toBeLessThan(80);
    const sheet = buildLetterSheetStrokes(
      {
        text: 'A sheet of paper can fly. Fold it into an airplane and carry it to the edge.',
        teaches: 'paper airplane',
      },
      narrow,
      measureItemSlotsRoom(2),
    );
    const rightOfSheet = Math.max(
      ...sheet.flatMap((stroke) => stroke.points).map((point) => point.x),
    );
    const slots = buildItemSlotStrokes({
      slots: [
        { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
        { slot: 2, itemDefId: SPEAR_ITEM_ID, isSelected: false },
      ],
      seen: narrow,
      heldItem: SLOT_1_IN_HAND,
      keyNames: ['1', '2'],
    });
    expect(Math.min(...getPoints(slots).map((point) => point.x))).toBeGreaterThan(rightOfSheet);
  });

  it('draws nothing when there are no slots', () => {
    expect(buildItemSlotStrokes({ slots: [], seen: CAMERA_SEES, heldItem: EMPTY_HAND })).toEqual(
      [],
    );
  });
});

// ---- Helpers ----

const CAMERA_SEES = { x: 0, y: 0, width: 1920, height: 1080 };
const EMPTY_SLOT: ItemSlot = { slot: 1, itemDefId: null, isSelected: false };
const EMPTY_HAND: HeldItemView = { slot: null, itemDefId: null, isPutAway: false };
const SLOT_1_IN_HAND: HeldItemView = { slot: 1, itemDefId: null, isPutAway: false };
const PUT_AWAY: HeldItemView = { slot: null, itemDefId: null, isPutAway: true };

function getPoints(strokes: readonly Stroke[]) {
  return strokes.flatMap((stroke) => stroke.points);
}
