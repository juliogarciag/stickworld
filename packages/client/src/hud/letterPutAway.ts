import type { ItemArrival, ItemSlot, LetterPutAwayView } from '@stickworld/sim';
import { getEased } from '../render/easing';
import type { Stroke, StrokePoint } from '../render/strokes';
import { getRubbedOutSoFar } from '../render/strokes/partly';
import { PENCIL } from '../render/strokes/pencil';
import { measureItemDrawingBounds } from './itemDrawings';
import { isArrivalShown, type Rectangle, type ShownArrival } from './itemSlots';
import { buildRecipeDrawingStrokes } from './letterDrawing';
import { buildLetterSheetLayout, buildSheetOutline } from './panels';

/**
 * The letter being put away, in one motion: the bottom half of the sheet is folded up over the top
 * half, the right half of that over the left, and what is left flies to the item slot that was
 * given the paper it is, where it lands as that item's drawing. A letter that gave nothing is
 * folded the same and rubbed out where it is. It is folded, not rolled: rolling is what one of the
 * letters teaches.
 *
 * A fold is seen as a fold: the half that is folded is a flap that turns about the crease, shorter
 * as it stands up and wider as it comes towards the eye, with what was written on it, and once it
 * is over it lies on the other half and covers it. So the letter is two pieces of paper, each with
 * its lines: the part that lies still, and over it the flap.
 *
 * View detail only, like the page turn: the sim gave the paper on the tick the letter was put away,
 * and the keys answer from that tick. How long ago that was is the sim's (`getLetterPutAway`), and
 * all of this is drawn from it.
 */

/** How the letter is put away, in seconds and in shares of those seconds. */
export const PUT_AWAY = {
  /**
   * From the letter being put away to the paper being in the slot: slow enough that each fold is
   * watched, which costs the player nothing, since the keys answer from the first tick.
   */
  seconds: 1.5,
  /** The share by which the sheet is folded in half, bottom to top. */
  firstFoldEnd: 0.4,
  /** The share by which it is folded in half again, right to left. */
  secondFoldEnd: 0.76,
  /**
   * How much wider than the sheet the free edge of a flap is where it stands straight up, towards
   * the eye, as a share of the sheet on each side.
   */
  flapWidening: 0.04,
  /**
   * How far inside the edges that are not folds the edges of the layers under show, as a share of
   * the folded sheet's shorter side.
   */
  openEdgeInset: 0.1,
  /** How far each corner of the sheet is off a true rectangle while it is folded. */
  askew: 3,
  /** How far above the straight way to its slot the folded sheet flies at the middle of it. */
  flightLift: 46,
} as const;

/** A piece of paper and the lines on it. No paper where there is nothing to cover. */
export interface PaperWithStrokes {
  readonly paper: Rectangle | null;
  readonly strokes: readonly Stroke[];
}

/** A letter on its way: the part of the sheet that lies still, and the flap folded over it. */
export interface LetterPutAwayDrawing {
  readonly sheet: PaperWithStrokes;
  readonly flap: PaperWithStrokes;
}

/**
 * The letter that is on its way from the stick man's hands, or null: none was put away, it has
 * landed or is rubbed out, or the key that uses the paper was pressed while it flew and the slot
 * holds what was made of it. Then there is nothing left to wait for: the slot shows what it holds.
 */
export function findLeavingLetter(
  putAway: LetterPutAwayView | undefined,
  slots: readonly ItemSlot[],
): LetterPutAwayView | null {
  const isOver = putAway === undefined || putAway.putAwayFor >= PUT_AWAY.seconds;
  if (isOver) {
    return null;
  }
  const { gave } = putAway;
  const isGiftStillThere =
    gave === null ||
    slots.some((slot) => slot.slot === gave.slot && slot.itemDefId === gave.itemDefId);
  return isGiftStillThere ? putAway : null;
}

/**
 * What the item slots show of the items the sim says have arrived. Everything is in its slot the
 * moment the sim has it there, except the paper a letter became: that lands when the folded sheet
 * does, `PUT_AWAY.seconds` after the sim gave it, and the slot shows nothing of it while `leaving`
 * is that letter. `putAway` is the letter last put away, whether or not it is still on its way.
 */
export function buildShownArrivals(
  arrivals: readonly ItemArrival[],
  putAway: LetterPutAwayView | undefined,
  leaving: LetterPutAwayView | null,
): ShownArrival[] {
  const shown = arrivals.map((arrival) => {
    // Given on the very tick the letter was put away, into the slot the letter says: the two were
    // counted from the same tick, so they are the same number.
    const isFromLetter =
      putAway?.gave?.slot === arrival.slot && putAway.putAwayFor === arrival.arrivedFor;
    return {
      slot: arrival.slot,
      landedFor: arrival.arrivedFor - (isFromLetter ? PUT_AWAY.seconds : 0),
      isFlyingIn: isFromLetter && leaving !== null,
    };
  });
  // Once its ticks are rubbed out an arrival shows nothing, and is not among them.
  return shown.filter((arrival) => isArrivalShown(arrival.landedFor));
}

/**
 * The letter `leaving` (`findLeavingLetter`) as it is drawn when the HUD camera sees `seen` and the
 * slot it flies to is drawn in `slotBox`.
 */
export function buildLetterPutAway(
  leaving: LetterPutAwayView,
  slotBox: Rectangle | null,
  seen: Rectangle,
): LetterPutAwayDrawing {
  const progress = Math.max(0, leaving.putAwayFor) / PUT_AWAY.seconds;
  const layout = buildLetterSheetLayout(leaving, seen);
  const { sheet } = layout;
  const half = { ...sheet, height: sheet.height / 2 };
  const quarter = { ...half, width: half.width / 2 };

  if (progress < PUT_AWAY.firstFoldEnd) {
    const drawing =
      layout.drawingBox === null
        ? []
        : buildRecipeDrawingStrokes(leaving.recipeDefId, leaving.readFor, layout.drawingBox);
    return buildFirstFold({
      sheet,
      onSheet: [...layout.writing, ...drawing],
      foldProgress: getEased(progress / PUT_AWAY.firstFoldEnd),
    });
  }
  if (progress < PUT_AWAY.secondFoldEnd) {
    const foldProgress = getEased(
      (progress - PUT_AWAY.firstFoldEnd) / (PUT_AWAY.secondFoldEnd - PUT_AWAY.firstFoldEnd),
    );
    return buildSecondFold(half, foldProgress);
  }

  const restProgress = (progress - PUT_AWAY.secondFoldEnd) / (1 - PUT_AWAY.secondFoldEnd);
  const isFlying = leaving.gave !== null && slotBox !== null;
  if (!isFlying) {
    // Nothing was given: the folded sheet is rubbed out where it is.
    const folded = buildFoldedSheet(quarter, { folds: 2, askew: PUT_AWAY.askew });
    return {
      sheet: { paper: quarter, strokes: getRubbedOutSoFar(folded, restProgress) },
      flap: NOTHING,
    };
  }
  // It flies to the slot in a low arc, getting as small as the drawing of the item it lands as.
  const landing = measureItemDrawingBounds(leaving.gave.itemDefId);
  const landed = {
    x: slotBox.x + landing.x * slotBox.width,
    y: slotBox.y + landing.y * slotBox.height,
    width: landing.width * slotBox.width,
    height: landing.height * slotBox.height,
  };
  const flightProgress = getEased(restProgress);
  const getBetween = (start: number, end: number): number => start + (end - start) * flightProgress;
  const flying = {
    x: getBetween(quarter.x, landed.x),
    y: getBetween(quarter.y, landed.y) - Math.sin(Math.PI * flightProgress) * PUT_AWAY.flightLift,
    width: getBetween(quarter.width, landed.width),
    height: getBetween(quarter.height, landed.height),
  };
  const askew = PUT_AWAY.askew * (flying.width / quarter.width);
  return {
    sheet: { paper: flying, strokes: buildFoldedSheet(flying, { folds: 2, askew }) },
    flap: NOTHING,
  };
}

// ---- Helpers ----

const NOTHING: PaperWithStrokes = { paper: null, strokes: [] };

/**
 * The bottom half of `sheet` on its way up over the top half, `foldProgress` (0 to 1) of the way:
 * the top half lies still with what is written on it, and the bottom half is a flap that turns
 * about the crease across the middle. What is written on the flap is seen until it stands
 * straight up; from there its blank back is, which covers the top half as it comes down on it.
 */
function buildFirstFold(input: {
  readonly sheet: Rectangle;
  readonly onSheet: readonly Stroke[];
  readonly foldProgress: number;
}): LetterPutAwayDrawing {
  const { sheet } = input;
  const turned = Math.PI * input.foldProgress;
  const crease = sheet.y + sheet.height / 2;
  const middle = sheet.x + sheet.width / 2;
  // How long the flap looks, against 1 lying flat (negative once it is over), and how much wider
  // its free edge looks than its crease.
  const length = Math.cos(turned);
  const widening = 2 * PUT_AWAY.flapWidening * Math.sin(turned);
  const edge = crease + (sheet.height / 2) * length;
  const overhang = (sheet.width * widening) / 2;
  // What is on the sheet is cut along the crease: each part goes with the half it is on.
  const cut = input.onSheet.map((stroke) => cutAcross(stroke, crease));
  const isFrontSeen = length > 0;
  const onFlap = isFrontSeen
    ? cut
        .flatMap((parts) => parts.below)
        .map((stroke) => ({
          ...stroke,
          points: stroke.points.map((point) => {
            const shareDown = (point.y - crease) / (sheet.height / 2);
            return {
              x: middle + (point.x - middle) * (1 + widening * shareDown),
              y: crease + (point.y - crease) * length,
            };
          }),
        }))
    : [];
  const top = { ...sheet, height: sheet.height / 2 };
  return {
    sheet: {
      paper: top,
      strokes: [buildSheetOutline(top, PUT_AWAY.askew), ...cut.flatMap((parts) => parts.above)],
    },
    flap: {
      paper: {
        x: sheet.x - overhang,
        y: Math.min(crease, edge),
        width: sheet.width + 2 * overhang,
        height: Math.abs(edge - crease),
      },
      strokes: [
        {
          points: [
            { x: sheet.x, y: crease },
            { x: sheet.x + sheet.width, y: crease },
            { x: sheet.x + sheet.width + overhang, y: edge },
            { x: sheet.x - overhang, y: edge },
          ],
          thickness: PENCIL.thickness,
          isClosed: true,
        },
        ...onFlap,
      ],
    },
  };
}

/**
 * `stroke` cut where it crosses the height `y`: the parts of it above, and the parts below. A loop
 * is cut like any other line, from where it starts back to there.
 */
function cutAcross(
  stroke: Stroke,
  y: number,
): { readonly above: Stroke[]; readonly below: Stroke[] } {
  const isLoop = stroke.isClosed === true && stroke.points.length > 2;
  const path = isLoop ? [...stroke.points, stroke.points[0]!] : stroke.points;
  const above: Stroke[] = [];
  const below: Stroke[] = [];
  let part: StrokePoint[] = [];
  const addPart = (isBelow: boolean): void => {
    if (part.length > 1) {
      (isBelow ? below : above).push({ points: part, thickness: stroke.thickness });
    }
    part = [];
  };
  path.forEach((point, index) => {
    const previous = path[index - 1];
    const hasCrossed = previous !== undefined && previous.y > y !== point.y > y;
    if (hasCrossed) {
      const share = (y - previous.y) / (point.y - previous.y);
      const crossing = { x: previous.x + (point.x - previous.x) * share, y };
      part.push(crossing);
      addPart(previous.y > y);
      part.push(crossing);
    }
    part.push(point);
  });
  const last = path[path.length - 1];
  addPart(last !== undefined && last.y > y);
  return { above, below };
}

/**
 * The right half of `half`, the sheet folded once, on its way over the left half, `foldProgress`
 * (0 to 1) of the way: a flap that turns about the crease down the middle.
 */
function buildSecondFold(half: Rectangle, foldProgress: number): LetterPutAwayDrawing {
  const turned = Math.PI * foldProgress;
  const crease = half.x + half.width / 2;
  const edge = crease + (half.width / 2) * Math.cos(turned);
  const overhang = half.height * PUT_AWAY.flapWidening * Math.sin(turned);
  const left = { ...half, width: half.width / 2 };
  return {
    sheet: { paper: left, strokes: buildFoldedSheet(left, { folds: 1, askew: PUT_AWAY.askew }) },
    flap: {
      paper: {
        x: Math.min(crease, edge),
        y: half.y - overhang,
        width: Math.abs(edge - crease),
        height: half.height + 2 * overhang,
      },
      strokes: [
        {
          points: [
            { x: crease, y: half.y },
            { x: crease, y: half.y + half.height },
            { x: edge, y: half.y + half.height + overhang },
            { x: edge, y: half.y - overhang },
          ],
          thickness: PENCIL.thickness,
          isClosed: true,
        },
      ],
    },
  };
}

/**
 * A sheet folded to fill `rectangle`: its outline, and inside each edge that is not a fold (the
 * top one after one fold, the left one too after two) the edge of the layer that lies under.
 */
function buildFoldedSheet(
  rectangle: Rectangle,
  options: { readonly folds: 1 | 2; readonly askew: number },
): Stroke[] {
  const inset = Math.min(rectangle.width, rectangle.height) * PUT_AWAY.openEdgeInset;
  const right = rectangle.x + rectangle.width;
  const bottom = rectangle.y + rectangle.height;
  const topEdge: Stroke = {
    points: [
      { x: rectangle.x, y: rectangle.y + inset },
      { x: right, y: rectangle.y + inset },
    ],
    thickness: PENCIL.thickness * 0.7,
  };
  const leftEdge: Stroke = {
    points: [
      { x: rectangle.x + inset, y: rectangle.y + inset },
      { x: rectangle.x + inset, y: bottom },
    ],
    thickness: PENCIL.thickness * 0.7,
  };
  return [
    buildSheetOutline(rectangle, options.askew),
    topEdge,
    ...(options.folds === 2 ? [leftEdge] : []),
  ];
}
