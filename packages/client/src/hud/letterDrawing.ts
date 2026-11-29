import {
  AIRPLANE_ITEM_ID,
  PAPER_AIRPLANE_RECIPE_ID,
  PAPER_ITEM_ID,
  SPEAR_ITEM_ID,
  SPEAR_RECIPE_ID,
} from '@stickworld/sim';
import type { Stroke, StrokePoint } from '../render/strokes';
import { buildStrokesIn, getItemDrawing, type UnitPath } from './itemDrawings';
import type { Rectangle } from './itemSlots';

/**
 * The drawing on a letter: the sheet of paper becoming what the letter teaches, over and over
 * while the stick man reads. Three drawings (the sheet, half made, made) with the pencil's lines
 * moving from one to the next. The sheet and what is made are the drawings the item slots use, so
 * what the letter shows is what will be in the slot. View detail only: which recipe it is of and
 * how long the stick man has read are the sim's.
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
  const drawings = RECIPE_DRAWINGS[recipeDefId];
  if (drawings === undefined) {
    return [];
  }
  const stage = getDrawingStage(readFor);
  const start = drawings[Math.floor(stage)]!;
  const end = drawings[Math.ceil(stage)]!;
  const share = stage - Math.floor(stage);
  // A drawing that is held is the drawing itself, corners and all; between two, every line is on
  // its way from one to the other.
  return buildStrokesIn(box, share === 0 ? start : buildDrawingBetween(start, end, share));
}

/**
 * Which drawing is shown `readFor` seconds in: 0 is the sheet, 1 half made, 2 made, and a number
 * between two of them is that far from one to the next. The same number for as long as a drawing
 * is held, so what is drawn from it need not be drawn again.
 */
export function getDrawingStage(readFor: number): number {
  const seconds = Math.max(0, readFor) % LOOP_SECONDS;
  let stageStart = 0;
  for (let stage = 0; stage < LOOP.holdSeconds.length; stage += 1) {
    const holdEnd = stageStart + LOOP.holdSeconds[stage]!;
    if (seconds < holdEnd) {
      return stage;
    }
    const isLastStage = stage === LOOP.holdSeconds.length - 1;
    if (isLastStage) {
      break;
    }
    if (seconds < holdEnd + LOOP.changeSeconds) {
      return stage + getEased((seconds - holdEnd) / LOOP.changeSeconds);
    }
    stageStart = holdEnd + LOOP.changeSeconds;
  }
  return LOOP.holdSeconds.length - 1;
}

// ---- Helpers ----

/** How the drawing loops, in seconds. */
const LOOP = {
  /** How long each of the three drawings is held: the sheet, half made, made. */
  holdSeconds: [0.7, 0.3, 1.3],
  /** How long the lines take from one drawing to the next. */
  changeSeconds: 0.45,
  /** How many points a line has while it is on its way. */
  pointsPerLine: 24,
} as const;

const LOOP_SECONDS =
  LOOP.holdSeconds.reduce((sum, seconds) => sum + seconds, 0) +
  (LOOP.holdSeconds.length - 1) * LOOP.changeSeconds;

/**
 * For each recipe, by its def id: the sheet it is made from, the sheet half made, and what is made.
 * The half made ones are drawn here; the other two are the items' own drawings.
 */
const RECIPE_DRAWINGS: Readonly<Record<number, readonly (readonly UnitPath[])[]>> = {
  [PAPER_AIRPLANE_RECIPE_ID]: [
    getItemDrawing(PAPER_ITEM_ID),
    // The sheet with two corners folded in to its middle: a point, on the side the nose will be.
    [
      [
        { x: 0.84, y: 0.5 },
        { x: 0.56, y: 0.22 },
        { x: 0.18, y: 0.24 },
        { x: 0.2, y: 0.78 },
        { x: 0.58, y: 0.78 },
        { x: 0.84, y: 0.5 },
      ],
      [
        { x: 0.56, y: 0.22 },
        { x: 0.44, y: 0.5 },
        { x: 0.58, y: 0.78 },
      ],
    ],
    getItemDrawing(AIRPLANE_ITEM_ID),
  ],
  [SPEAR_RECIPE_ID]: [
    getItemDrawing(PAPER_ITEM_ID),
    // The sheet rolled loosely from corner to corner: a tube, with the edge of the sheet along it.
    [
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
    getItemDrawing(SPEAR_ITEM_ID),
  ],
};

/**
 * The drawing that is `share` (0 to 1) of the way from `start` to `end`: each line of one moves to
 * the line of the other with the same number, and a line with none to go to or come from shrinks
 * to a point of its partner or grows out of one.
 */
function buildDrawingBetween(
  start: readonly UnitPath[],
  end: readonly UnitPath[],
  share: number,
): UnitPath[] {
  return Array.from({ length: Math.max(start.length, end.length) }, (_, index) => {
    const startPath = start[index] ?? end[index]!.slice(0, 1);
    const endPath = end[index] ?? start[index]!.slice(-1);
    const startPoints = getPointsAlong(startPath, LOOP.pointsPerLine);
    const endPoints = getPointsAlong(endPath, LOOP.pointsPerLine);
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

/** Slow at both ends, as a hand moves: 0 to 1 for 0 to 1. */
function getEased(share: number): number {
  return share * share * (3 - 2 * share);
}

export const __testing__ = { LOOP, LOOP_SECONDS, RECIPE_DRAWINGS };
