import {
  PAPER_AIRPLANE_RECIPE_ID,
  PAPER_ITEM_ID,
  SPEAR_ITEM_ID,
  type ItemSlot,
  type LetterPutAwayView,
} from '@stickworld/sim';
import { describe, expect, it } from 'vitest';
import type { Stroke } from '../render/strokes';
import { getItemSlotBox } from './itemSlots';
import {
  PUT_AWAY,
  buildLetterPutAway,
  buildShownArrivals,
  findLeavingLetter,
  type LetterPutAwayDrawing,
} from './letterPutAway';
import { buildLetterSheetLayout } from './panels';

describe('the letter being put away', () => {
  it('starts as the sheet that was held up, with everything that was on it: the top half lying still, the bottom half a flap that has not moved yet', () => {
    const { sheet, flap } = buildPutAway(makePutAway(0));
    const layout = buildLetterSheetLayout(LETTER, CAMERA_SEES);
    const whole = measureBox([...sheet.strokes, ...flap.strokes]);
    expect(Math.abs(whole.width - layout.sheet.width)).toBeLessThan(ASKEW);
    expect(Math.abs(whole.height - layout.sheet.height)).toBeLessThan(ASKEW);
    // Both halves are paper, and together they are the sheet.
    expect(sheet.paper).toEqual({ ...layout.sheet, height: layout.sheet.height / 2 });
    expect(flap.paper!.y).toBeCloseTo(layout.sheet.y + layout.sheet.height / 2);
    expect(flap.paper!.height).toBeCloseTo(layout.sheet.height / 2);
    // Nothing written is lost, and nothing is on the wrong half.
    const crease = layout.sheet.y + layout.sheet.height / 2;
    const [, ...onTop] = sheet.strokes;
    const [, ...onFlap] = flap.strokes;
    expect(onTop.length).toBeGreaterThan(0);
    expect(onFlap.length).toBeGreaterThan(0);
    expect(onTop.length + onFlap.length).toBeGreaterThanOrEqual(layout.writing.length);
    for (const point of onTop.flatMap((stroke) => stroke.points)) {
      expect(point.y).toBeLessThanOrEqual(crease + 1e-6);
    }
    for (const point of onFlap.flatMap((stroke) => stroke.points)) {
      expect(point.y).toBeGreaterThanOrEqual(crease - 1e-6);
    }
  });

  it('folds its bottom half up over the top half as a flap that turns about the crease: shorter as it stands up and wider towards the eye, then lying over the top half and covering it', () => {
    const layout = buildLetterSheetLayout(LETTER, CAMERA_SEES);
    const crease = layout.sheet.y + layout.sheet.height / 2;
    const getFlapAt = (share: number) =>
      buildPutAway(makePutAway(share * PUT_AWAY.firstFoldEnd * PUT_AWAY.seconds)).flap;
    const flat = getFlapAt(0);
    const comingUp = getFlapAt(0.35);
    const upright = getFlapAt(0.5);
    const goingOver = getFlapAt(0.8);
    const laidOver = getFlapAt(0.999);
    // Hinged on the crease all the way.
    for (const flap of [flat, comingUp, goingOver, laidOver]) {
      const isOnCrease =
        Math.abs(flap.paper!.y - crease) < 1e-6 ||
        Math.abs(flap.paper!.y + flap.paper!.height - crease) < 1e-6;
      expect(isOnCrease).toBe(true);
    }
    expect(comingUp.paper!.height).toBeLessThan(flat.paper!.height);
    expect(comingUp.paper!.y).toBeCloseTo(crease);
    expect(upright.paper!.height).toBeLessThan(1);
    expect(upright.paper!.width).toBeGreaterThan(flat.paper!.width);
    // Past upright it is over the top half, its blank back up: nothing written is on it.
    expect(goingOver.paper!.y + goingOver.paper!.height).toBeCloseTo(crease);
    expect(comingUp.strokes.length).toBeGreaterThan(1);
    expect(goingOver.strokes).toHaveLength(1);
    expect(laidOver.paper!.y).toBeCloseTo(layout.sheet.y, 0);
    expect(laidOver.paper!.height).toBeCloseTo(layout.sheet.height / 2, 0);
  });

  it('folds its right half over the left half the same way, and is then a quarter of the sheet', () => {
    const layout = buildLetterSheetLayout(LETTER, CAMERA_SEES);
    const getAt = (share: number) =>
      buildPutAway(
        makePutAway(
          (PUT_AWAY.firstFoldEnd + share * (PUT_AWAY.secondFoldEnd - PUT_AWAY.firstFoldEnd)) *
            PUT_AWAY.seconds,
        ),
      );
    const creaseX = layout.sheet.x + layout.sheet.width / 2;
    const start = getAt(0.001);
    expect(start.sheet.paper).toEqual({
      ...layout.sheet,
      width: layout.sheet.width / 2,
      height: layout.sheet.height / 2,
    });
    expect(start.flap.paper!.x).toBeCloseTo(creaseX);
    expect(start.flap.paper!.width).toBeCloseTo(layout.sheet.width / 2, 0);
    const end = getAt(0.999);
    expect(end.flap.paper!.x).toBeCloseTo(layout.sheet.x, 0);
    expect(end.flap.paper!.x + end.flap.paper!.width).toBeCloseTo(creaseX);
    const folded = measureBox(buildStrokes(makePutAway(PUT_AWAY.secondFoldEnd * PUT_AWAY.seconds)));
    expect(Math.abs(folded.height - layout.sheet.height / 2)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.width - layout.sheet.width / 2)).toBeLessThan(ASKEW);
    expect(Math.abs(folded.left - layout.sheet.x)).toBeLessThan(ASKEW);
  });

  it('is paper wherever it is: a piece under every line of it, so nothing behind shows through', () => {
    for (let progress = 0; progress < 1; progress += 0.02) {
      const drawing = buildPutAway(makePutAway(progress * PUT_AWAY.seconds));
      for (const piece of [drawing.sheet, drawing.flap]) {
        const hasLines = piece.strokes.some((stroke) => stroke.points.length > 1);
        if (!hasLines) {
          continue;
        }
        const lines = measureBox(piece.strokes);
        expect(lines.left).toBeGreaterThan(piece.paper!.x - ASKEW);
        expect(lines.left + lines.width).toBeLessThan(piece.paper!.x + piece.paper!.width + ASKEW);
        expect(lines.top).toBeGreaterThan(piece.paper!.y - ASKEW);
        expect(lines.top + lines.height).toBeLessThan(piece.paper!.y + piece.paper!.height + ASKEW);
      }
    }
  });

  it('flies to the slot that was given the paper, getting smaller all the way, and ends inside its box', () => {
    const slotBox = getItemSlotBox(1, 1, CAMERA_SEES);
    const centreOfSlot = { x: slotBox.x + slotBox.width / 2, y: slotBox.y + slotBox.height / 2 };
    const measureAt = (progress: number) => {
      const box = measureBox(buildStrokes(makePutAway(progress * PUT_AWAY.seconds)));
      return {
        ...box,
        fromSlot: Math.hypot(
          box.left + box.width / 2 - centreOfSlot.x,
          box.top + box.height / 2 - centreOfSlot.y,
        ),
      };
    };
    let previous = measureAt(PUT_AWAY.secondFoldEnd);
    for (let progress = PUT_AWAY.secondFoldEnd + 0.05; progress < 1; progress += 0.05) {
      const now = measureAt(progress);
      expect(now.fromSlot).toBeLessThan(previous.fromSlot);
      expect(now.width).toBeLessThan(previous.width);
      previous = now;
    }
    const last = measureAt(0.999);
    expect(last.left).toBeGreaterThan(slotBox.x);
    expect(last.left + last.width).toBeLessThan(slotBox.x + slotBox.width);
    expect(last.top).toBeGreaterThan(slotBox.y);
    expect(last.top + last.height).toBeLessThan(slotBox.y + slotBox.height);
  });

  it('goes by the slot it was given into when the stick man holds two sheets: the letter is on its way to that slot, and only that slot waits for it', () => {
    const flying = { ...makePutAway(0.2), gave: { itemDefId: PAPER_ITEM_ID, slot: 2 } };
    const twoSheets: ItemSlot[] = [
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ];
    expect(findLeavingLetter(flying, twoSheets)).toBe(flying);
    // The sheet in the second slot was rolled while the letter flew: the first slot still holds
    // paper, and the letter is no longer on its way.
    const rolled = [twoSheets[0]!, { ...twoSheets[1]!, itemDefId: SPEAR_ITEM_ID }];
    expect(findLeavingLetter(flying, rolled)).toBeNull();
    // The first sheet arrived long ago and is shown as it is; only the second is held back.
    const arrivals = [
      { slot: 1, itemDefId: PAPER_ITEM_ID, arrivedFor: 60 },
      { slot: 2, itemDefId: PAPER_ITEM_ID, arrivedFor: 0.2 },
    ];
    expect(buildShownArrivals(arrivals, flying, flying)).toEqual([
      { slot: 2, landedFor: 0.2 - PUT_AWAY.seconds, isFlyingIn: true },
    ]);
  });

  it('is on its way until it has landed, and no longer once the paper it became is no longer in its slot', () => {
    const paperInSlot: ItemSlot[] = [{ slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true }];
    const flying = makePutAway(PUT_AWAY.seconds - 0.01);
    expect(findLeavingLetter(flying, paperInSlot)).toBe(flying);
    expect(findLeavingLetter(makePutAway(PUT_AWAY.seconds), paperInSlot)).toBeNull();
    expect(findLeavingLetter(makePutAway(60), paperInSlot)).toBeNull();
    expect(findLeavingLetter(undefined, paperInSlot)).toBeNull();
    // The key that uses the paper was pressed while it flew: the spear is in the slot, or, the
    // paper folded into the airplane, nothing is.
    const spearInSlot = [{ ...paperInSlot[0]!, itemDefId: SPEAR_ITEM_ID }];
    expect(findLeavingLetter(flying, spearInSlot)).toBeNull();
    const emptySlot = [{ ...paperInSlot[0]!, itemDefId: null, isSelected: false }];
    expect(findLeavingLetter(flying, emptySlot)).toBeNull();
    // A letter that gave nothing has no slot to wait for.
    const givingNothing = { ...flying, gave: null };
    expect(findLeavingLetter(givingNothing, spearInSlot)).toBe(givingNothing);
  });

  it('lands the paper in its slot when the sheet does: nothing of it is shown there before, and the ticks come after', () => {
    const flying = makePutAway(0.2);
    const arrival = { slot: 1, itemDefId: PAPER_ITEM_ID, arrivedFor: 0.2 };
    expect(buildShownArrivals([arrival], flying, flying)).toEqual([
      { slot: 1, landedFor: 0.2 - PUT_AWAY.seconds, isFlyingIn: true },
    ]);
    const landed = makePutAway(PUT_AWAY.seconds + 0.1);
    const [afterLanding] = buildShownArrivals(
      [{ ...arrival, arrivedFor: PUT_AWAY.seconds + 0.1 }],
      landed,
      null,
    );
    expect(afterLanding!.isFlyingIn).toBe(false);
    expect(afterLanding!.landedFor).toBeCloseTo(0.1);
  });

  it('shows what was made of the paper at once when the key that uses it was pressed while the sheet flew', () => {
    const flying = makePutAway(0.2);
    const made = { slot: 1, itemDefId: SPEAR_ITEM_ID, arrivedFor: 0.2 };
    expect(buildShownArrivals([made], flying, null)).toEqual([
      { slot: 1, landedFor: 0.2 - PUT_AWAY.seconds, isFlyingIn: false },
    ]);
  });

  it('shows any other arrival the moment the sim has it, and none once its ticks are rubbed out', () => {
    const pickedUp = { slot: 1, itemDefId: PAPER_ITEM_ID, arrivedFor: 0.1 };
    expect(buildShownArrivals([pickedUp], undefined, null)).toEqual([
      { slot: 1, landedFor: 0.1, isFlyingIn: false },
    ]);
    // A letter put away long before, or one that gave nothing, does not hold it back.
    expect(buildShownArrivals([pickedUp], makePutAway(30), null)[0]!.landedFor).toBe(0.1);
    const givingNothing = { ...makePutAway(0.1), gave: null };
    expect(buildShownArrivals([pickedUp], givingNothing, givingNothing)[0]).toEqual({
      slot: 1,
      landedFor: 0.1,
      isFlyingIn: false,
    });
    expect(buildShownArrivals([{ ...pickedUp, arrivedFor: 30 }], undefined, null)).toEqual([]);
  });

  it('leaves with its drawing as it was when the stick man looked up from it', () => {
    const early = buildStrokes({ ...makePutAway(0), readFor: 0 });
    const late = buildStrokes({ ...makePutAway(0), readFor: 3.5 });
    expect(late).not.toEqual(early);
    expect(late[0]).toEqual(early[0]);
  });

  it('is only its outline once it is folded, with no line inside, and takes under a second', () => {
    expect(buildStrokes(makePutAway(0.8 * PUT_AWAY.seconds))).toHaveLength(1);
    expect(PUT_AWAY.seconds).toBeGreaterThanOrEqual(0.4);
    expect(PUT_AWAY.seconds).toBeLessThan(1);
  });

  it('is folded the same and rubbed out where it is when it gave nothing: no flight', () => {
    const { sheet } = buildLetterSheetLayout(LETTER, CAMERA_SEES);
    const giving = makePutAway(0.2 * PUT_AWAY.seconds);
    expect(buildStrokes({ ...giving, gave: null })).toEqual(buildStrokes(giving));
    const measureLeftAt = (progress: number): number => {
      const left = buildStrokes({ ...makePutAway(progress * PUT_AWAY.seconds), gave: null });
      for (const point of left.flatMap((stroke) => stroke.points)) {
        // It stays where the folded sheet was.
        expect(point.x).toBeLessThan(sheet.x + sheet.width / 2 + ASKEW);
        expect(point.y).toBeLessThan(sheet.y + sheet.height / 2 + ASKEW);
      }
      return left.reduce((sum, stroke) => sum + measureLength(stroke), 0);
    };
    const whole = measureLeftAt(PUT_AWAY.secondFoldEnd);
    const halfGone = measureLeftAt((PUT_AWAY.secondFoldEnd + 1) / 2);
    expect(halfGone).toBeLessThan(whole * 0.6);
    expect(halfGone).toBeGreaterThan(whole * 0.4);
    expect(measureLeftAt(0.999)).toBeLessThan(whole * 0.05);
  });
});

// ---- Helpers ----

const CAMERA_SEES = { x: 40, y: -20, width: 1920, height: 1080 };
/** More than a sheet's outline is off a true rectangle, cut by hand as it is. */
const ASKEW = 12;
const LETTER = {
  words: {
    greeting: 'Dear stick man,',
    fact: 'Did you know paper can fly?',
    request: 'Fold me into one.',
    signOff: '— your letter',
  },
  recipeDefId: PAPER_AIRPLANE_RECIPE_ID,
};

/** The letter put away `putAwayFor` seconds ago, having become the paper in the first slot. */
function makePutAway(putAwayFor: number): LetterPutAwayView {
  return {
    defId: 300,
    ...LETTER,
    putAwayFor,
    readFor: 1,
    gave: { itemDefId: PAPER_ITEM_ID, slot: 1 },
  };
}

/** `leaving` as it is drawn on its way to the first slot, or rubbed out when it gave nothing. */
function buildPutAway(leaving: LetterPutAwayView): LetterPutAwayDrawing {
  const slotBox = leaving.gave ? getItemSlotBox(leaving.gave.slot, 1, CAMERA_SEES) : null;
  return buildLetterPutAway(leaving, { slotBox, seen: CAMERA_SEES });
}

/** Every line of `leaving` as it is drawn: those of the sheet, then those of the flap. */
function buildStrokes(leaving: LetterPutAwayView): Stroke[] {
  const drawing = buildPutAway(leaving);
  return [...drawing.sheet.strokes, ...drawing.flap.strokes];
}

function measureBox(strokes: readonly Stroke[]) {
  const points = strokes.flatMap((stroke) => stroke.points);
  const left = Math.min(...points.map((point) => point.x));
  const top = Math.min(...points.map((point) => point.y));
  return {
    left,
    top,
    width: Math.max(...points.map((point) => point.x)) - left,
    height: Math.max(...points.map((point) => point.y)) - top,
  };
}

/** How long the line of `stroke` is as it is given: an outline partly rubbed out is not closed. */
function measureLength(stroke: Stroke): number {
  let length = 0;
  for (let index = 1; index < stroke.points.length; index += 1) {
    length += Math.hypot(
      stroke.points[index]!.x - stroke.points[index - 1]!.x,
      stroke.points[index]!.y - stroke.points[index - 1]!.y,
    );
  }
  return length;
}
