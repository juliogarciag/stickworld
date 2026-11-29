import type { AirplaneView, Point } from '@stickworld/sim';
import type { Stroke } from './strokes';
import { PENCIL } from './strokes/pencil';
import { convertToPixels } from './units';

/**
 * The paper airplane in the world as pencil strokes: a dart seen from the
 * side. Where it is, what is happening to it and where its nose points as it
 * flies come from the sim; how it is folded, how it gets from the floor to
 * the stick man's hands and how it noses down as it falls are decided here.
 */

/** The airplane as it is drawn this frame. */
export interface ShownAirplane {
  /** The middle of its underside, in metres. */
  readonly position: Point;
  readonly facing: 1 | -1;
  readonly length: number;
  readonly height: number;
  /** How far its nose points down, in radians; negative when it points up. */
  readonly noseDown: number;
}

/**
 * Returns a function to call every frame with the airplane as the sim has it
 * and the seconds since the last frame. It gives the airplane to draw: the
 * sim's, except that it takes a moment to get from the floor to over the stick man's head
 * and back, where the sim moves it in one tick, and that its nose takes a
 * moment to turn when the sim turns it at once (a stall, a landing). Once it
 * has caught up it is exactly where the sim says, and while it flies or lands
 * it always is: the stick man sits in it. View detail only.
 */
export function easeAirplanesOverTime(): (
  airplane: AirplaneView | undefined,
  seconds: number,
) => ShownAirplane | undefined {
  let shown: { madeAtTick: number; position: Point; noseDown: number } | undefined;
  return (airplane, seconds) => {
    if (!airplane) {
      shown = undefined;
      return undefined;
    }
    const noseDown = getNoseDown(airplane);
    // Another airplane than the one shown so far (a level that started again has a new one on the
    // tick after the old) is not eased from where that one was: it is where the sim has it.
    const previous = shown?.madeAtTick === airplane.madeAtTick ? shown : undefined;
    if (previous) {
      const isInHands = airplane.state === 'resting' || airplane.state === 'carried';
      // Handled, it follows at its own pace; falling, it also keeps up with however fast it falls;
      // flying and landing it is where the sim says.
      const reach = seconds * (HANDLING.speed + airplane.speed + Math.abs(airplane.verticalSpeed));
      const shouldEaseToPosition = isInHands || airplane.state === 'falling';
      const position = shouldEaseToPosition
        ? moveTowards(previous.position, airplane.position, reach)
        : airplane.position;
      const turn = seconds * HANDLING.noseTurnRate;
      shown = {
        madeAtTick: airplane.madeAtTick,
        position,
        noseDown: previous.noseDown + Math.max(-turn, Math.min(turn, noseDown - previous.noseDown)),
      };
    } else {
      shown = { madeAtTick: airplane.madeAtTick, position: airplane.position, noseDown };
    }
    return {
      position: shown.position,
      facing: airplane.facing,
      length: airplane.length,
      height: airplane.height,
      noseDown: shown.noseDown,
    };
  };
}

/**
 * How far above its underside the point is that the airplane is drawn turning about, in metres: its
 * middle. What sits in it turns about the same point.
 */
export function getPivotHeight(airplane: { height: number }): number {
  return airplane.height / 2;
}

/**
 * The strokes that draw the airplane, in world pixels: its outline, and the fold along its middle.
 */
export function buildAirplaneStrokes(airplane: ShownAirplane): Stroke[] {
  const middle = {
    x: airplane.position.x,
    y: airplane.position.y - getPivotHeight({ height: airplane.height }),
  };
  const getPartAt = (offset: { distanceAlong: number; up: number }): Point => {
    const flat = {
      x: airplane.position.x + airplane.facing * offset.distanceAlong * airplane.length,
      y: airplane.position.y - offset.up * airplane.height,
    };
    const angle = airplane.facing * airplane.noseDown;
    const x = flat.x - middle.x;
    const y = flat.y - middle.y;
    return {
      x: convertToPixels(middle.x + x * Math.cos(angle) - y * Math.sin(angle)),
      y: convertToPixels(middle.y + x * Math.sin(angle) + y * Math.cos(angle)),
    };
  };
  return [
    {
      points: [DART.nose, DART.tailTop, DART.fold, DART.keel].map(getPartAt),
      thickness: PENCIL.thickness,
      isClosed: true,
    },
    { points: [DART.nose, DART.fold].map(getPartAt), thickness: PENCIL.thickness },
  ];
}

// ---- Helpers ----

/**
 * Where its nose points for what it is doing, in radians down: where the sim points it while it
 * flies, further down the faster it falls, level otherwise.
 */
function getNoseDown(airplane: AirplaneView): number {
  if (airplane.state === 'flying') {
    return -airplane.pitch;
  }
  if (airplane.state === 'falling') {
    return Math.min(HANDLING.mostNoseDown, airplane.verticalSpeed * HANDLING.noseDownPerSpeed);
  }
  return 0;
}

/**
 * The dart from the side: `along` is a share of its length from its middle towards the nose, `up` a
 * share of its height from its underside.
 */
const DART = {
  nose: { distanceAlong: 0.5, up: 0.2 },
  tailTop: { distanceAlong: -0.5, up: 1 },
  /** Where the wing meets the body at the tail. */
  fold: { distanceAlong: -0.42, up: 0.48 },
  /** The back of the keel it rests on. */
  keel: { distanceAlong: -0.3, up: 0 },
} as const;

const HANDLING = {
  /**
   * How fast it goes between the floor and the stick man's hands, in metres per second. Faster than
   * the stick man walks, so it catches up with the stick man and then stays exactly where the sim
   * says.
   */
  speed: 8,
  /**
   * How far its nose goes down for each metre per second it falls, in radians, and the most it
   * does.
   */
  noseDownPerSpeed: 0.16,
  mostNoseDown: 1.1,
  /**
   * How fast its nose turns to where it should point, in radians per second: faster than it is ever
   * steered, so in flight it is exactly where the sim points it.
   */
  noseTurnRate: 5,
} as const;

/** `from` moved towards `to` by at most `step`: `to` itself when it is within reach. */
function moveTowards(start: Point, end: Point, step: number): Point {
  const distance = Math.hypot(end.x - start.x, end.y - start.y);
  if (distance <= step) {
    return end;
  }
  return {
    x: start.x + ((end.x - start.x) * step) / distance,
    y: start.y + ((end.y - start.y) * step) / distance,
  };
}
