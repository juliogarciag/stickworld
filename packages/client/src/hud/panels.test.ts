import { PAPER_AIRPLANE_RECIPE_ID, SPEAR_RECIPE_ID, defs } from '@stickworld/sim';
import { describe, expect, it } from 'vitest';
import type { Stroke } from '../render/strokes';
import { __testing__ as handwriting, buildWriting } from './handwriting';
import {
  buildLetterDrawingStrokes,
  buildLetterSheetStrokes,
  getLetterSheetLayout,
  type LetterHeldUp,
} from './panels';

describe('buildLetterSheetStrokes', () => {
  it('draws a sheet near the top of the screen with everything written on it inside', () => {
    const [sheet, ...words] = buildLetterSheetStrokes(LETTER, CAMERA_SEES);
    expect(sheet).toMatchObject({ isClosed: true });
    expect(words).toHaveLength(
      Object.values(LETTER.words).reduce(
        (count, line) => count + buildWriting(line, WRITING).strokes.length,
        0,
      ),
    );
    const box = getBounds([sheet!]);
    const text = getBounds(words);
    expect(text.left).toBeGreaterThan(box.left);
    expect(text.right).toBeLessThan(box.right);
    expect(text.top).toBeGreaterThan(box.top);
    expect(text.bottom).toBeLessThan(box.bottom);
    expect(box.top).toBeGreaterThan(CAMERA_SEES.y);
    expect(box.bottom).toBeLessThan(CAMERA_SEES.y + CAMERA_SEES.height / 2);
    expect((box.left + box.right) / 2).toBeCloseTo(CAMERA_SEES.x + CAMERA_SEES.width / 2, -1);
  });

  it('writes its lines one under the other in the order of a letter, the sign-off at the right', () => {
    const layout = getLetterSheetLayout(LETTER, CAMERA_SEES);
    const lines = Object.values(LETTER.words).map((line) => buildWriting(line, WRITING).strokes);
    let taken = 0;
    const [greeting, fact, request, signOff] = lines.map((line) => {
      const bounds = getBounds(layout.writing.slice(taken, taken + line.length));
      taken += line.length;
      return bounds;
    });
    expect(fact!.top).toBeGreaterThan(greeting!.bottom);
    expect(request!.top).toBeGreaterThan(fact!.bottom);
    expect(signOff!.top).toBeGreaterThan(request!.bottom);
    expect(greeting!.left).toBeCloseTo(fact!.left, 0);
    expect(request!.left).toBeCloseTo(fact!.left, 0);
    const rightOfText = layout.sheet.x + layout.sheet.width - (greeting!.left - layout.sheet.x);
    expect(signOff!.right).toBeCloseTo(rightOfText, 0);
    expect(signOff!.left).toBeGreaterThan(greeting!.left);
  });

  it('leaves room between what the paper can become and what the letter asks for, and draws the paper becoming it there', () => {
    const layout = getLetterSheetLayout(LETTER, CAMERA_SEES);
    const drawing = getBounds(buildLetterDrawingStrokes(LETTER, 0, CAMERA_SEES));
    const box = layout.drawingBox!;
    expect(drawing.left).toBeGreaterThanOrEqual(box.x);
    expect(drawing.right).toBeLessThanOrEqual(box.x + box.width);
    expect(drawing.top).toBeGreaterThanOrEqual(box.y);
    expect(drawing.bottom).toBeLessThanOrEqual(box.y + box.height);
    expect(box.x + box.width / 2).toBeCloseTo(layout.sheet.x + layout.sheet.width / 2, 0);
    // No line of the letter is written across the square.
    for (const point of layout.writing.flatMap((stroke) => stroke.points)) {
      const isInSquare = point.y > box.y && point.y < box.y + box.height;
      expect(isInSquare).toBe(false);
    }
  });

  it('has no square for a letter about a recipe with no drawing, and is shorter for it', () => {
    const plain = getLetterSheetLayout({ ...LETTER, recipeDefId: 987654 }, CAMERA_SEES);
    expect(plain.drawingBox).toBeNull();
    expect(plain.sheet.height).toBeLessThan(getLetterSheetLayout(LETTER, CAMERA_SEES).sheet.height);
    expect(buildLetterDrawingStrokes({ ...LETTER, recipeDefId: 987654 }, 1, CAMERA_SEES)).toEqual(
      [],
    );
  });

  it('is taller for a line too long for it, and stays on a narrow screen', () => {
    const long = {
      ...LETTER,
      words: { ...LETTER.words, fact: `${LETTER.words.fact} ${LETTER.words.fact}` },
    };
    expect(measureHeight(buildLetterSheetStrokes(long, CAMERA_SEES))).toBeGreaterThan(
      measureHeight(buildLetterSheetStrokes(LETTER, CAMERA_SEES)),
    );
    const narrow = { ...CAMERA_SEES, width: 600 };
    const box = getBounds(buildLetterSheetStrokes(LETTER, narrow));
    expect(box.left).toBeGreaterThan(narrow.x);
    expect(box.right).toBeLessThan(narrow.x + narrow.width);
  });

  it.each(getLetterDefs().map((def) => [def.name, def] as const))(
    'can write every character of %s: none is left out as a space',
    (_, def) => {
      const layout = getLetterSheetLayout(
        { words: { ...LETTER.words, fact: def.fact, request: def.request }, recipeDefId: 0 },
        CAMERA_SEES,
      );
      expect(layout.writing.length).toBeGreaterThan(0);
      expect(getLetterDefs().length).toBeGreaterThanOrEqual(2);
      const written = [...Object.values(LETTER.words), def.fact, def.request].join('');
      for (const character of written.toUpperCase().replaceAll(' ', '')) {
        expect(handwriting.GLYPHS[character], character).toBeDefined();
      }
    },
  );

  it.each([
    ['the letter about the airplane', PAPER_AIRPLANE_RECIPE_ID],
    ['the letter about the spear', SPEAR_RECIPE_ID],
  ])('keeps %s, with its drawing, above the middle of the screen', (_, recipeDefId) => {
    const { sheet } = getLetterSheetLayout({ ...LETTER, recipeDefId }, CAMERA_SEES);
    expect(sheet.y + sheet.height).toBeLessThan(CAMERA_SEES.y + CAMERA_SEES.height / 2);
  });
});

// ---- Helpers ----

const CAMERA_SEES = { x: 40, y: -20, width: 1920, height: 1080 };
const WRITING = { position: { x: 0, y: 0 }, letterHeight: 30 };
const LETTER: LetterHeldUp = {
  words: {
    greeting: 'Dear stick man,',
    fact: 'Did you know paper can fly?',
    request: 'Fold me into one.',
    signOff: '— your letter',
  },
  recipeDefId: PAPER_AIRPLANE_RECIPE_ID,
};

/** The letters among the sim's defs: the ones that say a fact and ask for something. */
function getLetterDefs(): { name: string; fact: string; request: string }[] {
  return defs.flatMap((def) => {
    const letter = def as { name: string; fact?: unknown; request?: unknown };
    const isLetter = typeof letter.fact === 'string' && typeof letter.request === 'string';
    return isLetter ? [letter as { name: string; fact: string; request: string }] : [];
  });
}

function getBounds(strokes: readonly Stroke[]) {
  const points = strokes.flatMap((stroke) => stroke.points);
  return {
    left: Math.min(...points.map((point) => point.x)),
    right: Math.max(...points.map((point) => point.x)),
    top: Math.min(...points.map((point) => point.y)),
    bottom: Math.max(...points.map((point) => point.y)),
  };
}

function measureHeight(strokes: readonly Stroke[]): number {
  const { top, bottom } = getBounds(strokes);
  return bottom - top;
}
