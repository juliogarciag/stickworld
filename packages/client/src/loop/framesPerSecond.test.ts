import { describe, expect, it } from 'vitest';
import { countFramesPerSecond } from './framesPerSecond';

describe('countFramesPerSecond', () => {
  it('has no reading until a whole stretch was measured', () => {
    const count = countFramesPerSecond({ measuredOverMs: 500 });
    expect(count.getFramesPerSecond()).toBeNull();
    drawFrames(count, { startMs: 0, everyMs: 10, frames: 50 });
    expect(count.getFramesPerSecond()).toBeNull();
  });

  it('reads the frames drawn a second once a stretch is over', () => {
    const count = countFramesPerSecond({ measuredOverMs: 500 });
    drawFrames(count, { startMs: 0, everyMs: 10, frames: 51 });
    expect(count.getFramesPerSecond()).toBeCloseTo(100, 6);
  });

  it('reads a slower frame rate with the next stretch, and keeps the reading in between', () => {
    const count = countFramesPerSecond({ measuredOverMs: 500 });
    drawFrames(count, { startMs: 0, everyMs: 10, frames: 51 });
    drawFrames(count, { startMs: 550, everyMs: 50, frames: 9 });
    expect(count.getFramesPerSecond()).toBeCloseTo(100, 6);
    count.countFrame(1000);
    expect(count.getFramesPerSecond()).toBeCloseTo(20, 6);
  });

  it('measures over the time that passed, not over the time asked for', () => {
    const count = countFramesPerSecond({ measuredOverMs: 500 });
    count.countFrame(0);
    count.countFrame(2000);
    expect(count.getFramesPerSecond()).toBeCloseTo(0.5, 6);
  });

  it('does not count the time before it was started over, and keeps the reading', () => {
    const count = countFramesPerSecond({ measuredOverMs: 500 });
    drawFrames(count, { startMs: 0, everyMs: 10, frames: 51 });
    count.countFrame(510);
    count.startOver();
    // A minute with no frame, as in a hidden tab.
    drawFrames(count, { startMs: 60_000, everyMs: 10, frames: 50 });
    expect(count.getFramesPerSecond()).toBeCloseTo(100, 6);
    count.countFrame(60_500);
    expect(count.getFramesPerSecond()).toBeCloseTo(100, 6);
  });
});

// ---- Helpers ----

function drawFrames(
  count: ReturnType<typeof countFramesPerSecond>,
  frames: { startMs: number; everyMs: number; frames: number },
): void {
  for (let frame = 0; frame < frames.frames; frame += 1) {
    count.countFrame(frames.startMs + frame * frames.everyMs);
  }
}
