import { buildWriting } from '../hud/handwriting';
import type { WorldRectangle } from './cameraView';
import type { Stroke } from './strokes';

/**
 * What every sheet has written on it besides its level: a page number in a corner for as long as
 * the level lasts. Where and how it is written is decided here.
 */

/**
 * The page number in the bottom right corner of what the level's camera sees, in world pixels. It
 * is as big on the screen however far the camera has pulled back: `seen.zoom` against `zoomAtRest`
 * says how much bigger to write it.
 */
export function buildPageNumberStrokes(input: {
  page: number;
  seen: WorldRectangle;
  zoomAtRest: number;
}): Stroke[] {
  const timesLarger = input.zoomAtRest / input.seen.zoom;
  const letterHeight = PAGE_NUMBER.letterHeight * timesLarger;
  const { width } = buildWriting(String(input.page), { position: { x: 0, y: 0 }, letterHeight });
  const position = {
    x: input.seen.x + input.seen.width - PAGE_NUMBER.margin * timesLarger - width,
    y: input.seen.y + input.seen.height - PAGE_NUMBER.margin * timesLarger - letterHeight,
  };
  return buildWriting(String(input.page), { position, letterHeight }).strokes;
}

// ---- Helpers ----

/**
 * Sizes on the screen at rest, in the HUD's pixels: the page number is as far from its corner as
 * the item slots are from theirs.
 */
const PAGE_NUMBER = { letterHeight: 46, margin: 56 } as const;

export const __testing__ = { PAGE_NUMBER };
