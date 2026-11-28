import Phaser from 'phaser';
import { MOVEMENT_PANEL_WIDTH } from './devCorner';
import { countFramesPerSecond } from './loop/framesPerSecond';

/** What a check can ask the frame rate reading: `window.__game.getFramesPerSecond()`. */
export interface FrameRateReading {
  /**
   * The frames a second the game drew over the last half second, as the page shows them rounded, or
   * null until the first half second was measured.
   */
  getFramesPerSecond(): number | null;
}

/**
 * Dev builds only: the frames a second the game draws, read in small type at the top of the page,
 * beside the movement panel, so that a slow frame rate is seen and not guessed at. Every frame
 * Phaser has rendered is counted against the browser's clock; Phaser's own `actualFps` is an
 * average that starts at 60 and takes seconds to follow.
 *
 * It is a page element over the canvas and not pencil on the HUD, on purpose: it is a tool like the
 * movement panel and not part of the game's look, drawing it costs the game no strokes (it would
 * otherwise slow what it measures), and it stays where it is and as large as it is whatever the
 * cameras do. View detail only: nothing of it reaches the sim.
 */
export function showFrameRate(game: Phaser.Game): FrameRateReading {
  const frames = countFramesPerSecond({ measuredOverMs: MEASURED_OVER_MS });
  const reading = document.createElement('div');
  reading.id = FRAME_RATE_ELEMENT_ID;
  Object.assign(reading.style, READING_STYLE);
  reading.textContent = getReadingText(null);
  document.body.append(reading);

  let shown: number | null = null;
  game.events.on(Phaser.Core.Events.POST_RENDER, () => {
    frames.countFrame(window.performance.now());
    const framesPerSecond = frames.getFramesPerSecond();
    if (framesPerSecond !== shown) {
      shown = framesPerSecond;
      reading.textContent = getReadingText(framesPerSecond);
    }
  });
  // A hidden tab draws no frames: the time it was hidden is not a slow frame.
  document.addEventListener('visibilitychange', () => frames.startOver());
  return { getFramesPerSecond: () => frames.getFramesPerSecond() };
}

// ---- Helpers ----

const FRAME_RATE_ELEMENT_ID = 'frame-rate';
/** Long enough to be read, short enough that a drop is seen at once. */
const MEASURED_OVER_MS = 500;

const READING_STYLE: Partial<CSSStyleDeclaration> = {
  position: 'fixed',
  top: '0',
  left: `${MOVEMENT_PANEL_WIDTH + 8}px`,
  padding: '4px 6px',
  font: '12px/16px ui-monospace, Menlo, Consolas, monospace',
  color: '#3a3a3a',
  background: 'rgba(243, 238, 226, 0.8)',
  // Never in the way of a click or a key meant for the game.
  pointerEvents: 'none',
  userSelect: 'none',
  whiteSpace: 'nowrap',
};

function getReadingText(framesPerSecond: number | null): string {
  return framesPerSecond === null ? '-- fps' : `${Math.round(framesPerSecond)} fps`;
}
