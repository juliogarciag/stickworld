import type { Stroke } from '../render/strokes';
import { getRubbedOutSoFar } from '../render/strokes/partly';
import { getItemDrawingBounds } from './itemDrawings';
import type { Rectangle } from './itemSlots';
import { buildRecipeDrawingStrokes } from './letterDrawing';
import { SHEET, buildSheetOutline, getLetterSheetLayout, type LetterHeldUp } from './panels';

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
} as const;

/** A letter that was put away, as the HUD needs it to show where it went. */
export interface LetterPutAway {
  readonly letter: LetterHeldUp;
  /** How long ago it was put away, in seconds. */
  readonly putAwayFor: number;
  /**
   * The def id of the item it became, with the box of the slot it went into, or null when it gave
   * nothing.
   */
  readonly gave: { readonly itemDefId: number; readonly slotBox: Rectangle } | null;
}

/** True while a letter put away `putAwayFor` seconds ago is still on screen. */
export function isLetterLeaving(putAwayFor: number): boolean {
  return putAwayFor < PUT_AWAY.seconds;
}

/**
 * The strokes of a letter that is being put away, when the HUD camera sees `seen`. Nothing once it
 * is in the slot, or rubbed out.
 */
export function buildLetterPutAwayStrokes(putAway: LetterPutAway, seen: Rectangle): Stroke[] {
  if (!isLetterLeaving(putAway.putAwayFor)) {
    return [];
  }
  const progress = Math.max(0, putAway.putAwayFor) / PUT_AWAY.seconds;
  const layout = getLetterSheetLayout(putAway.letter, seen);
  const { sheet } = layout;

  if (progress < PUT_AWAY.firstFoldEnd) {
    // The bottom edge comes up to the top one. What is on the sheet goes with the paper it is on,
    // and is gone by the time the fold is flat.
    const folded = getEased(progress / PUT_AWAY.firstFoldEnd);
    const squash = 1 - folded / 2;
    const drawing =
      layout.drawingBox === null
        ? []
        : buildRecipeDrawingStrokes(putAway.letter.recipeDefId, 0, layout.drawingBox);
    const onSheet = [...layout.writing, ...drawing].map((stroke) => ({
      ...stroke,
      points: stroke.points.map((point) => ({
        x: point.x,
        y: sheet.y + (point.y - sheet.y) * squash,
      })),
    }));
    return [
      buildSheetOutline({ ...sheet, height: sheet.height * squash }, SHEET.askew),
      ...getRubbedOutSoFar(onSheet, folded),
    ];
  }

  const half = { ...sheet, height: sheet.height / 2 };
  if (progress < PUT_AWAY.secondFoldEnd) {
    // The right edge comes over to the left one.
    const folded = getEased(
      (progress - PUT_AWAY.firstFoldEnd) / (PUT_AWAY.secondFoldEnd - PUT_AWAY.firstFoldEnd),
    );
    return [buildSheetOutline({ ...half, width: half.width * (1 - folded / 2) }, SHEET.askew)];
  }

  const quarter = { ...half, width: half.width / 2 };
  const gone = (progress - PUT_AWAY.secondFoldEnd) / (1 - PUT_AWAY.secondFoldEnd);
  if (putAway.gave === null) {
    // Nothing was given: the folded sheet is rubbed out where it is.
    return [...getRubbedOutSoFar([buildSheetOutline(quarter, SHEET.askew)], gone)];
  }
  // It flies to the slot, getting as small as the drawing of the item it lands as.
  const { slotBox } = putAway.gave;
  const landing = getItemDrawingBounds(putAway.gave.itemDefId);
  const landed = {
    x: slotBox.x + landing.x * slotBox.width,
    y: slotBox.y + landing.y * slotBox.height,
    width: landing.width * slotBox.width,
    height: landing.height * slotBox.height,
  };
  const flown = getEased(gone);
  const getBetween = (start: number, end: number): number => start + (end - start) * flown;
  const flying = {
    x: getBetween(quarter.x, landed.x),
    y: getBetween(quarter.y, landed.y),
    width: getBetween(quarter.width, landed.width),
    height: getBetween(quarter.height, landed.height),
  };
  return [buildSheetOutline(flying, SHEET.askew * (flying.width / quarter.width))];
}

// ---- Helpers ----

/** Slow at both ends, as a hand moves: 0 to 1 for 0 to 1. */
function getEased(share: number): number {
  return share * share * (3 - 2 * share);
}
