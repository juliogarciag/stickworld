import {
  AIRPLANE_ITEM_ID,
  PAPER_ITEM_ID,
  SPEAR_ITEM_ID,
  type HeldItemView,
  type ItemSlot,
} from '@stickworld/sim';
import type { Stroke, StrokePoint } from '../render/strokes';
import { PENCIL } from '../render/strokes/pencil';

/**
 * The item slots, drawn in pencil in the top right corner of the screen, small,
 * out of the way of what is written on the sheet and of the letter the stick man holds
 * up: a box per slot
 * with the item it holds inside, and a second, heavier
 * box around the one whose item is in the stick man's hand. While its items are put away, both
 * hands on the airplane, every slot is drawn faint, in the pale pencil, and none has the second
 * box. What a slot holds is the sim's (`getItemSlots`), and so are which slot's item is in its
 * hand and whether the slots are put away (`getHeldItem`); only where and how it is drawn is
 * decided here.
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

/**
 * The strokes that draw `slots` when the HUD camera sees `seen`. For each slot, in this order: its
 * box, the item it holds, and last the second box when its item is the one in the stick man's
 * hand (`heldItem`, what `getHeldItem` gave). Put away, every slot is drawn in the pale pencil.
 */
export function buildItemSlotStrokes(
  slots: readonly ItemSlot[],
  seen: Rectangle,
  heldItem: HeldItemView,
): Stroke[] {
  // Graphite, or the pale pencil while the slots are put away.
  const pencil = heldItem.isPutAway ? PUT_AWAY_PENCIL : GRAPHITE;
  return slots.flatMap((itemSlot) => {
    const box = getItemSlotBox(itemSlot.slot, seen);
    const buildStrokeIn = (shape: UnitPath): Stroke => ({
      points: shape.map((point) => getPointIn(box, point)),
      thickness: PENCIL.thickness,
      ...pencil,
    });
    return [
      { points: getCorners(box), thickness: PENCIL.thickness, isClosed: true, ...pencil },
      ...(itemSlot.itemDefId === null
        ? []
        : (ITEM_DRAWINGS[itemSlot.itemDefId] ?? UNKNOWN_ITEM)
      ).map(buildStrokeIn),
      ...(itemSlot.slot === heldItem.slot
        ? [
            {
              points: getCorners(growBy(box, SLOT_LAYOUT.selectedOutset)),
              thickness: PENCIL.thickness * SLOT_LAYOUT.selectedWeight,
              isClosed: true,
            },
          ]
        : []),
    ];
  });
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

/** The pencil the slots are drawn in: graphite when a stroke names none. */
const GRAPHITE: Pick<Stroke, 'colour'> = {};
const PUT_AWAY_PENCIL: Pick<Stroke, 'colour'> = { colour: 'pale' };

/**
 * A path in shares of a slot's box: (0, 0) is its top left corner and (1, 1) its bottom right. A
 * point may lie outside.
 */
type UnitPath = readonly StrokePoint[];

/** How each item looks in a slot, by its def id. */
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

/** An item with no drawing yet still shows the slot is not empty: a cross. */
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

/** The four corners of `box`, starting at the top left, the way a hand draws a square. */
function getCorners(rectangle: Rectangle): StrokePoint[] {
  return [
    { x: rectangle.x, y: rectangle.y },
    { x: rectangle.x + rectangle.width, y: rectangle.y },
    { x: rectangle.x + rectangle.width, y: rectangle.y + rectangle.height },
    { x: rectangle.x, y: rectangle.y + rectangle.height },
  ];
}

function growBy(rectangle: Rectangle, outset: number): Rectangle {
  return {
    x: rectangle.x - outset,
    y: rectangle.y - outset,
    width: rectangle.width + 2 * outset,
    height: rectangle.height + 2 * outset,
  };
}
