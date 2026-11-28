import Phaser from 'phaser';
import { MOVEMENT_PANEL_TITLE_HEIGHT, MOVEMENT_PANEL_WIDTH } from './devCorner';
import { createFramesPerSecondCount } from './loop/framesPerSecond';

/** What a check can ask the frame rate reading: `window.__game.getFramesPerSecond()`. */
export interface FrameRateReading {
  /**
   * The frames a second the game drew over the last window measured (half a second, or more when
   * frames are slow), which the page shows rounded, or null until the first window was measured.
   */
  getFramesPerSecond(): number | null;
}

/**
 * Dev builds only: the frames a second the game draws, read in small type at the right end of the
 * movement panel's title bar, so that a slow frame rate is seen and not guessed at. Every frame
 * Phaser has rendered is counted against the browser's clock; Phaser's own `actualFps` is an
 * average that starts at 60 and takes seconds to follow.
 *
 * It is a page element over the canvas and not pencil on the HUD, on purpose: it is a tool like the
 * movement panel and not part of the game's look, and drawing it costs the game no strokes, which
 * would slow what it measures. In the panel's title bar it takes no room of its own, so it is clear
 * of everything the HUD and the sheet show in a window of any size. View detail only: nothing of
 * it reaches the sim.
 *
 * It shows the last window measured: a game that stops drawing altogether keeps the last number.
 */
export function showFrameRate(game: Phaser.Game): FrameRateReading {
  const frameCount = createFramesPerSecondCount({ windowMs: WINDOW_MS });
  const element = document.createElement('div');
  element.id = FRAME_RATE_ELEMENT_ID;
  Object.assign(element.style, ELEMENT_STYLE);
  element.textContent = getReadingText(null);
  document.body.append(element);

  let shownFramesPerSecond: number | null = null;
  game.events.on(Phaser.Core.Events.POST_RENDER, () => {
    frameCount.countFrame(window.performance.now());
    const framesPerSecond = frameCount.getFramesPerSecond();
    if (framesPerSecond !== shownFramesPerSecond) {
      shownFramesPerSecond = framesPerSecond;
      element.textContent = getReadingText(framesPerSecond);
    }
  });
  // A hidden tab draws no frames: the time it was hidden is not a slow frame.
  document.addEventListener('visibilitychange', () => frameCount.startOver());
  return { getFramesPerSecond: () => frameCount.getFramesPerSecond() };
}

// ---- Helpers ----

const FRAME_RATE_ELEMENT_ID = 'frame-rate';
/** Long enough to be read, short enough that a drop is seen at once. */
const WINDOW_MS = 500;

/**
 * The colours are the title bar's own (lil-gui's), so the reading looks part of it, and is still
 * read on the paper should the panel not be there.
 */
const ELEMENT_STYLE: Partial<CSSStyleDeclaration> = {
  position: 'fixed',
  top: '0',
  right: `calc(100% - ${MOVEMENT_PANEL_WIDTH}px)`,
  height: `${MOVEMENT_PANEL_TITLE_HEIGHT}px`,
  padding: '0 8px',
  font: `11px/${MOVEMENT_PANEL_TITLE_HEIGHT}px ui-monospace, Menlo, Consolas, monospace`,
  color: '#ebebeb',
  background: '#111111',
  // Over the panel, which lil-gui puts at 1001.
  zIndex: '1002',
  // A click on it is a click on the title bar under it, and no key is ever its own.
  pointerEvents: 'none',
  userSelect: 'none',
  whiteSpace: 'nowrap',
};

function getReadingText(framesPerSecond: number | null): string {
  return framesPerSecond === null ? '-- fps' : `${Math.round(framesPerSecond)} fps`;
}
