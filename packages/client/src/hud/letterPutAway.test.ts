import {
  AIRPLANE_ITEM_ID,
  PAPER_AIRPLANE_RECIPE_ID,
  PAPER_ITEM_ID,
  type ItemSlot,
  type LetterPutAwayView,
} from '@stickworld/sim';
import { describe, expect, it } from 'vitest';
import type { Stroke } from '../render/strokes';
import { getItemSlotBox } from './itemSlots';
import {
  PUT_AWAY,
  buildLetterPutAwayStrokes,
  buildShownArrivals,
  findLeavingLetter,
} from './letterPutAway';
import { buildLetterSheetLayout } from './panels';

describe('the letter being put away', () => {
  it('starts as the sheet that was held up, with what was on it', () => {
    const [outline, ...onSheet] = buildStrokes(makePutAway(0));
    const { sheet, writing } = buildLetterSheetLayout(LETTER, CAMERA_SEES);
    expect(Math.abs(measureBox([outline!]).width - sheet.width)).toBeLessThan(ASKEW);
    expect(Math.abs(measureBox([outline!]).height - sheet.height)).toBeLessThan(ASKEW);
    expect(onSheet.length).toBeGreaterThan(writing.length);
  });

  it('is folded in half, bottom to top, and what was on it is gone by then', () => {
    const { sheet } = buildLetterSheetLayout(LETTER, CAMERA_SEES);
    const strokes = buildStrokes(makePutAway(PUT_AWAY.firstFoldEnd * PUT_AWAY.seconds));
    // The sheet and the edge of the half under it: nothing of what was written.
    expect(strokes).toHaveLength(2);
    const folded = measureBox(strokes);
    expect(Math.abs(folded.height - sheet.height / 2)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.width - sheet.width)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.top - sheet.y)).toBeLessThan(ASKEW);
  });

  it('is folded in half again, right to left', () => {
    const { sheet } = buildLetterSheetLayout(LETTER, CAMERA_SEES);
    const folded = measureBox(buildStrokes(makePutAway(PUT_AWAY.secondFoldEnd * PUT_AWAY.seconds)));
    expect(Math.abs(folded.height - sheet.height / 2)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.width - sheet.width / 2)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.left - sheet.x)).toBeLessThan(ASKEW);
  });

  it('flies to the slot that was given the paper, getting smaller all the way, and ends inside its box', () => {
    const slotBox = getItemSlotBox(1, CAMERA_SEES);
    const centreOfSlot = { x: slotBox.x + slotBox.width / 2, y: slotBox.y + slotBox.height / 2 };
    const measureAt = (progress: number) => {
      const box = measureBox(buildStrokes(makePutAway(progress * PUT_AWAY.seconds)));
      return {
        ...box,
        fromSlot: Math.hypot(
          box.left + box.width / 2 - centreOfSlot.x,
          box.top + box.height / 2 - centreOfSlot.y,
        ),
      };
    };
    let previous = measureAt(PUT_AWAY.secondFoldEnd);
    for (let progress = PUT_AWAY.secondFoldEnd + 0.05; progress < 1; progress += 0.05) {
      const now = measureAt(progress);
      expect(now.fromSlot).toBeLessThan(previous.fromSlot);
      expect(now.width).toBeLessThan(previous.width);
      previous = now;
    }
    const last = measureAt(0.999);
    expect(last.left).toBeGreaterThan(slotBox.x);
    expect(last.left + last.width).toBeLessThan(slotBox.x + slotBox.width);
    expect(last.top).toBeGreaterThan(slotBox.y);
    expect(last.top + last.height).toBeLessThan(slotBox.y + slotBox.height);
  });

  it('is on its way until it has landed, and no longer once the paper it became is no longer in its slot', () => {
    const paperInSlot: ItemSlot[] = [{ slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true }];
    const flying = makePutAway(PUT_AWAY.seconds - 0.01);
    expect(findLeavingLetter(flying, paperInSlot)).toBe(flying);
    expect(findLeavingLetter(makePutAway(PUT_AWAY.seconds), paperInSlot)).toBeNull();
    expect(findLeavingLetter(makePutAway(60), paperInSlot)).toBeNull();
    expect(findLeavingLetter(undefined, paperInSlot)).toBeNull();
    // The key that uses the paper was pressed while it flew: the airplane is in the slot.
    const airplaneInSlot = [{ ...paperInSlot[0]!, itemDefId: AIRPLANE_ITEM_ID }];
    expect(findLeavingLetter(flying, airplaneInSlot)).toBeNull();
    // A letter that gave nothing has no slot to wait for.
    const givingNothing = { ...flying, gave: null };
    expect(findLeavingLetter(givingNothing, airplaneInSlot)).toBe(givingNothing);
  });

  it('lands the paper in its slot when the sheet does: nothing of it is shown there before, and the ticks come after', () => {
    const flying = makePutAway(0.2);
    const arrival = { slot: 1, itemDefId: PAPER_ITEM_ID, arrivedFor: 0.2 };
    expect(buildShownArrivals([arrival], flying, flying)).toEqual([
      { slot: 1, landedFor: 0.2 - PUT_AWAY.seconds, isFlyingIn: true },
    ]);
    const landed = makePutAway(PUT_AWAY.seconds + 0.1);
    const [afterLanding] = buildShownArrivals([{ ...arrival, arrivedFor: 0.6 }], landed, null);
    expect(afterLanding!.isFlyingIn).toBe(false);
    expect(afterLanding!.landedFor).toBeCloseTo(0.1);
  });

  it('shows what was made of the paper at once when the key that uses it was pressed while the sheet flew', () => {
    const flying = makePutAway(0.2);
    const made = { slot: 1, itemDefId: AIRPLANE_ITEM_ID, arrivedFor: 0.2 };
    expect(buildShownArrivals([made], flying, null)).toEqual([
      { slot: 1, landedFor: 0.2 - PUT_AWAY.seconds, isFlyingIn: false },
    ]);
  });

  it('shows any other arrival the moment the sim has it, and none once its ticks are rubbed out', () => {
    const pickedUp = { slot: 1, itemDefId: PAPER_ITEM_ID, arrivedFor: 0.1 };
    expect(buildShownArrivals([pickedUp], undefined, null)).toEqual([
      { slot: 1, landedFor: 0.1, isFlyingIn: false },
    ]);
    // A letter put away long before, or one that gave nothing, does not hold it back.
    expect(buildShownArrivals([pickedUp], makePutAway(30), null)[0]!.landedFor).toBe(0.1);
    const givingNothing = { ...makePutAway(0.1), gave: null };
    expect(buildShownArrivals([pickedUp], givingNothing, givingNothing)[0]).toEqual({
      slot: 1,
      landedFor: 0.1,
      isFlyingIn: false,
    });
    expect(buildShownArrivals([{ ...pickedUp, arrivedFor: 30 }], undefined, null)).toEqual([]);
  });

  it('leaves with its drawing as it was when the stick man looked up from it', () => {
    const early = buildStrokes({ ...makePutAway(0), readFor: 0 });
    const late = buildStrokes({ ...makePutAway(0), readFor: 2.5 });
    expect(late).not.toEqual(early);
    expect(late[0]).toEqual(early[0]);
  });

  it('shows the edges it was folded to once it is folded: one, then two', () => {
    expect(buildStrokes(makePutAway(0.45 * PUT_AWAY.seconds))).toHaveLength(2);
    expect(buildStrokes(makePutAway(0.8 * PUT_AWAY.seconds))).toHaveLength(3);
  });

  it('takes about half a second', () => {
    expect(PUT_AWAY.seconds).toBeGreaterThanOrEqual(0.4);
    expect(PUT_AWAY.seconds).toBeLessThanOrEqual(0.6);
  });

  it('is folded the same and rubbed out where it is when it gave nothing: no flight', () => {
    const { sheet } = buildLetterSheetLayout(LETTER, CAMERA_SEES);
    const giving = makePutAway(0.2 * PUT_AWAY.seconds);
    expect(buildStrokes({ ...giving, gave: null })).toEqual(buildStrokes(giving));
    const measureLeftAt = (progress: number): number => {
      const left = buildStrokes({ ...makePutAway(progress * PUT_AWAY.seconds), gave: null });
      for (const point of left.flatMap((stroke) => stroke.points)) {
        // It stays where the folded sheet was.
        expect(point.x).toBeLessThan(sheet.x + sheet.width / 2 + ASKEW);
        expect(point.y).toBeLessThan(sheet.y + sheet.height / 2 + ASKEW);
      }
      return left.reduce((sum, stroke) => sum + measureLength(stroke), 0);
    };
    const whole = measureLeftAt(PUT_AWAY.secondFoldEnd);
    const halfGone = measureLeftAt((PUT_AWAY.secondFoldEnd + 1) / 2);
    expect(halfGone).toBeLessThan(whole * 0.6);
    expect(halfGone).toBeGreaterThan(whole * 0.4);
    expect(measureLeftAt(0.999)).toBeLessThan(whole * 0.05);
  });
});

// ---- Helpers ----

const CAMERA_SEES = { x: 40, y: -20, width: 1920, height: 1080 };
/** More than a sheet's outline is off a true rectangle, cut by hand as it is. */
const ASKEW = 12;
const LETTER = {
  words: {
    greeting: 'Dear stick man,',
    fact: 'Did you know paper can fly?',
    request: 'Fold me into one.',
    signOff: '— your letter',
  },
  recipeDefId: PAPER_AIRPLANE_RECIPE_ID,
};

/** The letter put away `putAwayFor` seconds ago, having become the paper in the first slot. */
function makePutAway(putAwayFor: number): LetterPutAwayView {
  return {
    defId: 300,
    ...LETTER,
    putAwayFor,
    readFor: 1,
    gave: { itemDefId: PAPER_ITEM_ID, slot: 1 },
  };
}

/** The strokes of `leaving` on its way to the first slot, or rubbed out when it gave nothing. */
function buildStrokes(leaving: LetterPutAwayView): Stroke[] {
  const slotBox = leaving.gave ? getItemSlotBox(leaving.gave.slot, CAMERA_SEES) : null;
  return buildLetterPutAwayStrokes(leaving, slotBox, CAMERA_SEES);
}

function measureBox(strokes: readonly Stroke[]) {
  const points = strokes.flatMap((stroke) => stroke.points);
  const left = Math.min(...points.map((point) => point.x));
  const top = Math.min(...points.map((point) => point.y));
  return {
    left,
    top,
    width: Math.max(...points.map((point) => point.x)) - left,
    height: Math.max(...points.map((point) => point.y)) - top,
  };
}

/** How long the line of `stroke` is as it is given: an outline partly rubbed out is not closed. */
function measureLength(stroke: Stroke): number {
  let length = 0;
  for (let index = 1; index < stroke.points.length; index += 1) {
    length += Math.hypot(
      stroke.points[index]!.x - stroke.points[index - 1]!.x,
      stroke.points[index]!.y - stroke.points[index - 1]!.y,
    );
  }
  return length;
}
