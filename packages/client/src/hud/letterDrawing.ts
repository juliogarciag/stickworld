import {
  AIRPLANE_ITEM_ID,
  PAPER_AIRPLANE_RECIPE_ID,
  PAPER_ITEM_ID,
  SPEAR_ITEM_ID,
  SPEAR_RECIPE_ID,
} from '@stickworld/sim';
import { getEased } from '../render/easing';
import type { Stroke, StrokePoint } from '../render/strokes';
import { buildStrokesInBox, getItemDrawing, type UnitPath } from './itemDrawings';
import type { Rectangle } from './itemSlots';

/**
 * The drawing on a letter: the sheet of paper becoming what the letter teaches, over and over
 * while the stick man reads, the way the paper is really made into it: the airplane is folded step
 * by step, corner by corner, and the spear is rolled. Each step is a drawing, and the pencil's
 * lines move from one to the next. The sheet it starts as and what it ends as are the drawings the
 * item slots use, so what the letter shows is what will be in the slot. View detail only: which
 * recipe it is of and how long the stick man has read are the sim's.
 */

/** True when there is a drawing for the recipe `recipeDefId`: a letter about another has none. */
export function hasRecipeDrawing(recipeDefId: number): boolean {
  return RECIPE_DRAWINGS[recipeDefId] !== undefined;
}

/**
 * The drawing of the recipe `recipeDefId` in `box`, as it is `readFor` seconds after the stick man
 * took up the letter. Nothing for a recipe with no drawing.
 */
export function buildRecipeDrawingStrokes(
  recipeDefId: number,
  readFor: number,
  box: Rectangle,
): Stroke[] {
  const steps = RECIPE_DRAWINGS[recipeDefId];
  if (steps === undefined) {
    return [];
  }
  const stage = getDrawingStage(recipeDefId, readFor);
  const start = steps[Math.floor(stage)]!.drawing;
  const end = steps[Math.ceil(stage)]!.drawing;
  const share = stage - Math.floor(stage);
  // A drawing that is held is the drawing itself, corners and all; between two, every line is on
  // its way from one to the other.
  return buildStrokesInBox(box, share === 0 ? start : buildDrawingBetween(start, end, share));
}

/**
 * Which step of the drawing of the recipe `recipeDefId` is shown `readFor` seconds in: 0 is the
 * sheet, the last one what is made, and a number between two steps is that far from one to the
 * next. The same number for as long as a step is held, so what is drawn from it need not be drawn
 * again. 0 for a recipe with no drawing.
 */
export function getDrawingStage(recipeDefId: number, readFor: number): number {
  const steps = RECIPE_DRAWINGS[recipeDefId];
  if (steps === undefined) {
    return 0;
  }
  const seconds = Math.max(0, readFor) % measureLoopSeconds(steps);
  let stepStart = 0;
  for (let step = 0; step < steps.length - 1; step += 1) {
    const holdEnd = stepStart + steps[step]!.holdSeconds;
    if (seconds < holdEnd) {
      return step;
    }
    if (seconds < holdEnd + CHANGE.seconds) {
      return step + getEased((seconds - holdEnd) / CHANGE.seconds);
    }
    stepStart = holdEnd + CHANGE.seconds;
  }
  return steps.length - 1;
}

// ---- Helpers ----

/** How the lines get from one step to the next. */
const CHANGE = {
  /** How long it takes, in seconds. */
  seconds: 0.45,
  /** How many points a line has on its way to one with other corners than its own. */
  pointsPerLine: 24,
} as const;

/** One step of a drawing: what is drawn, and for how long it stays before the next fold. */
interface DrawingStep {
  readonly drawing: readonly UnitPath[];
  readonly holdSeconds: number;
}

/** How long the sheet and what is made of it are looked at, and a step on the way, in seconds. */
const HOLD = { sheet: 0.6, step: 0.12, made: 1.3 } as const;

/**
 * The steps of folding the airplane, seen from above with its nose up: the same four lines in each
 * (the sheet's edge, the crease down its middle, and the edges of its two folded corners), so each
 * corner is seen going where it is folded to.
 */
const AIRPLANE_FOLDS: readonly (readonly UnitPath[])[] = [
  // The sheet, creased down its middle. Its two top corners are still where they were cut.
  [
    [
      { x: 0.3, y: 0.14 },
      { x: 0.7, y: 0.14 },
      { x: 0.7, y: 0.4 },
      { x: 0.7, y: 0.86 },
      { x: 0.3, y: 0.86 },
      { x: 0.3, y: 0.4 },
      { x: 0.3, y: 0.14 },
    ],
    [
      { x: 0.5, y: 0.14 },
      { x: 0.5, y: 0.86 },
    ],
    [
      { x: 0.3, y: 0.4 },
      { x: 0.3, y: 0.14 },
      { x: 0.5, y: 0.14 },
    ],
    [
      { x: 0.7, y: 0.4 },
      { x: 0.7, y: 0.14 },
      { x: 0.5, y: 0.14 },
    ],
  ],
  // Both top corners folded in to the crease: a point.
  [
    [
      { x: 0.5, y: 0.14 },
      { x: 0.5, y: 0.14 },
      { x: 0.7, y: 0.4 },
      { x: 0.7, y: 0.86 },
      { x: 0.3, y: 0.86 },
      { x: 0.3, y: 0.4 },
      { x: 0.5, y: 0.14 },
    ],
    [
      { x: 0.5, y: 0.14 },
      { x: 0.5, y: 0.86 },
    ],
    [
      { x: 0.3, y: 0.4 },
      { x: 0.5, y: 0.4 },
      { x: 0.5, y: 0.14 },
    ],
    [
      { x: 0.7, y: 0.4 },
      { x: 0.5, y: 0.4 },
      { x: 0.5, y: 0.14 },
    ],
  ],
  // The slanted edges folded in to the crease too: a dart.
  [
    [
      { x: 0.5, y: 0.14 },
      { x: 0.5, y: 0.14 },
      { x: 0.543, y: 0.4 },
      { x: 0.62, y: 0.86 },
      { x: 0.38, y: 0.86 },
      { x: 0.457, y: 0.4 },
      { x: 0.5, y: 0.14 },
    ],
    [
      { x: 0.5, y: 0.14 },
      { x: 0.5, y: 0.86 },
    ],
    [
      { x: 0.457, y: 0.4 },
      { x: 0.5, y: 0.6 },
      { x: 0.5, y: 0.14 },
    ],
    [
      { x: 0.543, y: 0.4 },
      { x: 0.5, y: 0.6 },
      { x: 0.5, y: 0.14 },
    ],
  ],
];

/** For each recipe, by its def id: the steps from the sheet it is made from to what is made. */
const RECIPE_DRAWINGS: Readonly<Record<number, readonly DrawingStep[]>> = {
  [PAPER_AIRPLANE_RECIPE_ID]: [
    { drawing: getItemDrawing(PAPER_ITEM_ID), holdSeconds: HOLD.sheet },
    ...AIRPLANE_FOLDS.map((drawing) => ({ drawing, holdSeconds: HOLD.step })),
    // Folded in half along the crease and seen from its side: the airplane.
    { drawing: getItemDrawing(AIRPLANE_ITEM_ID), holdSeconds: HOLD.made },
  ],
  [SPEAR_RECIPE_ID]: [
    { drawing: getItemDrawing(PAPER_ITEM_ID), holdSeconds: HOLD.sheet },
    {
      // The sheet rolled loosely from corner to corner: a tube, with the edge of the sheet along
      // it.
      drawing: [
        [
          { x: 0.14, y: 0.72 },
          { x: 0.74, y: 0.16 },
          { x: 0.86, y: 0.3 },
          { x: 0.28, y: 0.86 },
          { x: 0.14, y: 0.72 },
        ],
        [
          { x: 0.3, y: 0.82 },
          { x: 0.4, y: 0.52 },
        ],
        [
          { x: 0.5, y: 0.62 },
          { x: 0.6, y: 0.34 },
        ],
      ],
      holdSeconds: HOLD.step * 2,
    },
    { drawing: getItemDrawing(SPEAR_ITEM_ID), holdSeconds: HOLD.made },
  ],
};

/** How long one whole loop of `steps` takes, in seconds. */
function measureLoopSeconds(steps: readonly DrawingStep[]): number {
  return (
    steps.reduce((sum, step) => sum + step.holdSeconds, 0) + (steps.length - 1) * CHANGE.seconds
  );
}

/**
 * The drawing that is `share` (0 to 1) of the way from `start` to `end`: each line of one moves to
 * the line of the other with the same number, and a line with none to go to or come from shrinks
 * to a point of its partner or grows out of one. Two lines with as many corners move corner to
 * corner, which is a fold; otherwise every part of one goes to the part as far along the other.
 */
function buildDrawingBetween(
  start: readonly UnitPath[],
  end: readonly UnitPath[],
  share: number,
): UnitPath[] {
  return Array.from({ length: Math.max(start.length, end.length) }, (_, index) => {
    const startPath = start[index] ?? end[index]!.slice(0, 1);
    const endPath = end[index] ?? start[index]!.slice(-1);
    const hasSameCorners = startPath.length === endPath.length;
    const startPoints = hasSameCorners
      ? startPath
      : getPointsAlong(startPath, CHANGE.pointsPerLine);
    const endPoints = hasSameCorners ? endPath : getPointsAlong(endPath, CHANGE.pointsPerLine);
    return startPoints.map((point, pointIndex) => ({
      x: point.x + (endPoints[pointIndex]!.x - point.x) * share,
      y: point.y + (endPoints[pointIndex]!.y - point.y) * share,
    }));
  });
}

/** `count` points evenly spaced along `path`, its two ends included. */
function getPointsAlong(path: UnitPath, count: number): StrokePoint[] {
  const lengths = path.slice(1).map((point, index) => {
    const previous = path[index]!;
    return Math.hypot(point.x - previous.x, point.y - previous.y);
  });
  const whole = lengths.reduce((sum, length) => sum + length, 0);
  return Array.from({ length: count }, (_, index) => {
    let distanceLeft = (index / (count - 1)) * whole;
    for (let piece = 0; piece < lengths.length; piece += 1) {
      const length = lengths[piece]!;
      const isOnPiece = distanceLeft <= length && length > 0;
      if (isOnPiece) {
        const start = path[piece]!;
        const end = path[piece + 1]!;
        const share = distanceLeft / length;
        return { x: start.x + (end.x - start.x) * share, y: start.y + (end.y - start.y) * share };
      }
      distanceLeft -= length;
    }
    // A path of one point, or the rounding at the very end of one.
    return path[path.length - 1]!;
  });
}

export const __testing__ = { CHANGE, HOLD, RECIPE_DRAWINGS, measureLoopSeconds };
