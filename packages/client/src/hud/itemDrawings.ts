import { AIRPLANE_ITEM_ID, PAPER_ITEM_ID, SPEAR_ITEM_ID } from '@stickworld/sim';
import type { Stroke, StrokePoint } from '../render/strokes';
import { PENCIL } from '../render/strokes/pencil';
import type { Rectangle } from './itemSlots';

/**
 * How each item is drawn small: in a slot, and on a letter, where the paper is drawn becoming what
 * the letter teaches. One drawing of each, so the paper on the letter is the paper in the slot.
 */

/**
 * The drawing of the item `itemDefId`, as paths in shares of the box it is drawn in. An item with
 * no drawing yet still shows that there is one: a cross.
 */
export function getItemDrawing(itemDefId: number): readonly UnitPath[] {
  return ITEM_DRAWINGS[itemDefId] ?? UNKNOWN_ITEM;
}

/** `paths` as pencil strokes in `box`. */
export function buildStrokesInBox(box: Rectangle, paths: readonly UnitPath[]): Stroke[] {
  return paths.map((path) => ({
    points: path.map((point) => getPointIn(box, point)),
    thickness: PENCIL.thickness,
  }));
}

/**
 * The part of the box that the drawing of the item `itemDefId` covers, as a rectangle in shares of
 * the box.
 */
export function measureItemDrawingBounds(itemDefId: number): Rectangle {
  const points = getItemDrawing(itemDefId).flat();
  const left = Math.min(...points.map((point) => point.x));
  const top = Math.min(...points.map((point) => point.y));
  return {
    x: left,
    y: top,
    width: Math.max(...points.map((point) => point.x)) - left,
    height: Math.max(...points.map((point) => point.y)) - top,
  };
}

// ---- Helpers ----

/**
 * A path in shares of a box: (0, 0) is its top left corner and (1, 1) its bottom right. A point may
 * lie outside.
 */
export type UnitPath = readonly StrokePoint[];

/** How each item looks, by its def id. */
const ITEM_DRAWINGS: Readonly<Record<number, readonly UnitPath[]>> = {
  // A sheet of paper, a little askew, with its top right corner folded over.
  [PAPER_ITEM_ID]: [
    [
      { x: 0.3, y: 0.2 },
      { x: 0.6, y: 0.17 },
      { x: 0.74, y: 0.3 },
      { x: 0.76, y: 0.8 },
      { x: 0.32, y: 0.83 },
      { x: 0.3, y: 0.2 },
    ],
    [
      { x: 0.6, y: 0.17 },
      { x: 0.61, y: 0.31 },
      { x: 0.74, y: 0.3 },
    ],
  ],
  // The paper airplane from the side: a dart, with the fold along its middle.
  [AIRPLANE_ITEM_ID]: [
    [
      { x: 0.84, y: 0.44 },
      { x: 0.16, y: 0.26 },
      { x: 0.26, y: 0.52 },
      { x: 0.38, y: 0.74 },
      { x: 0.84, y: 0.44 },
    ],
    [
      { x: 0.84, y: 0.44 },
      { x: 0.26, y: 0.52 },
    ],
  ],
  // The spear from corner to corner: a sheet rolled tight, wide at the lower end and coming to a
  // point, with the edge of the sheet winding round it.
  [SPEAR_ITEM_ID]: [
    [
      { x: 0.15, y: 0.75 },
      { x: 0.84, y: 0.16 },
      { x: 0.25, y: 0.85 },
      { x: 0.15, y: 0.75 },
    ],
    [
      { x: 0.27, y: 0.8 },
      { x: 0.36, y: 0.56 },
    ],
    [
      { x: 0.45, y: 0.61 },
      { x: 0.53, y: 0.42 },
    ],
  ],
};

/** For an item with no drawing yet: a cross. */
const UNKNOWN_ITEM: readonly UnitPath[] = [
  [
    { x: 0.3, y: 0.3 },
    { x: 0.7, y: 0.7 },
  ],
  [
    { x: 0.7, y: 0.3 },
    { x: 0.3, y: 0.7 },
  ],
];

function getPointIn(box: Rectangle, share: StrokePoint): StrokePoint {
  return { x: box.x + share.x * box.width, y: box.y + share.y * box.height };
}
