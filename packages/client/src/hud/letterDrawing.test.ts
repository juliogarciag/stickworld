import {
  AIRPLANE_ITEM_ID,
  PAPER_AIRPLANE_RECIPE_ID,
  PAPER_ITEM_ID,
  SPEAR_ITEM_ID,
  SPEAR_RECIPE_ID,
} from '@stickworld/sim';
import { describe, expect, it } from 'vitest';
import { buildStrokesIn, getItemDrawing } from './itemDrawings';
import {
  __testing__,
  buildRecipeDrawingStrokes,
  getDrawingStage,
  hasRecipeDrawing,
} from './letterDrawing';

describe('the drawing on a letter', () => {
  it.each([
    ['the airplane', PAPER_AIRPLANE_RECIPE_ID, AIRPLANE_ITEM_ID],
    ['the spear', SPEAR_RECIPE_ID, SPEAR_ITEM_ID],
  ])(
    'starts as the paper of the item slots and ends as %s of the item slots',
    (_, recipeDefId, madeItemDefId) => {
      const { LOOP } = __testing__;
      expect(buildRecipeDrawingStrokes(recipeDefId, 0, BOX)).toEqual(
        buildStrokesIn(BOX, getItemDrawing(PAPER_ITEM_ID)),
      );
      const madeSeconds = __testing__.LOOP_SECONDS - LOOP.holdSeconds[2] / 2;
      expect(buildRecipeDrawingStrokes(recipeDefId, madeSeconds, BOX)).toEqual(
        buildStrokesIn(BOX, getItemDrawing(madeItemDefId)),
      );
    },
  );

  it.each([
    ['the airplane', PAPER_AIRPLANE_RECIPE_ID],
    ['the spear', SPEAR_RECIPE_ID],
  ])('moves every line of %s a little at a time, and stays in its square', (_, recipeDefId) => {
    const frame = 1 / 60;
    let previous = buildRecipeDrawingStrokes(recipeDefId, 0, BOX);
    for (let seconds = frame; seconds < __testing__.LOOP_SECONDS - frame; seconds += frame) {
      const now = buildRecipeDrawingStrokes(recipeDefId, seconds, BOX);
      for (const point of now.flatMap((stroke) => stroke.points)) {
        expect(point.x).toBeGreaterThanOrEqual(BOX.x);
        expect(point.x).toBeLessThanOrEqual(BOX.x + BOX.width);
        expect(point.y).toBeGreaterThanOrEqual(BOX.y);
        expect(point.y).toBeLessThanOrEqual(BOX.y + BOX.height);
      }
      const isSameShape =
        now.length === previous.length &&
        now.every((stroke, index) => stroke.points.length === previous[index]!.points.length);
      if (isSameShape) {
        // No line jumps: between two frames a point goes a small part of the square.
        now.forEach((stroke, strokeIndex) =>
          stroke.points.forEach((point, pointIndex) => {
            const before = previous[strokeIndex]!.points[pointIndex]!;
            expect(Math.hypot(point.x - before.x, point.y - before.y)).toBeLessThan(BOX.width / 8);
          }),
        );
      }
      previous = now;
    }
  });

  it('loops: the sheet, half made, made, each held for a while, and the sheet again', () => {
    const { LOOP, LOOP_SECONDS } = __testing__;
    expect(getDrawingStage(0)).toBe(0);
    expect(getDrawingStage(LOOP.holdSeconds[0] - 0.01)).toBe(0);
    const halfMadeFrom = LOOP.holdSeconds[0] + LOOP.changeSeconds;
    expect(getDrawingStage(halfMadeFrom - LOOP.changeSeconds / 2)).toBeCloseTo(0.5);
    expect(getDrawingStage(halfMadeFrom + 0.01)).toBe(1);
    const madeFrom = halfMadeFrom + LOOP.holdSeconds[1] + LOOP.changeSeconds;
    expect(getDrawingStage(madeFrom - LOOP.changeSeconds / 2)).toBeCloseTo(1.5);
    expect(getDrawingStage(madeFrom + 0.01)).toBe(2);
    expect(getDrawingStage(LOOP_SECONDS - 0.01)).toBe(2);
    expect(getDrawingStage(LOOP_SECONDS)).toBe(0);
    expect(getDrawingStage(3 * LOOP_SECONDS + madeFrom + 0.01)).toBe(2);
    // The stage only goes up within one loop.
    let previous = 0;
    for (let seconds = 0; seconds < LOOP_SECONDS; seconds += 1 / 60) {
      expect(getDrawingStage(seconds)).toBeGreaterThanOrEqual(previous);
      previous = getDrawingStage(seconds);
    }
  });

  it('has a drawing for each recipe a letter teaches, and none for one it does not know', () => {
    expect(hasRecipeDrawing(PAPER_AIRPLANE_RECIPE_ID)).toBe(true);
    expect(hasRecipeDrawing(SPEAR_RECIPE_ID)).toBe(true);
    expect(hasRecipeDrawing(987654)).toBe(false);
    expect(buildRecipeDrawingStrokes(987654, 1, BOX)).toEqual([]);
  });
});

// ---- Helpers ----

const BOX = { x: 100, y: 200, width: 200, height: 200 };
