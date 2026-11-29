import type { HeldItemView, ItemSlot } from '@stickworld/sim';
import type { Stroke, StrokePoint } from '../render/strokes';
import { getRubbedOutSoFar, getWrittenSoFar } from '../render/strokes/partly';
import { PENCIL } from '../render/strokes/pencil';
import { buildStrokesInBox, getItemDrawing } from './itemDrawings';

/**
 * The item slots, drawn in pencil in the top right corner of the screen, small,
 * out of the way of what is written on the sheet and of the letter the stick man holds
 * up: a box per slot
 * with the item it holds inside, and a second, heavier
 * box around the one the stick man's hand is on, the selected one. While its items are put
 * away, both
 * hands on the airplane, every slot is drawn faint, in the pale pencil, and none has the second
 * box. What a slot holds is the sim's (`getItemSlots`), and so are which slot its hand is
 * on and whether the slots are put away (`getHeldItem`); only where and how it is drawn is
 * decided here.
 *
 * A slot that an item has just arrived in is marked for a moment: a few short
 * ticks around its box, drawn and then rubbed out. When it arrived is the sim's
 * (`getItemArrivals`); what arrives by flying in (the letter that is put away)
 * lands a little later than the sim has it, and until then the slot shows nothing.
 *
 * A slot has no number written under it: with one slot the key that selects
 * it is never needed, and a "1" under the box read as how many the stick man has. When
 * there are several slots, say which key is which some other way.
 */

/** A rectangle of the HUD, in the HUD camera's world pixels. */
export interface Rectangle {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Where slot number `slot` (counted from 1) is drawn when the HUD camera sees `seen`: a row from
 * the top right corner, the first slot in the corner and each next one to its left.
 */
export function getItemSlotBox(slot: number, seen: Rectangle): Rectangle {
  const rightOffset =
    SLOT_LAYOUT.margin + SLOT_LAYOUT.side + (slot - 1) * (SLOT_LAYOUT.side + SLOT_LAYOUT.spacing);
  return {
    x: seen.x + seen.width - rightOffset,
    y: seen.y + SLOT_LAYOUT.margin,
    width: SLOT_LAYOUT.side,
    height: SLOT_LAYOUT.side,
  };
}

/** An item on its way into a slot or just arrived in it, as the HUD shows it. */
export interface ShownArrival {
  /** The slot's number, counted from 1. */
  readonly slot: number;
  /**
   * How long ago it landed in the slot on screen, in seconds: what the ticks around the slot are
   * timed by. Negative before it lands.
   */
  readonly landedFor: number;
  /** True while it is still on its way there on screen: the slot shows nothing of it yet. */
  readonly isFlyingIn: boolean;
}

/** What `buildItemSlotStrokes` is told beside the slots and what the camera sees. */
export interface ItemSlotOptions {
  /** The slot the stick man's hand is on and whether the slots are put away (`getHeldItem`). */
  readonly heldItem: HeldItemView;
  /** The items on their way into a slot or just landed in one. None when left out. */
  readonly arrivals?: readonly ShownArrival[];
}

/**
 * The strokes that draw `slots` when the HUD camera sees `seen`. For each slot, in this order: its
 * box, the item it holds, the second box when it is the one the stick man's hand is on
 * (`options.heldItem`, what `getHeldItem` gave), and last the ticks around it while
 * `options.arrivals` has it as just landed. Put away, every slot is drawn in the pale pencil.
 */
export function buildItemSlotStrokes(
  slots: readonly ItemSlot[],
  seen: Rectangle,
  options: ItemSlotOptions,
): Stroke[] {
  const arrivals = options.arrivals ?? [];
  // The pale pencil while the slots are put away. A stroke that names none is graphite.
  const pencil: Pick<Stroke, 'colour'> = options.heldItem.isPutAway ? { colour: 'pale' } : {};
  return slots.flatMap((itemSlot) => {
    const box = getItemSlotBox(itemSlot.slot, seen);
    const arrival = arrivals.find((candidate) => candidate.slot === itemSlot.slot);
    const isItemShown = itemSlot.itemDefId !== null && arrival?.isFlyingIn !== true;
    const strokes: Stroke[] = [
      { points: getCorners(box), thickness: PENCIL.thickness, isClosed: true },
      ...(isItemShown ? buildStrokesInBox(box, getItemDrawing(itemSlot.itemDefId)) : []),
      ...(itemSlot.slot === options.heldItem.slot
        ? [
            {
              points: getCorners(growBy(box, SLOT_LAYOUT.selectedOutset)),
              thickness: PENCIL.thickness * SLOT_LAYOUT.selectedWeight,
              isClosed: true,
            },
          ]
        : []),
      ...(arrival === undefined ? [] : buildArrivalTicks(box, arrival.landedFor)),
    ];
    return strokes.map((stroke) => ({ ...stroke, ...pencil }));
  });
}

/**
 * True while a slot whose item landed `landedFor` seconds ago still shows something of it: the item
 * on its way, or the ticks.
 */
export function isArrivalShown(landedFor: number): boolean {
  return (
    landedFor < ARRIVAL_TICKS.drawSeconds + ARRIVAL_TICKS.staySeconds + ARRIVAL_TICKS.rubOutSeconds
  );
}

// ---- Helpers ----

/**
 * Sizes in the HUD camera's world pixels, which are the level's: the HUD is drawn at the level's
 * zoom, so its pencil is the same weight.
 */
const SLOT_LAYOUT = {
  /** From the corner of the screen to the first slot. */
  margin: 48,
  /**
   * A little larger than the box of a key in a prompt: it is there to be glanced at, not looked at.
   */
  side: 72,
  /** Between two slots. */
  spacing: 24,
  /** How far outside a slot's box the selected slot's second box is. */
  selectedOutset: 9,
  /** How much heavier than a usual line the second box is. */
  selectedWeight: 1.5,
} as const;

/** The four corners of `box`, starting at the top left, the way a hand draws a square. */
function getCorners(rectangle: Rectangle): StrokePoint[] {
  return [
    { x: rectangle.x, y: rectangle.y },
    { x: rectangle.x + rectangle.width, y: rectangle.y },
    { x: rectangle.x + rectangle.width, y: rectangle.y + rectangle.height },
    { x: rectangle.x, y: rectangle.y + rectangle.height },
  ];
}

/**
 * The ticks around `box` for an item that landed in it `landedFor` seconds ago: none before it
 * lands, drawn one after the other, left for a moment, and rubbed out in the order they were drawn.
 */
function buildArrivalTicks(box: Rectangle, landedFor: number): readonly Stroke[] {
  const isMarked = landedFor >= 0 && isArrivalShown(landedFor);
  if (!isMarked) {
    return [];
  }
  const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const ticks = Array.from({ length: ARRIVAL_TICKS.count }, (_, index): Stroke => {
    const angle = ARRIVAL_TICKS.firstAngle + (index / ARRIVAL_TICKS.count) * 2 * Math.PI;
    const direction = { x: Math.cos(angle), y: Math.sin(angle) };
    // From the square around the box, not a circle: every tick starts as far from its side.
    const startDistance =
      (box.width / 2 + ARRIVAL_TICKS.gap) / Math.max(Math.abs(direction.x), Math.abs(direction.y));
    const getPointAt = (distance: number): StrokePoint => ({
      x: centre.x + direction.x * distance,
      y: centre.y + direction.y * distance,
    });
    return {
      points: [getPointAt(startDistance), getPointAt(startDistance + ARRIVAL_TICKS.length)],
      thickness: PENCIL.thickness,
    };
  });
  const written = getWrittenSoFar(ticks, landedFor / ARRIVAL_TICKS.drawSeconds);
  const rubbedOutFor = landedFor - ARRIVAL_TICKS.drawSeconds - ARRIVAL_TICKS.staySeconds;
  return getRubbedOutSoFar(written, rubbedOutFor / ARRIVAL_TICKS.rubOutSeconds);
}

/**
 * The ticks that mark a slot an item has just arrived in. World pixels of the HUD camera, radians
 * and seconds.
 */
const ARRIVAL_TICKS = {
  count: 8,
  /** Where the first one points: none of them straight along a side of the box. */
  firstAngle: Math.PI / 8,
  /** From the box, and past the second box of a selected slot, to where a tick starts. */
  gap: 20,
  length: 16,
  drawSeconds: 0.12,
  staySeconds: 0.28,
  rubOutSeconds: 0.22,
} as const;

function growBy(rectangle: Rectangle, outset: number): Rectangle {
  return {
    x: rectangle.x - outset,
    y: rectangle.y - outset,
    width: rectangle.width + 2 * outset,
    height: rectangle.height + 2 * outset,
  };
}

export const __testing__ = { ARRIVAL_TICKS };
