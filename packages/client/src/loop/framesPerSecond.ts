/**
 * How many frames a second are drawn, measured and not assumed: every frame is counted, and each
 * time `windowMs` of real time has passed the count becomes the reading. View detail only, for the
 * dev build's reading on the page (`frameRate.ts`): the sim never hears of it.
 */
export interface FramesPerSecondCount {
  /** Counts a frame drawn at `nowMs`, a clock in milliseconds that only goes forward. */
  countFrame(nowMs: number): void;
  /**
   * The frames a second over the last window that was measured, or null until the first one is. A
   * window ends with the first frame `windowMs` or more after it began, so with slow frames it is
   * longer than `windowMs`.
   */
  getFramesPerSecond(): number | null;
  /**
   * Forgets the window being measured, and keeps the reading: after a time in which no frame was
   * meant to be drawn (a hidden tab), which would otherwise read as a few very slow frames.
   */
  startOver(): void;
}

export function createFramesPerSecondCount(options: { windowMs: number }): FramesPerSecondCount {
  let windowStartMs: number | undefined;
  let framesInWindow = 0;
  let framesPerSecond: number | null = null;
  return {
    countFrame(nowMs) {
      // The first frame only opens the window: frames are counted by the time between them.
      if (windowStartMs === undefined) {
        windowStartMs = nowMs;
        framesInWindow = 0;
        return;
      }
      framesInWindow += 1;
      const elapsedMs = nowMs - windowStartMs;
      if (elapsedMs >= options.windowMs) {
        framesPerSecond = (framesInWindow * 1000) / elapsedMs;
        windowStartMs = nowMs;
        framesInWindow = 0;
      }
    },
    getFramesPerSecond: () => framesPerSecond,
    startOver() {
      windowStartMs = undefined;
    },
  };
}
