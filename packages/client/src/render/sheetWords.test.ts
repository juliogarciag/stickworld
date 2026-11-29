import { describe, expect, it } from 'vitest';
import { __testing__, buildPageNumberStrokes } from './sheetWords';

describe('the page number', () => {
  it('is in the bottom right corner of what the camera sees', () => {
    const points = buildPageNumberStrokes({ page: 3, seen: SEEN, zoomAtRest: SEEN.zoom }).flatMap(
      (stroke) => stroke.points,
    );
    expect(Math.max(...points.map((point) => point.x))).toBeCloseTo(
      SEEN.x + SEEN.width - PAGE_NUMBER.margin,
      6,
    );
    expect(Math.max(...points.map((point) => point.y))).toBeCloseTo(
      SEEN.y + SEEN.height - PAGE_NUMBER.margin,
      6,
    );
    expect(Math.min(...points.map((point) => point.y))).toBeCloseTo(
      SEEN.y + SEEN.height - PAGE_NUMBER.margin - PAGE_NUMBER.letterHeight,
      6,
    );
  });

  it('is as big on the screen when the camera has pulled back: twice as far away it is written twice as large', () => {
    const pulledBack = {
      x: SEEN.x,
      y: SEEN.y,
      width: SEEN.width * 2,
      height: SEEN.height * 2,
      zoom: SEEN.zoom / 2,
    };
    const getPointsOnScreen = (seen: typeof SEEN): { x: number; y: number }[] =>
      buildPageNumberStrokes({ page: 12, seen, zoomAtRest: SEEN.zoom }).flatMap((stroke) =>
        stroke.points.map((point) => ({
          x: (point.x - seen.x) * seen.zoom,
          y: (point.y - seen.y) * seen.zoom,
        })),
      );
    expect(getPointsOnScreen(pulledBack)).toEqual(
      getPointsOnScreen(SEEN).map((point) => ({
        x: expect.closeTo(point.x, 6),
        y: expect.closeTo(point.y, 6),
      })),
    );
  });
});

// ---- Helpers ----

const { PAGE_NUMBER } = __testing__;
const SEEN = { x: 40, y: -20, width: 1920, height: 1080, zoom: 0.5 };
