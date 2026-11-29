import type { FloorSegment, Point } from '../../content/levels/types';
import { STICK_MAN_HEIGHT } from '../../content/tuning';
import type { Feature } from '../../core/feature';
import type { Sim } from '../../core/sim';
import { startCarrying, stopCarrying, getPlayerBody, isPlayerStruck } from '../player/body';
import { getFloorHeightAt, getLowestFloorHeight } from '../player/floor';
import type { SteerDirection } from './commands';
import { AIRPLANE } from './defs';
import { boardAndLaunch, moveOneTick } from './flight';
import { airplaneSlice, hasBoardedSlice, type AirplaneState } from './state';

/**
 * The paper airplane, which is only ever a thing in the world: no slot holds it (ADR 0013). It
 * is made over the stick man's head, carried, when the paper is folded
 * (`putNewAirplaneOverHead`), and lying on the floor when a level gives it back
 * (`putNewAirplaneOnFloor`); interacting puts it down in front of the stick man, and
 * interacting next to it lifts it over the stick man's head. There is one at a time. It
 * rests wherever its
 * middle has floor under it, so near the end of a line it sits on the edge
 * with its nose out. Put down too far past the edge, or still over the stick man's head
 * when the stick man drops off one, it falls and is lost. Where it sits on an edge with
 * its nose over a gap, interacting boards it: the stick man sits down in it and it
 * glides, steered by `'airplane/steer'` (`flight.ts`). Plain arithmetic on
 * the level's floor segments, no physics.
 */
export const airplaneFeature: Feature = {
  name: 'airplane',
  slices: [airplaneSlice, hasBoardedSlice],

  handleCommand(sim, command) {
    const { type, direction } = command as { type: string; direction?: unknown };
    const isSteerCommand = type === 'airplane/steer' && isSteerDirection(direction);
    if (isSteerCommand) {
      sim.getStateOf(airplaneSlice).steering = direction;
    }
  },

  update(sim) {
    const airplane = sim.getStateOf(airplaneSlice);
    if (!airplane.isInWorld) {
      return;
    }
    const player = getPlayerBody(sim);
    const floorLevel = getLowestFloorHeight(sim.levelDef.floor);
    if (airplane.isCarried) {
      // In the air below the floor the stick man is on the stick man's way down a gap or off the
      // paper: the stick man lets go of it. Struck down, it lets go of it too.
      const isFallingBelowFloor = !player.isOnFloor && player.y > floorLevel;
      const hasLostGrip = isFallingBelowFloor || isPlayerStruck(sim);
      if (hasLostGrip) {
        letFall(airplane);
        stopCarrying(sim);
      } else {
        carryOverhead(sim);
      }
    }
    moveOneTick(sim);
  },
};

/**
 * True while there is an airplane in the world: over the stick man's head, on the floor, flying,
 * sliding or falling. False once it is lost, and before the stick man has made one.
 */
export function hasAirplane(sim: Sim): boolean {
  return sim.getStateOf(airplaneSlice).isInWorld;
}

/**
 * A new airplane is over the stick man's head, in both its hands, as one it has lifted is: what
 * folding the paper does. Nothing changes while there is an airplane in the world already: there
 * is one at a time.
 */
export function putNewAirplaneOverHead(sim: Sim): void {
  if (hasAirplane(sim)) {
    return;
  }
  makeNewAirplane(sim, { isCarried: true });
  startCarrying(sim);
  carryOverhead(sim);
}

/**
 * A new airplane lies on the floor at `position`, its nose to the right, to be lifted: what a
 * level that gives the airplane back does, where its letter was. It lies on the floor line under
 * that place, whatever height `position` says. Nothing changes while there is an airplane in the
 * world already, nor where there is no floor under `position` to lay it on.
 */
export function putNewAirplaneOnFloor(sim: Sim, position: Point): void {
  const floorHeight = getFloorHeightAt(sim.levelDef.floor, position.x);
  const canLayDown = !hasAirplane(sim) && floorHeight !== undefined;
  if (!canLayDown) {
    return;
  }
  makeNewAirplane(sim, { isCarried: false, x: position.x, y: floorHeight });
}

/**
 * True while the airplane rests on the floor with its nose out over a gap: where it is boarded
 * from. An airplane whose nose sticks out past the end of the paper, with no floor further on to
 * fly to, does not count: it is only lifted.
 */
export function isSittingOnEdge(sim: Sim): boolean {
  const airplane = sim.getStateOf(airplaneSlice);
  const isMoving = airplane.isFalling || airplane.isFlying || airplane.isSliding;
  const isLyingStill = airplane.isInWorld && !airplane.isCarried && !isMoving;
  if (!isLyingStill) {
    return false;
  }
  const { floor } = sim.levelDef;
  const nose = airplane.x + (airplane.facing * AIRPLANE.length) / 2;
  const hasFloorAhead = floor.some((segment) =>
    airplane.facing === 1 ? segment.start.x > nose : segment.end.x < nose,
  );
  return getFloorHeightAt(floor, nose) === undefined && hasFloorAhead;
}

/**
 * True while the stick man has an airplane that it has still to take to an edge: it is on the
 * floor away from an edge or over the stick man's head, the level has an edge to
 * fly from, and the stick man has not boarded one since the level started. It is true again when
 * the level starts again, a death included.
 */
export function hasYetToReachEdge(sim: Sim): boolean {
  const airplane = sim.getStateOf(airplaneSlice);
  const isInFlight =
    airplane.isInWorld && (airplane.isFlying || airplane.isFalling || airplane.isSliding);
  const isStillToBeTaken =
    !sim.getStateOf(hasBoardedSlice) && hasAirplane(sim) && !isInFlight && !isSittingOnEdge(sim);
  if (!isStillToBeTaken) {
    return false;
  }
  const { floor } = sim.levelDef;
  return floor.some((line) => floor.some((other) => other.start.x > line.end.x));
}

/**
 * True while the airplane sits on an edge, where it is boarded from, and the stick man has not
 * boarded one since the level started.
 */
export function isReadyToBoard(sim: Sim): boolean {
  return !sim.getStateOf(hasBoardedSlice) && isSittingOnEdge(sim);
}

/**
 * What interacting does with the airplane the stick man carries, for `features/world`: it is put
 * down in front of the stick man. An answer of its own, since what is in the stick man's hands
 * comes before everything that lies next to it, and the airplane on the floor after it
 * (`getAirplaneInteraction`).
 */
export function getCarriedAirplaneInteraction(sim: Sim) {
  const airplane = sim.getStateOf(airplaneSlice);
  const canPutDown = airplane.isInWorld && airplane.isCarried && getPlayerBody(sim).isOnFloor;
  if (!canPutDown) {
    return undefined;
  }
  return { means: 'putDown' as const, perform: () => putDownInFront(sim) };
}

/**
 * What interacting does with the airplane that lies next to the stick man, for `features/world`:
 * board it where it sits on an edge, or lift it anywhere else (ADR 0003).
 */
export function getAirplaneInteraction(sim: Sim) {
  const airplane = sim.getStateOf(airplaneSlice);
  const player = getPlayerBody(sim);
  const isMoving = airplane.isFalling || airplane.isFlying || airplane.isSliding;
  const isLyingWithinReach =
    airplane.isInWorld &&
    !airplane.isCarried &&
    !isMoving &&
    player.isOnFloor &&
    Math.abs(player.x - airplane.x) <= AIRPLANE.reach;
  if (!isLyingWithinReach) {
    return undefined;
  }
  if (isSittingOnEdge(sim)) {
    return { means: 'board' as const, perform: () => boardAndLaunch(sim) };
  }
  return {
    means: 'lift' as const,
    perform: () => {
      airplane.isCarried = true;
      startCarrying(sim);
      carryOverhead(sim);
    },
  };
}

// ---- Helpers ----

/** An airplane takes the place of none: at rest, with only `fields` other than a new one's. */
function makeNewAirplane(sim: Sim, fields: Partial<AirplaneState>): void {
  // Which way the player last asked to steer is the player's, not the airplane's: it is kept.
  const { steering } = sim.getStateOf(airplaneSlice);
  sim.setStateOf(airplaneSlice, {
    ...airplaneSlice.getInitialFor(sim.levelDef),
    steering,
    isInWorld: true,
    madeAtTick: sim.tick,
    ...fields,
  });
}

function isSteerDirection(value: unknown): value is SteerDirection {
  return value === -1 || value === 0 || value === 1;
}

/**
 * The airplane leaves the stick man's hands for the floor in front of the stick man, or for the
 * air past the end of it.
 */
function putDownInFront(sim: Sim): void {
  const airplane = sim.getStateOf(airplaneSlice);
  const player = getPlayerBody(sim);
  const { floor } = sim.levelDef;
  const middle = player.x + player.facing * AIRPLANE.putDownAhead;
  const resting = findRestingPlace(floor, { middle, facing: player.facing });
  stopCarrying(sim);
  airplane.isInWorld = true;
  airplane.isCarried = false;
  airplane.facing = player.facing;
  airplane.verticalSpeed = 0;
  airplane.speed = 0;
  airplane.x = resting ?? middle;
  airplane.y = getFloorHeightAt(floor, airplane.x) ?? player.y;
  airplane.isFalling = resting === undefined;
}

function carryOverhead(sim: Sim): void {
  const airplane = sim.getStateOf(airplaneSlice);
  const player = getPlayerBody(sim);
  airplane.x = player.x;
  airplane.y = player.y - STICK_MAN_HEIGHT - AIRPLANE.carriedAbove;
  airplane.facing = player.facing;
}

function letFall(airplane: AirplaneState): void {
  airplane.isCarried = false;
  airplane.isFalling = true;
  airplane.verticalSpeed = 0;
  airplane.speed = 0;
}

/**
 * Where the middle of an airplane put down at `middle`, nose towards `facing`, comes to rest, or
 * undefined when it falls. It rests where it is put when there is floor under its middle. A little
 * past the end of the line the stick man put it down from, it is pulled back to sit on that edge;
 * it is never pulled on to the far side of a gap.
 */
function findRestingPlace(
  floor: readonly FloorSegment[],
  airplane: { middle: number; facing: 1 | -1 },
): number | undefined {
  if (getFloorHeightAt(floor, airplane.middle) !== undefined) {
    return airplane.middle;
  }
  for (const segment of floor) {
    const edgeX = airplane.facing === 1 ? segment.end.x : segment.start.x;
    const overhang = (airplane.middle - edgeX) * airplane.facing;
    const isJustOverEdge = overhang > 0 && overhang <= AIRPLANE.edgeOverhangTolerance;
    if (isJustOverEdge) {
      return edgeX - airplane.facing * AIRPLANE.edgeInset;
    }
  }
  return undefined;
}

export const __testing__ = { findRestingPlace };
