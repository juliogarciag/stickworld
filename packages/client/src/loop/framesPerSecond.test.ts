import { describe, expect, it } from 'vitest';
import { createFramesPerSecondCount } from './framesPerSecond';

describe('createFramesPerSecondCount', () => {
  it('has no reading until a whole window was measured', () => {
    const frameCount = createFramesPerSecondCount({ windowMs: 500 });
    expect(frameCount.getFramesPerSecond()).toBeNull();
    countFrames(frameCount, { startMs: 0, everyMs: 10, frames: 50 });
    expect(frameCount.getFramesPerSecond()).toBeNull();
  });

  it('reads the frames drawn a second once a window is over', () => {
    const frameCount = createFramesPerSecondCount({ windowMs: 500 });
    countFrames(frameCount, { startMs: 0, everyMs: 10, frames: 51 });
    expect(frameCount.getFramesPerSecond()).toBeCloseTo(100, 6);
  });

  it('reads a slower frame rate with the next window, and keeps the reading in between', () => {
    const frameCount = createFramesPerSecondCount({ windowMs: 500 });
    countFrames(frameCount, { startMs: 0, everyMs: 10, frames: 51 });
    countFrames(frameCount, { startMs: 550, everyMs: 50, frames: 9 });
    expect(frameCount.getFramesPerSecond()).toBeCloseTo(100, 6);
    frameCount.countFrame(1000);
    expect(frameCount.getFramesPerSecond()).toBeCloseTo(20, 6);
  });

  it('measures over the time that passed, not over the time asked for', () => {
    const frameCount = createFramesPerSecondCount({ windowMs: 500 });
    frameCount.countFrame(0);
    frameCount.countFrame(2000);
    expect(frameCount.getFramesPerSecond()).toBeCloseTo(0.5, 6);
  });

  it('does not count the time before it was started over, and keeps the reading', () => {
    const frameCount = createFramesPerSecondCount({ windowMs: 500 });
    countFrames(frameCount, { startMs: 0, everyMs: 10, frames: 51 });
    frameCount.countFrame(510);
    frameCount.startOver();
    // A minute with no frame, as in a hidden tab.
    countFrames(frameCount, { startMs: 60_000, everyMs: 10, frames: 50 });
    expect(frameCount.getFramesPerSecond()).toBeCloseTo(100, 6);
    frameCount.countFrame(60_500);
    expect(frameCount.getFramesPerSecond()).toBeCloseTo(100, 6);
  });
});

// ---- Helpers ----

function countFrames(
  frameCount: ReturnType<typeof createFramesPerSecondCount>,
  timing: { startMs: number; everyMs: number; frames: number },
): void {
  for (let frame = 0; frame < timing.frames; frame += 1) {
    frameCount.countFrame(timing.startMs + frame * timing.everyMs);
  }
}
