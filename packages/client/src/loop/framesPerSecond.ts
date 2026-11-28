/**
 * How many frames a second are drawn, measured and not assumed: every frame is counted, and each
 * time `measuredOverMs` of real time has passed the count becomes the reading. View detail only,
 * for the dev build's reading on screen (`frameRate.ts`): the sim never hears of it.
 */
export interface FramesPerSecondCount {
  /** Counts a frame drawn at `nowMs`, a clock in milliseconds that only goes forward. */
  countFrame(nowMs: number): void;
  /**
   * The frames a second over the last stretch that was measured, or null until the first one is.
   */
  getFramesPerSecond(): number | null;
  /**
   * Forgets the stretch being measured, and keeps the reading: after a time in which no frame was
   * meant to be drawn (a hidden tab), which would otherwise read as a few very slow frames.
   */
  startOver(): void;
}

export function countFramesPerSecond(options: { measuredOverMs: number }): FramesPerSecondCount {
  let stretchStartedAtMs: number | undefined;
  let framesInStretch = 0;
  let framesPerSecond: number | null = null;
  return {
    countFrame(nowMs) {
      if (stretchStartedAtMs === undefined) {
        stretchStartedAtMs = nowMs;
        framesInStretch = 0;
        return;
      }
      framesInStretch += 1;
      const stretchMs = nowMs - stretchStartedAtMs;
      if (stretchMs >= options.measuredOverMs) {
        framesPerSecond = (framesInStretch * 1000) / stretchMs;
        stretchStartedAtMs = nowMs;
        framesInStretch = 0;
      }
    },
    getFramesPerSecond: () => framesPerSecond,
    startOver() {
      stretchStartedAtMs = undefined;
    },
  };
}
