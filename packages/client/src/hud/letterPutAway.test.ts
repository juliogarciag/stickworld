import { PAPER_AIRPLANE_RECIPE_ID, PAPER_ITEM_ID } from '@stickworld/sim';
import { describe, expect, it } from 'vitest';
import type { Stroke } from '../render/strokes';
import { getItemSlotBox } from './itemSlots';
import {
  PUT_AWAY,
  buildLetterPutAwayStrokes,
  isLetterLeaving,
  type LetterPutAway,
} from './letterPutAway';
import { getLetterSheetLayout, type LetterHeldUp } from './panels';

describe('the letter being put away', () => {
  it('starts as the sheet that was held up, with what was on it', () => {
    const [outline, ...onSheet] = buildLetterPutAwayStrokes(makePutAway(0), CAMERA_SEES);
    const { sheet, writing } = getLetterSheetLayout(LETTER, CAMERA_SEES);
    expect(Math.abs(measureBox([outline!]).width - sheet.width)).toBeLessThan(ASKEW);
    expect(Math.abs(measureBox([outline!]).height - sheet.height)).toBeLessThan(ASKEW);
    expect(onSheet.length).toBeGreaterThan(writing.length);
  });

  it('is folded in half, bottom to top, and what was on it is gone by then', () => {
    const { sheet } = getLetterSheetLayout(LETTER, CAMERA_SEES);
    const strokes = buildLetterPutAwayStrokes(
      makePutAway(PUT_AWAY.firstFoldEnd * PUT_AWAY.seconds),
      CAMERA_SEES,
    );
    expect(strokes).toHaveLength(1);
    const folded = measureBox(strokes);
    expect(Math.abs(folded.height - sheet.height / 2)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.width - sheet.width)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.top - sheet.y)).toBeLessThan(ASKEW);
  });

  it('is folded in half again, right to left', () => {
    const { sheet } = getLetterSheetLayout(LETTER, CAMERA_SEES);
    const folded = measureBox(
      buildLetterPutAwayStrokes(
        makePutAway(PUT_AWAY.secondFoldEnd * PUT_AWAY.seconds),
        CAMERA_SEES,
      ),
    );
    expect(Math.abs(folded.height - sheet.height / 2)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.width - sheet.width / 2)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.left - sheet.x)).toBeLessThan(ASKEW);
  });

  it('flies to the slot that was given the paper, getting smaller all the way, and ends inside its box', () => {
    const slotBox = getItemSlotBox(1, CAMERA_SEES);
    const centreOfSlot = { x: slotBox.x + slotBox.width / 2, y: slotBox.y + slotBox.height / 2 };
    const measureAt = (progress: number) => {
      const box = measureBox(
        buildLetterPutAwayStrokes(makePutAway(progress * PUT_AWAY.seconds), CAMERA_SEES),
      );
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

  it('is gone once it has landed: the slot shows the paper from then on', () => {
    expect(buildLetterPutAwayStrokes(makePutAway(PUT_AWAY.seconds), CAMERA_SEES)).toEqual([]);
    expect(buildLetterPutAwayStrokes(makePutAway(60), CAMERA_SEES)).toEqual([]);
    expect(isLetterLeaving(PUT_AWAY.seconds - 0.01)).toBe(true);
    expect(isLetterLeaving(PUT_AWAY.seconds)).toBe(false);
  });

  it('takes about half a second', () => {
    expect(PUT_AWAY.seconds).toBeGreaterThanOrEqual(0.4);
    expect(PUT_AWAY.seconds).toBeLessThanOrEqual(0.6);
  });

  it('is folded the same and rubbed out where it is when it gave nothing: no flight', () => {
    const { sheet } = getLetterSheetLayout(LETTER, CAMERA_SEES);
    const giving = makePutAway(0.2 * PUT_AWAY.seconds);
    expect(buildLetterPutAwayStrokes({ ...giving, gave: null }, CAMERA_SEES)).toEqual(
      buildLetterPutAwayStrokes(giving, CAMERA_SEES),
    );
    const measureLeftAt = (progress: number): number => {
      const [outline] = buildLetterPutAwayStrokes(
        { ...makePutAway(progress * PUT_AWAY.seconds), gave: null },
        CAMERA_SEES,
      );
      for (const point of outline!.points) {
        // It stays where the folded sheet was.
        expect(point.x).toBeLessThan(sheet.x + sheet.width / 2 + 10);
        expect(point.y).toBeLessThan(sheet.y + sheet.height / 2 + 10);
      }
      return measureLength(outline!);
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
const LETTER: LetterHeldUp = {
  words: {
    greeting: 'Dear stick man,',
    fact: 'Did you know paper can fly?',
    request: 'Fold me into one.',
    signOff: '— your letter',
  },
  recipeDefId: PAPER_AIRPLANE_RECIPE_ID,
};

/** The letter put away `putAwayFor` seconds ago, having become the paper in the first slot. */
function makePutAway(putAwayFor: number): LetterPutAway {
  return {
    letter: LETTER,
    putAwayFor,
    gave: { itemDefId: PAPER_ITEM_ID, slotBox: getItemSlotBox(1, CAMERA_SEES) },
  };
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
