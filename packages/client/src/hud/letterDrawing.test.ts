import {
  AIRPLANE_ITEM_ID,
  PAPER_AIRPLANE_RECIPE_ID,
  PAPER_ITEM_ID,
  SPEAR_ITEM_ID,
  SPEAR_RECIPE_ID,
} from '@stickworld/sim';
import { describe, expect, it } from 'vitest';
import { buildStrokesInBox, getItemDrawing } from './itemDrawings';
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
      expect(buildRecipeDrawingStrokes(recipeDefId, 0, BOX)).toEqual(
        buildStrokesInBox(BOX, getItemDrawing(PAPER_ITEM_ID)),
      );
      const madeSeconds = measureLoop(recipeDefId) - __testing__.HOLD.made / 2;
      expect(buildRecipeDrawingStrokes(recipeDefId, madeSeconds, BOX)).toEqual(
        buildStrokesInBox(BOX, getItemDrawing(madeItemDefId)),
      );
    },
  );

  it.each([
    ['the airplane', PAPER_AIRPLANE_RECIPE_ID],
    ['the spear', SPEAR_RECIPE_ID],
  ])('moves every line of %s a little at a time, and stays in its square', (_, recipeDefId) => {
    const frame = 1 / 60;
    let previous = buildRecipeDrawingStrokes(recipeDefId, 0, BOX);
    for (let seconds = frame; seconds < measureLoop(recipeDefId) - frame; seconds += frame) {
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
            expect(Math.hypot(point.x - before.x, point.y - before.y)).toBeLessThan(BOX.width / 6);
          }),
        );
      }
      previous = now;
    }
  });

  it.each([
    ['the airplane', PAPER_AIRPLANE_RECIPE_ID],
    ['the spear', SPEAR_RECIPE_ID],
  ])('loops %s: the sheet, each step of making it, what is made, and the sheet again', (_, id) => {
    const { CHANGE, HOLD, RECIPE_DRAWINGS } = __testing__;
    const lastStep = RECIPE_DRAWINGS[id]!.length - 1;
    const loopSeconds = measureLoop(id);
    expect(getDrawingStage(id, 0)).toBe(0);
    expect(getDrawingStage(id, HOLD.sheet - 0.01)).toBe(0);
    expect(getDrawingStage(id, HOLD.sheet + CHANGE.seconds / 2)).toBeCloseTo(0.5);
    expect(getDrawingStage(id, HOLD.sheet + CHANGE.seconds + 0.01)).toBe(1);
    expect(getDrawingStage(id, loopSeconds - HOLD.made + 0.01)).toBe(lastStep);
    expect(getDrawingStage(id, loopSeconds - 0.01)).toBe(lastStep);
    expect(getDrawingStage(id, loopSeconds)).toBe(0);
    expect(getDrawingStage(id, 3 * loopSeconds - 0.01)).toBe(lastStep);
    // The step only goes up within one loop, and every step is held for a moment.
    let previous = 0;
    const held = new Set<number>();
    for (let seconds = 0; seconds < loopSeconds; seconds += 1 / 60) {
      const stage = getDrawingStage(id, seconds);
      expect(stage).toBeGreaterThanOrEqual(previous);
      if (Number.isInteger(stage)) {
        held.add(stage);
      }
      previous = stage;
    }
    expect(held.size).toBe(lastStep + 1);
  });

  it('folds the airplane as paper is folded: every step on the way has the same lines, so each corner goes where it is folded to', () => {
    const steps = __testing__.RECIPE_DRAWINGS[PAPER_AIRPLANE_RECIPE_ID]!;
    expect(steps.length).toBeGreaterThanOrEqual(5);
    const folds = steps.slice(1, -1).map((step) => step.drawing);
    for (const fold of folds) {
      expect(fold.map((line) => line.length)).toEqual(folds[0]!.map((line) => line.length));
    }
    // From the creased sheet to the first fold only its two top corners move: to the crease.
    const [sheet, cornersIn] = folds as [(typeof folds)[0], (typeof folds)[0]];
    const moved = sheet[0]!.filter(
      (corner, index) =>
        corner.x !== cornersIn[0]![index]!.x || corner.y !== cornersIn[0]![index]!.y,
    );
    expect(moved.every((corner) => corner.y === Math.min(...sheet[0]!.map((each) => each.y)))).toBe(
      true,
    );
    const creaseX = sheet[1]![0]!.x;
    expect(cornersIn[0]![0]!.x).toBe(creaseX);
    expect(cornersIn[0]![1]!.x).toBe(creaseX);
  });

  it('has a drawing for each recipe a letter teaches, and none for one it does not know', () => {
    expect(hasRecipeDrawing(PAPER_AIRPLANE_RECIPE_ID)).toBe(true);
    expect(hasRecipeDrawing(SPEAR_RECIPE_ID)).toBe(true);
    expect(hasRecipeDrawing(987654)).toBe(false);
    expect(buildRecipeDrawingStrokes(987654, 1, BOX)).toEqual([]);
  });
});

// ---- Helpers ----

/** How long one loop of the drawing of the recipe `recipeDefId` takes, in seconds. */
function measureLoop(recipeDefId: number): number {
  return __testing__.measureLoopSeconds(__testing__.RECIPE_DRAWINGS[recipeDefId]!);
}

const BOX = { x: 100, y: 200, width: 200, height: 200 };
