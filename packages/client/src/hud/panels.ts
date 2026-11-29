import type { Stroke, StrokePoint } from '../render/strokes';
import { PENCIL } from '../render/strokes/pencil';
import { buildWriting } from './handwriting';
import type { Rectangle } from './itemSlots';

/**
 * What the stick man holds up to look at, drawn over the level: the letter the stick man is
 * reading, as a sheet with its text and, under it, what it has taught the stick man.
 * What the letter says, what it teaches and whether it is out are the sim's
 * (`getLetter`); only where and how they are drawn is decided here.
 */

/**
 * A letter as it is held up: what it says, and the name of what reading it has taught the stick
 * man, or null when it teaches nothing.
 */
export interface LetterHeldUp {
  readonly text: string;
  readonly teaches: string | null;
}

/**
 * The sheet of the letter the stick man reads, centred near the top of what the HUD camera sees, as
 * tall as what is on it needs: its text and, a little apart under it, a line that says what the
 * stick man has learned. `roomAtSide` is how far in from a side of the view something else is
 * drawn (the item slots, `measureItemSlotsRoom`): on a narrow view the sheet is narrower, and its
 * text has more lines, so that it stays clear of that.
 */
export function buildLetterSheetStrokes(
  letter: LetterHeldUp,
  seen: Rectangle,
  roomAtSide = 0,
): Stroke[] {
  const marginAtSide = Math.max(SHEET.topMargin, roomAtSide + SHEET.clearOfSide);
  const width = Math.min(SHEET.width, seen.width - 2 * marginAtSide);
  const textAt = {
    x: seen.x + (seen.width - width) / 2 + SHEET.padding,
    y: seen.y + SHEET.topMargin + SHEET.padding,
  };
  const lineWidth = width - 2 * SHEET.padding;
  const words = buildWriting(letter.text, {
    position: textAt,
    letterHeight: SHEET.letterHeight,
    lineWidth,
  });
  const learned =
    letter.teaches === null
      ? null
      : buildWriting(`${SHEET.learned} ${letter.teaches}`, {
          position: { x: textAt.x, y: textAt.y + words.height + SHEET.learnedTextGap },
          letterHeight: SHEET.letterHeight,
          lineWidth,
        });
  const writtenHeight =
    learned === null ? words.height : words.height + SHEET.learnedTextGap + learned.height;
  const sheet = {
    x: textAt.x - SHEET.padding,
    y: textAt.y - SHEET.padding,
    width,
    height: writtenHeight + 2 * SHEET.padding,
  };
  return [
    { points: skew(sheet, SHEET.askew), thickness: PENCIL.thickness, isClosed: true },
    ...words.strokes,
    ...(learned?.strokes ?? []),
  ];
}

// ---- Helpers ----

/** Sizes in the HUD camera's world pixels, which are the level's. */
const SHEET = {
  width: 900,
  topMargin: 64,
  /** The least room between the sheet and what is drawn at a side of the view. */
  clearOfSide: 16,
  padding: 44,
  letterHeight: 30,
  /** How far each corner of the sheet is off a true rectangle: it was cut by hand. */
  askew: 7,
  /**
   * From the bottom of the letter's text to the top of the line that says what the stick man
   * learned.
   */
  learnedTextGap: 40,
  /**
   * What goes before the name of what the stick man learned. The HUD's own words: no def has them.
   */
  learned: 'learned:',
} as const;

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
