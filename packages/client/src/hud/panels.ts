import type { LetterWords } from '@stickworld/sim';
import type { Stroke, StrokePoint } from '../render/strokes';
import { PENCIL } from '../render/strokes/pencil';
import { buildWriting } from './handwriting';
import type { Rectangle } from './itemSlots';
import { buildRecipeDrawingStrokes, hasRecipeDrawing } from './letterDrawing';

/**
 * What the stick man holds up to look at, drawn over the level: the letter the stick man is
 * reading, as a sheet with its few lines and, between them, a drawing of the paper becoming what
 * the letter teaches. What the letter says, which recipe it is about and whether it is out are the
 * sim's (`getLetters`); only where and how they are drawn is decided here. How the sheet is put
 * away is `letterPutAway.ts`.
 */

/** A letter as it is held up: what is written on it, and the recipe its drawing is of. */
export interface LetterHeldUp {
  readonly words: LetterWords;
  readonly recipeDefId: number;
}

/** Where everything of a letter that is held up is, in the HUD camera's world pixels. */
export interface LetterSheetLayout {
  /** The sheet itself, before it is drawn a little askew. */
  readonly sheet: Rectangle;
  /** Everything written on it. */
  readonly writing: Stroke[];
  /** The square its drawing is drawn in, or null for a letter with no drawing. */
  readonly drawingBox: Rectangle | null;
}

/**
 * The letter the stick man reads laid out, centred near the top of what the HUD camera sees and as
 * tall as what is on it needs: the greeting, what the paper can become, the drawing of it, what the
 * letter asks for, and the sign-off at the right.
 */
export function getLetterSheetLayout(letter: LetterHeldUp, seen: Rectangle): LetterSheetLayout {
  const width = Math.min(SHEET.width, seen.width - 2 * SHEET.topMargin);
  const left = seen.x + (seen.width - width) / 2 + SHEET.padding;
  const top = seen.y + SHEET.topMargin + SHEET.padding;
  const lineWidth = width - 2 * SHEET.padding;
  const writing: Stroke[] = [];
  let y = top;
  const writeLine = (text: string, isAtRight: boolean): void => {
    const position = { x: left, y };
    const place = { position, letterHeight: SHEET.letterHeight, lineWidth };
    const measured = buildWriting(text, place);
    const written = isAtRight
      ? buildWriting(text, { ...place, position: { x: left + lineWidth - measured.width, y } })
      : measured;
    writing.push(...written.strokes);
    y += written.height;
  };

  writeLine(letter.words.greeting, false);
  y += SHEET.lineGap;
  writeLine(letter.words.fact, false);
  let drawingBox: Rectangle | null = null;
  if (hasRecipeDrawing(letter.recipeDefId)) {
    y += SHEET.drawingGap;
    const side = Math.min(SHEET.drawingSide, lineWidth);
    drawingBox = { x: left + (lineWidth - side) / 2, y, width: side, height: side };
    y += side + SHEET.drawingGap;
  } else {
    y += SHEET.lineGap;
  }
  writeLine(letter.words.request, false);
  y += SHEET.lineGap;
  writeLine(letter.words.signOff, true);

  return {
    sheet: {
      x: left - SHEET.padding,
      y: top - SHEET.padding,
      width,
      height: y - top + 2 * SHEET.padding,
    },
    writing,
    drawingBox,
  };
}

/**
 * The sheet of the letter the stick man reads and what is written on it: first the sheet, then the
 * writing. Its drawing moves, and is `buildLetterDrawingStrokes`.
 */
export function buildLetterSheetStrokes(letter: LetterHeldUp, seen: Rectangle): Stroke[] {
  const layout = getLetterSheetLayout(letter, seen);
  return [buildSheetOutline(layout.sheet, SHEET.askew), ...layout.writing];
}

/**
 * The drawing on the letter the stick man has read for `readFor` seconds: the paper becoming what
 * the letter teaches. Nothing for a letter with no drawing.
 */
export function buildLetterDrawingStrokes(
  letter: LetterHeldUp,
  readFor: number,
  seen: Rectangle,
): Stroke[] {
  const { drawingBox } = getLetterSheetLayout(letter, seen);
  return drawingBox === null
    ? []
    : buildRecipeDrawingStrokes(letter.recipeDefId, readFor, drawingBox);
}

/**
 * The outline of a sheet that fills `rectangle`, each corner off a true rectangle by `askew`: it
 * was cut by hand.
 */
export function buildSheetOutline(rectangle: Rectangle, askew: number): Stroke {
  return { points: skew(rectangle, askew), thickness: PENCIL.thickness, isClosed: true };
}

/** Sizes in the HUD camera's world pixels, which are the level's. */
export const SHEET = {
  width: 900,
  topMargin: 64,
  padding: 44,
  letterHeight: 30,
  /** How far each corner of the sheet is off a true rectangle. */
  askew: 7,
  /** Between two lines of the letter. */
  lineGap: 22,
  /**
   * The side of the square the drawing is drawn in, and the room above and below it: none, since
   * an item's drawing leaves the edges of its square empty.
   */
  drawingSide: 200,
  drawingGap: 0,
} as const;

// ---- Helpers ----

/** The four corners of `box`, each a little off: clockwise from the top left. */
function skew(rectangle: Rectangle, amount: number): StrokePoint[] {
  return [
    { x: rectangle.x - amount * 0.4, y: rectangle.y + amount },
    { x: rectangle.x + rectangle.width + amount * 0.6, y: rectangle.y - amount * 0.5 },
    {
      x: rectangle.x + rectangle.width - amount * 0.3,
      y: rectangle.y + rectangle.height + amount * 0.8,
    },
    { x: rectangle.x + amount * 0.7, y: rectangle.y + rectangle.height - amount * 0.3 },
  ];
}
