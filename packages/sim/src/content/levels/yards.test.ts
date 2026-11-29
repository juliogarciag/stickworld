import { describe, expect, it } from 'vitest';
import type { Command } from '../../core/commands';
import { createSim } from '../../core/create';
import type { SimHandle } from '../../core/sim';
import { AIRPLANE } from '../../features/airplane/defs';
import { getAirplane } from '../../features/airplane/view';
import { LEVEL_END } from '../../features/flag/defs';
import { getFlag } from '../../features/flag/view';
import { getGame } from '../../features/game/view';
import { getItemSlots } from '../../features/inventory/view';
import { getLetters } from '../../features/letter/view';
import { getInteraction } from '../../features/world/view';
import { getStickMan } from '../../features/player/view';
import { TICK_RATE } from '../tuning';
import { airplaneYard } from './airplaneYard';
import { gapYard } from './gapYard';
import { levels } from './index';
import { walkYard } from './walkYard';

/**
 * The three yards that were the game's first levels: each is still finished the way it was, so
 * that the features' tests that play on them stand on something that is held. None is part of the
 * game: a flag reached in a yard leads nowhere.
 */
describe('the walk yard', () => {
  it('is finished by walking to the flag, which leads nowhere: the yard is not a level of the game', () => {
    const sim = createSim({ level: walkYard.id });
    walkUntilFlagIsReached(sim);
    expect(levels).not.toContain(walkYard);
    expect(getFlag(sim)).toMatchObject({ isReached: true, isFinalFlag: false });
    for (let tick = 0; tick < 3 * LEVEL_END.pauseBeforeNextLevel * TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(sim.level).toBe(walkYard.id);
    expect(getStickMan(sim).action).toBe('cheering');
    expect(getGame(sim)).toEqual({ isOver: false, isPlayAgainOffered: false });
  });
});

describe('the gap yard', () => {
  it('is finished by jumping its gap and walking to the flag', () => {
    const sim = createSim({ level: gapYard.id });
    walkTo(sim, GAP_TO_JUMP.start - 0.2);
    sim.step([WALK_RIGHT, JUMP]);
    stepUntil(sim, () => getStickMan(sim).action !== 'jumping');
    expect(getStickMan(sim).feet).toMatchObject({ y: 0 });
    expect(getStickMan(sim).feet.x).toBeGreaterThan(GAP_TO_JUMP.end);
    walkUntilFlagIsReached(sim);
  });

  it('is not finished by walking: the stick man falls into the gap and the yard starts again', () => {
    const sim = createSim({ level: gapYard.id });
    sim.step([WALK_RIGHT]);
    stepUntil(sim, () => getStickMan(sim).feet.y > 1);
    expect(getStickMan(sim).feet.x).toBeLessThan(GAP_TO_JUMP.end);
    stepUntil(sim, () => getStickMan(sim).feet.y === 0);
    expect(getStickMan(sim).feet).toEqual(gapYard.start);
    expect(getFlag(sim)!.isReached).toBe(false);
  });
});

describe('the airplane yard', () => {
  it('is finished the intended way: read the letter, fold the paper it gives, carry the airplane to the edge, put it down there, board it, climb for a moment, land and walk to the flag', () => {
    const sim = createSim({ level: airplaneYard.id });
    boardOnEdge(sim);
    sim.step([{ type: 'airplane/steer', direction: 1 }]);
    for (let tick = 0; tick < CLIMB_TICKS; tick += 1) {
      sim.step();
    }
    sim.step([{ type: 'airplane/steer', direction: 0 }]);
    stepUntil(sim, () => getStickMan(sim).action !== 'seated');
    expect(getStickMan(sim)).toMatchObject({ action: 'standing', feet: { y: 0 } });
    expect(getStickMan(sim).feet.x).toBeGreaterThan(GAP_TO_FLY.end);
    walkUntilFlagIsReached(sim);
  });

  it('is not finished by jumping its gap, nor by boarding and doing nothing: the yard starts again, the second time with a new airplane on the floor where its letter was and nothing in its slots', () => {
    const jumping = createSim({ level: airplaneYard.id });
    walkTo(jumping, GAP_TO_FLY.start - 0.2);
    jumping.step([WALK_RIGHT, JUMP]);
    stepUntil(jumping, () => getStickMan(jumping).feet.y > 1);
    expect(getStickMan(jumping).feet.x).toBeLessThan(GAP_TO_FLY.end);
    stepUntil(jumping, () => getStickMan(jumping).feet.y === 0);
    expect(getStickMan(jumping).feet).toEqual(airplaneYard.start);

    const gliding = createSim({ level: airplaneYard.id });
    const letterPosition = getLetters(gliding)[0]!.position;
    boardOnEdge(gliding);
    stepUntil(gliding, () => getStickMan(gliding).action !== 'seated');
    expect(getStickMan(gliding).feet).toEqual(airplaneYard.start);
    expect(getStickMan(gliding).isCarrying).toBe(false);
    expect(getAirplane(gliding)).toMatchObject({ state: 'resting', position: letterPosition });
    expect(getItemSlots(gliding)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });
});

// ---- Helpers ----

const WALK_RIGHT: Command = { type: 'player/walk', direction: 1 };
const STOP: Command = { type: 'player/walk', direction: 0 };
const JUMP: Command = { type: 'player/jump' };
const USE_ITEM: Command = { type: 'item/use' };
const INTERACT: Command = { type: 'world/interact' };

const GAP_TO_JUMP = { start: gapYard.floor[0]!.end.x, end: gapYard.floor[1]!.start.x };
const GAP_TO_FLY = { start: airplaneYard.floor[0]!.end.x, end: airplaneYard.floor[1]!.start.x };
/**
 * How long the nose is held up after boarding, in ticks: inside the window of climbs that cross a
 * gap of this length, which `starter.test.ts` holds for the Starter level's.
 */
const CLIMB_TICKS = 20;

function stepUntil(sim: SimHandle, isDone: () => boolean): void {
  for (let tick = 0; !isDone(); tick += 1) {
    if (tick > 3000) {
      throw new Error('never got there');
    }
    sim.step();
  }
}

/** Walks the stick man to `x` and stops it there, within one tick's walk. */
function walkTo(sim: SimHandle, x: number): void {
  const direction = x > getStickMan(sim).feet.x ? 1 : -1;
  sim.step([{ type: 'player/walk', direction }]);
  stepUntil(sim, () => (x - getStickMan(sim).feet.x) * direction <= 0);
  sim.step([STOP]);
}

function walkUntilFlagIsReached(sim: SimHandle): void {
  sim.step([WALK_RIGHT]);
  stepUntil(sim, () => getFlag(sim)!.isReached);
  sim.step([STOP]);
}

/**
 * In the airplane yard, from its start: reads the letter, folds the paper, which leaves the
 * airplane over the stick man's head, carries it to the edge, puts it down there and boards it.
 */
function boardOnEdge(sim: SimHandle): void {
  walkTo(sim, getLetters(sim)[0]!.position.x);
  for (const command of [INTERACT, INTERACT, USE_ITEM]) {
    sim.step([command]);
  }
  expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  expect(getItemSlots(sim)[0]!.itemDefId).toBeNull();
  walkTo(sim, GAP_TO_FLY.start - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
  expect(getInteraction(sim)).toBe('putDown');
  sim.step([INTERACT]);
  expect(getAirplane(sim)).toMatchObject({ state: 'resting', isOnEdge: true });
  expect(getInteraction(sim)).toBe('board');
  sim.step([INTERACT]);
  expect(getStickMan(sim).action).toBe('seated');
}
