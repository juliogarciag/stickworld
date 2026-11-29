import type { ItemArrival, ItemSlot, LetterPutAwayView } from '@stickworld/sim';
import { getEased } from '../render/easing';
import type { Stroke } from '../render/strokes';
import { getRubbedOutSoFar } from '../render/strokes/partly';
import { PENCIL } from '../render/strokes/pencil';
import { measureItemDrawingBounds } from './itemDrawings';
import { isArrivalShown, type Rectangle, type ShownArrival } from './itemSlots';
import { buildRecipeDrawingStrokes } from './letterDrawing';
import { SHEET, buildLetterSheetLayout, buildSheetOutline } from './panels';

/**
 * The letter being put away, in one motion: the sheet is folded in half, in half again, and flies
 * to the item slot that was given the paper it is, where it lands as that item's drawing. A letter
 * that gave nothing is folded the same and rubbed out where it is. It is folded, not rolled:
 * rolling is what one of the letters teaches.
 *
 * View detail only, like the page turn: the sim gave the paper on the tick the letter was put away,
 * and the keys answer from that tick. How long ago that was is the sim's (`getLetterPutAway`), and
 * all of this is drawn from it.
 */

/** How the letter is put away, in seconds and in shares of those seconds. */
export const PUT_AWAY = {
  /** From the letter being put away to the paper being in the slot. */
  seconds: 0.5,
  /** The share by which the sheet is folded in half, bottom to top. */
  firstFoldEnd: 0.3,
  /** The share by which it is folded in half again, right to left. */
  secondFoldEnd: 0.55,
  /**
   * How far inside the edge it was folded to the edge of the half under it shows, as a share of the
   * folded sheet's shorter side: what makes it folded paper and not a box.
   */
  foldedEdgeInset: 0.12,
} as const;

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
 * The strokes of the letter `leaving` (`findLeavingLetter`), when the HUD camera sees `seen` and
 * the slot it flies to is drawn in `slotBox`.
 */
export function buildLetterPutAwayStrokes(
  leaving: LetterPutAwayView,
  slotBox: Rectangle | null,
  seen: Rectangle,
): Stroke[] {
  const progress = Math.max(0, leaving.putAwayFor) / PUT_AWAY.seconds;
  const layout = buildLetterSheetLayout(leaving, seen);
  const { sheet } = layout;

  if (progress < PUT_AWAY.firstFoldEnd) {
    // The bottom edge comes up to the top one. What is on the sheet goes with the paper it is on,
    // as it was when the stick man looked up from it, and is gone by the time the fold is flat.
    const foldProgress = getEased(progress / PUT_AWAY.firstFoldEnd);
    const squash = 1 - foldProgress / 2;
    const drawing =
      layout.drawingBox === null
        ? []
        : buildRecipeDrawingStrokes(leaving.recipeDefId, leaving.readFor, layout.drawingBox);
    const onSheet = [...layout.writing, ...drawing].map((stroke) => ({
      ...stroke,
      points: stroke.points.map((point) => ({
        x: point.x,
        y: sheet.y + (point.y - sheet.y) * squash,
      })),
    }));
    return [
      buildSheetOutline({ ...sheet, height: sheet.height * squash }, SHEET.askew),
      ...getRubbedOutSoFar(onSheet, foldProgress),
    ];
  }

  const half = { ...sheet, height: sheet.height / 2 };
  if (progress < PUT_AWAY.secondFoldEnd) {
    // The right edge comes over to the left one.
    const foldProgress = getEased(
      (progress - PUT_AWAY.firstFoldEnd) / (PUT_AWAY.secondFoldEnd - PUT_AWAY.firstFoldEnd),
    );
    const folding = { ...half, width: half.width * (1 - foldProgress / 2) };
    return buildFoldedSheet(folding, { folds: 1, askew: SHEET.askew });
  }

  const quarter = { ...half, width: half.width / 2 };
  const restProgress = (progress - PUT_AWAY.secondFoldEnd) / (1 - PUT_AWAY.secondFoldEnd);
  const isFlying = leaving.gave !== null && slotBox !== null;
  if (!isFlying) {
    // Nothing was given: the folded sheet is rubbed out where it is.
    const folded = buildFoldedSheet(quarter, { folds: 2, askew: SHEET.askew });
    return [...getRubbedOutSoFar(folded, restProgress)];
  }
  // It flies to the slot, getting as small as the drawing of the item it lands as.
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
    y: getBetween(quarter.y, landed.y),
    width: getBetween(quarter.width, landed.width),
    height: getBetween(quarter.height, landed.height),
  };
  return buildFoldedSheet(flying, {
    folds: 2,
    askew: SHEET.askew * (flying.width / quarter.width),
  });
}

// ---- Helpers ----

/**
 * A sheet folded to fill `rectangle`: its outline, and inside each edge it was folded to (the
 * bottom one after one fold, the right one too after two) the edge of the half that lies under.
 */
function buildFoldedSheet(
  rectangle: Rectangle,
  options: { readonly folds: 1 | 2; readonly askew: number },
): Stroke[] {
  const inset = Math.min(rectangle.width, rectangle.height) * PUT_AWAY.foldedEdgeInset;
  const right = rectangle.x + rectangle.width;
  const bottom = rectangle.y + rectangle.height;
  const bottomEdge: Stroke = {
    points: [
      { x: rectangle.x, y: bottom - inset },
      { x: right, y: bottom - inset },
    ],
    thickness: PENCIL.thickness * 0.7,
  };
  const rightEdge: Stroke = {
    points: [
      { x: right - inset, y: rectangle.y },
      { x: right - inset, y: bottom - inset },
    ],
    thickness: PENCIL.thickness * 0.7,
  };
  return [
    buildSheetOutline(rectangle, options.askew),
    bottomEdge,
    ...(options.folds === 2 ? [rightEdge] : []),
  ];
}
