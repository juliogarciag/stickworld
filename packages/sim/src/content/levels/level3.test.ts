import { describe, expect, it } from 'vitest';
import type { Command } from '../../core/commands';
import { createSim } from '../../core/create';
import type { SimHandle } from '../../core/sim';
import { AIRPLANE } from '../../features/airplane/defs';
import { getAirplane } from '../../features/airplane/view';
import { PAPER_AIRPLANE_RECIPE_ID } from '../../features/crafting/defs';
import { getCrafting } from '../../features/crafting/view';
import { FLAG_DEF_ID, LEVEL_END } from '../../features/flag/defs';
import { getFlag } from '../../features/flag/view';
import { getGame } from '../../features/game/view';
import { AIRPLANE_ITEM_ID, PAPER_ITEM_ID } from '../../features/inventory/defs';
import { getItemSlots } from '../../features/inventory/view';
import { getItemUse } from '../../features/item/view';
import { getFallenItem, getLetter } from '../../features/letter/view';
import { PLAYER } from '../../features/player/defs';
import { getStickMan } from '../../features/player/view';
import { getInteraction } from '../../features/world/view';
import { STICK_MAN_HEIGHT, TICK_RATE } from '../tuning';
import { level2 } from './level2';
import { level3 } from './level3';
import { level4 } from './level4';

describe('level 3', () => {
  it('has a gap several jumps long, with the flag on the far side and the letter just in front of the start', () => {
    const jumpSeconds =
      Math.sqrt((2 * PLAYER.jumpHeight) / PLAYER.riseGravity) +
      Math.sqrt((2 * PLAYER.jumpHeight) / PLAYER.fallGravity);
    const longestJump = PLAYER.walkSpeed * (jumpSeconds + PLAYER.jumpAskedLateWindow);
    expect(GAP.end - GAP.start).toBeGreaterThan(4 * longestJump);
    expect(
      level3.placements.find((placement) => placement.defId === FLAG_DEF_ID)!.position.x,
    ).toBeGreaterThan(GAP.end);
    expect(LETTER_AT.x).toBeGreaterThan(level3.start.x);
    expect(LETTER_AT.x - level3.start.x).toBeLessThan(STICK_MAN_HEIGHT);
  });

  it('cannot be finished by jumping, whenever the stick man takes off: the stick man never stands past the gap, and the level starts again', () => {
    for (let jumpAtTick = TICK_AT_EDGE - 40; jumpAtTick <= TICK_AT_EDGE + 12; jumpAtTick += 1) {
      const sim = createSim({ level: 3 });
      const { furthestStoodAt, hasRestarted } = playToEnd(sim, [
        WALK_RIGHT_AT_0,
        { atTick: jumpAtTick, command: { type: 'player/jump' } },
      ]);
      expect(furthestStoodAt, `jumping at tick ${jumpAtTick}`).toBeLessThanOrEqual(GAP.start);
      expect(hasRestarted, `jumping at tick ${jumpAtTick}`).toBe(true);
      expect(getFlag(sim)!.isReached).toBe(false);
    }
  });

  it('cannot be finished by jumping again and again all the way to the edge and past it', () => {
    const sim = createSim({ level: 3 });
    const everyTick = Array.from({ length: 400 }, (_, atTick) => ({
      atTick,
      command: { type: 'player/jump' } as Command,
    }));
    const { furthestStoodAt, hasRestarted } = playToEnd(sim, [WALK_RIGHT_AT_0, ...everyTick]);
    expect(furthestStoodAt).toBeLessThanOrEqual(GAP.start);
    expect(hasRestarted).toBe(true);
  });

  it("cannot be finished by jumping with the airplane over the stick man's head either: that jump is no longer than the other", () => {
    for (let jumpAtTick = TICK_AT_EDGE - 40; jumpAtTick <= TICK_AT_EDGE + 12; jumpAtTick += 1) {
      const sim = createSim({ level: 3 });
      // Read, put away, select, open, fold, set down, lift: the letter gives the paper to a level 3
      // started on its own.
      walkTo(sim, LETTER_AT.x);
      for (const command of [INTERACT, INTERACT, USE_ITEM, USE_ITEM, INTERACT]) {
        sim.step([command]);
      }
      walkTo(sim, level3.start.x);
      expect(getStickMan(sim).isCarrying).toBe(true);
      // Back where the level starts the stick man, so the walk to the edge takes as many ticks as
      // it does from the start.
      const { furthestStoodAt, hasRestarted } = playToEnd(sim, [
        WALK_RIGHT_AT_0,
        { atTick: jumpAtTick, command: { type: 'player/jump' } },
      ]);
      expect(furthestStoodAt, `jumping at tick ${jumpAtTick}`).toBeLessThanOrEqual(GAP.start);
      expect(hasRestarted, `jumping at tick ${jumpAtTick}`).toBe(true);
    }
  });

  it('cannot be finished by walking: the stick man falls into the gap and the level starts again', () => {
    const sim = createSim({ level: 3 });
    const { furthestStoodAt, hasRestarted } = playToEnd(sim, [WALK_RIGHT_AT_0]);
    expect(furthestStoodAt).toBeLessThanOrEqual(GAP.start);
    expect(hasRestarted).toBe(true);
    expect(getStickMan(sim).feet).toEqual(level3.start);
  });

  it('is played as far as the edge: read the letter, fold the paper, set the airplane down, lift it, carry it and put it down on the edge', () => {
    // From level 2, so that the paper is the one its flag gave.
    const sim = createSim({ level: 2 });
    finishLevel2(sim);
    expect(sim.level).toBe(3);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(PAPER_ITEM_ID);
    expect(getLetter(sim)).toMatchObject({ position: LETTER_AT, isBeingRead: false });

    // The paper alone has no use, in the stick man's hand or not: the stick man has not learned
    // what to make of it.
    expect(getItemSlots(sim)[0]?.isSelected).toBe(false);
    sim.step([SELECT_SLOT_1]);
    expect(getItemUse(sim)).toBeNull();
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(PAPER_ITEM_ID);
    sim.step([SELECT_SLOT_1]);

    walkTo(sim, LETTER_AT.x);
    expect(getInteraction(sim)).toBe('read');
    sim.step([INTERACT]);
    expect(getLetter(sim)).toMatchObject({ isBeingRead: true });
    expect(getLetter(sim)!.text.length).toBeGreaterThan(0);
    expect(getLetter(sim)!.teaches).toBe('paper airplane');
    // Reading put the paper in the stick man's hand, and while it reads the only thing a key does
    // is put the letter away.
    expect(getItemSlots(sim)[0]).toMatchObject({ itemDefId: PAPER_ITEM_ID, isSelected: true });
    expect(getItemUse(sim)).toBeNull();
    expect(getInteraction(sim)).toBe('putLetterAway');
    sim.step([INTERACT]);
    expect(getLetter(sim)).toBeUndefined();

    // One press folds it.
    expect(getItemUse(sim)).toBe('craft');
    expect(getCrafting(sim).canMake).toMatchObject({ name: 'paper airplane' });
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([{ slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: true }]);
    expect(getAirplane(sim)).toBeUndefined();

    expect(getItemUse(sim)).toBe('place');
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    const placedAt = getStickMan(sim).feet.x + AIRPLANE.putDownAhead;
    expect(getAirplane(sim)).toMatchObject({
      position: { x: placedAt, y: 0 },
      facing: 1,
      state: 'resting',
      isOnEdge: false,
    });

    expect(getInteraction(sim)).toBe('lift');
    sim.step([INTERACT]);
    expect(getStickMan(sim).isCarrying).toBe(true);
    expect(getAirplane(sim)).toMatchObject({
      state: 'carried',
      position: { x: getStickMan(sim).feet.x, y: -STICK_MAN_HEIGHT - AIRPLANE.carriedAbove },
    });

    walkTo(sim, GAP.start - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
    expect(getAirplane(sim)).toMatchObject({
      state: 'carried',
      position: { x: getStickMan(sim).feet.x },
    });
    expect(getInteraction(sim)).toBe('putDown');
    sim.step([INTERACT]);
    expect(getStickMan(sim).isCarrying).toBe(false);
    const airplane = getAirplane(sim)!;
    expect(airplane).toMatchObject({ state: 'resting', isOnEdge: true, facing: 1 });
    expect(airplane.position.x).toBeLessThan(GAP.start);
    expect(airplane.position.x + airplane.length / 2).toBeGreaterThan(GAP.start);

    // It stays there, and the stick man still stands on the floor.
    for (let tick = 0; tick < 120; tick += 1) {
      sim.step();
    }
    expect(getAirplane(sim)).toEqual(airplane);
    expect(getStickMan(sim).action).toBe('standing');
    expect(getLetter(sim)).toBeUndefined();
  });

  it('is finished the intended way: the stick man boards the airplane on the edge, climbs for a moment, glides across, lands and walks to the flag, and level 4 starts with the airplane left behind', () => {
    const sim = createSim({ level: 3 });
    putAirplaneOnEdge(sim);
    expect(getInteraction(sim)).toBe('board');
    sim.step([INTERACT]);

    let highest = 0;
    const seatedTicks = playFlight(sim, makeClimbFor(CLIMB_THAT_CROSSES.start + 8), (flight) => {
      expect(flight.stickMan.action).toBe('seated');
      expect(getLetter(sim)).toBeUndefined();
      highest = Math.max(highest, -flight.airplane.position.y);
    });
    expect(seatedTicks).toBeGreaterThan(TICK_RATE);
    // The stick man climbed above its own height on the way, and is now on its feet on the far side
    // with the airplane next to it.
    expect(highest).toBeGreaterThan(STICK_MAN_HEIGHT);
    expect(getStickMan(sim)).toMatchObject({ action: 'standing', feet: { y: 0 } });
    expect(getStickMan(sim).feet.x).toBeGreaterThan(GAP.end);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', position: getStickMan(sim).feet });
    expect(getFlag(sim)).toMatchObject({ isReached: false, isFinalFlag: false });

    walkUntilFlagIsReached(sim);
    expect(sim.level).toBe(3);
    expect(getGame(sim)).toEqual({ isOver: false, isPlayAgainOffered: false });
    for (
      let tick = 0;
      tick < Math.ceil(LEVEL_END.pauseBeforeNextLevel * TICK_RATE) + 1;
      tick += 1
    ) {
      sim.step();
    }
    // The airplane the stick man came in lay on the floor and stays on the sheet that is turned:
    // level 4 starts with nothing in the slot, and with the fold known.
    expect(sim.level).toBe(4);
    expect(getStickMan(sim)).toMatchObject({ action: 'standing', feet: level4.start });
    expect(getAirplane(sim)).toBeUndefined();
    expect(getItemSlots(sim)).toMatchObject([{ slot: 1, itemDefId: null }]);
    expect(getCrafting(sim).knownRecipes.map((recipe) => recipe.defId)).toEqual([
      PAPER_AIRPLANE_RECIPE_ID,
    ]);
  });

  it('gives neither key a use under its flag: the airplane the stick man came in, carried to the flag and put down beside it, is in reach and stays where it lies', () => {
    const sim = createSim({ level: 3 });
    putAirplaneOnEdge(sim);
    sim.step([INTERACT]);
    playFlight(sim, makeClimbFor(CLIMB_THAT_CROSSES.start + 8));
    // Lifted, carried to a step before the flag and put down there, between the stick man and it.
    sim.step([INTERACT]);
    expect(getStickMan(sim).isCarrying).toBe(true);
    // From further left, so that it faces the flag wherever the flight came down.
    walkTo(sim, FLAG_AT.x - 3 * AIRPLANE.putDownAhead);
    walkTo(sim, FLAG_AT.x - 2 * AIRPLANE.putDownAhead);
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });

    sim.step([WALK_RIGHT_AT_0.command]);
    let interactionBeforeFlag = getInteraction(sim);
    for (let tick = 0; tick < 3 * TICK_RATE && !getFlag(sim)!.isReached; tick += 1) {
      interactionBeforeFlag = getInteraction(sim);
      sim.step();
    }
    // One tick before the flag was reached the key would have lifted the airplane; now it would
    // not, and pressing both keys changes nothing about it.
    expect(getFlag(sim)!.isReached).toBe(true);
    expect(interactionBeforeFlag).toBe('lift');
    expect(getInteraction(sim)).toBeNull();
    expect(getItemUse(sim)).toBeNull();
    const airplane = getAirplane(sim);
    sim.step([INTERACT, USE_ITEM]);
    expect(getAirplane(sim)).toEqual(airplane);
    expect(getStickMan(sim)).toMatchObject({ action: 'cheering', isCarrying: false });
  });

  it("is tried again without the chores: after a flight is lost the level starts again with the airplane in the stick man's hand, and a retry is walk, set down, board", () => {
    const sim = createSim({ level: 3 });
    putAirplaneOnEdge(sim);
    sim.step([INTERACT]);
    playFlight(sim, []);
    expectLevelRestartedWithAirplaneInHand(sim);

    walkTo(sim, GAP.start - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
    expect(getItemUse(sim)).toBe('place');
    sim.step([USE_ITEM]);
    expect(getInteraction(sim)).toBe('board');
    sim.step([INTERACT]);
    expect(getStickMan(sim).action).toBe('seated');
    playFlight(sim, makeClimbFor(CLIMB_THAT_CROSSES.start + 8));
    expect(getStickMan(sim).feet.x).toBeGreaterThan(GAP.end);
  });

  it('is hard but fair: every climb of a length in a window of about half a second crosses, and nothing but letting go is asked after it', () => {
    expect((CLIMB_THAT_CROSSES.end - CLIMB_THAT_CROSSES.start) / TICK_RATE).toBeGreaterThan(0.35);
    for (let ticks = CLIMB_THAT_CROSSES.start; ticks <= CLIMB_THAT_CROSSES.end; ticks += 1) {
      const sim = createSim({ level: 3 });
      putAirplaneOnEdge(sim);
      sim.step([INTERACT]);
      playFlight(sim, makeClimbFor(ticks));
      expect(getStickMan(sim), `climbing for ${ticks} ticks`).toMatchObject({
        action: 'standing',
        feet: { y: 0 },
      });
      expect(getStickMan(sim).feet.x, `climbing for ${ticks} ticks`).toBeGreaterThan(GAP.end);
      // Short of the end of the paper, with room to walk to the flag or back to it.
      expect(getStickMan(sim).feet.x, `climbing for ${ticks} ticks`).toBeLessThan(
        level3.floor[1]!.end.x - 1,
      );
    }
  });

  it('cannot be finished by boarding and doing nothing: left alone the airplane sinks into the gap, the stick man dies and the level starts again', () => {
    const sim = createSim({ level: 3 });
    putAirplaneOnEdge(sim);
    sim.step([INTERACT]);
    let wasOverFarSide = false;
    playFlight(sim, [], (flight) => (wasOverFarSide ||= isOverFarSide(flight.airplane.position)));
    // It passes under the far line, never over it.
    expect(wasOverFarSide).toBe(false);
    expectLevelRestartedWithAirplaneInHand(sim);
  });

  it('cannot be finished by sinking under the far edge and climbing back up through the line: the line stops the airplane and it falls', () => {
    let flightsThatWentUnder = 0;
    for (const climbFromTick of [36, 40, 44, 50, 60]) {
      for (const firstSteer of [0, -1] as const) {
        const sim = createSim({ level: 3 });
        putAirplaneOnEdge(sim);
        sim.step([INTERACT]);
        let wasUnderFarSide = false;
        let hasComeUpThroughFloor = false;
        const flight = [
          { atTick: 0, command: { type: 'airplane/steer', direction: firstSteer } as Command },
          { atTick: climbFromTick, command: { type: 'airplane/steer', direction: 1 } as Command },
        ];
        playFlight(sim, flight, (flight) => {
          wasUnderFarSide ||=
            flight.airplane.position.x >= GAP.end &&
            flight.airplane.position.x <= level3.floor[1]!.end.x &&
            flight.airplane.position.y > 0;
          hasComeUpThroughFloor ||=
            wasUnderFarSide &&
            isOverFarSide(flight.airplane.position) &&
            flight.airplane.position.x <= level3.floor[1]!.end.x;
        });
        // A flight that pulled up in time, over the gap, is a flight like any other; these are the
        // ones that did not.
        if (!wasUnderFarSide) {
          continue;
        }
        flightsThatWentUnder += 1;
        expect(
          hasComeUpThroughFloor,
          `steering ${firstSteer}, then up from tick ${climbFromTick}`,
        ).toBe(false);
        expectLevelRestartedWithAirplaneInHand(sim);
      }
    }
    expect(flightsThatWentUnder).toBeGreaterThanOrEqual(5);
  });

  it('cannot be finished by climbing all the way: climbing too steeply for too long it stalls, falls short of the far side and the level starts again', () => {
    for (const ticks of [CLIMB_THAT_CROSSES.end + 6, 2 * CLIMB_THAT_CROSSES.end, Infinity]) {
      const sim = createSim({ level: 3 });
      putAirplaneOnEdge(sim);
      sim.step([INTERACT]);
      let stalledAt: { x: number; y: number } | undefined;
      let wasOverFarSide = false;
      playFlight(sim, makeClimbFor(ticks), (flight) => {
        if (flight.airplane.state === 'falling') {
          stalledAt ??= flight.airplane.position;
        }
        wasOverFarSide ||= isOverFarSide(flight.airplane.position);
      });
      // It stalled high over the gap, higher than any flight that crosses needs to go, and never
      // got to the far side.
      expect(stalledAt, `climbing for ${ticks} ticks`).toBeDefined();
      expect(stalledAt!.x).toBeLessThan(GAP.end);
      expect(-stalledAt!.y).toBeGreaterThan(STICK_MAN_HEIGHT);
      expect(wasOverFarSide, `climbing for ${ticks} ticks`).toBe(false);
      expectLevelRestartedWithAirplaneInHand(sim);
    }
  });

  it('lets a flight that would fall just short be saved by jumping out near the far edge', () => {
    const tooShort = makeClimbFor(CLIMB_THAT_CROSSES.start - 2);
    const lost = createSim({ level: 3 });
    putAirplaneOnEdge(lost);
    lost.step([INTERACT]);
    let ticksToFarEdge = 0;
    playFlight(lost, tooShort, (flight) => {
      if (flight.airplane.position.x < GAP.end) {
        ticksToFarEdge += 1;
      }
    });
    expectLevelRestartedWithAirplaneInHand(lost);

    // The same flight, but a moment before it would pass under the far edge the stick man jumps
    // out, holding the walk key towards it.
    const saved = createSim({ level: 3 });
    putAirplaneOnEdge(saved);
    saved.step([INTERACT]);
    const jumpAtTick = ticksToFarEdge - Math.round(JUMPS_OUT_BEFORE_EDGE * TICK_RATE);
    let jumpedFrom: { x: number; y: number } | undefined;
    for (let tick = 0; tick < 6 * TICK_RATE && !getFlag(saved)!.isReached; tick += 1) {
      if (tick === jumpAtTick) {
        jumpedFrom = getStickMan(saved).feet;
      }
      const commands = tooShort
        .filter((entry) => entry.atTick === tick)
        .map((entry) => entry.command);
      saved.step(
        tick === jumpAtTick
          ? [...commands, WALK_RIGHT_AT_0.command, { type: 'player/jump' }]
          : commands,
      );
    }
    expect(jumpedFrom!.x).toBeLessThan(GAP.end);
    expect(getStickMan(saved).feet.y).toBe(0);
    expect(getStickMan(saved).feet.x).toBeGreaterThan(GAP.end);
    expect(getFlag(saved)!.isReached).toBe(true);
    expect(saved.level).toBe(3);
  });
});

// ---- Helpers ----

/** The gap: where the first floor segment ends and the second begins. */
const GAP = { start: level3.floor[0]!.end.x, end: level3.floor[1]!.start.x };
const LETTER_AT = level3.placements.find((placement) => placement.defId !== FLAG_DEF_ID)!.position;

const WALK_RIGHT_AT_0 = { atTick: 0, command: { type: 'player/walk', direction: 1 } } as const;
const SELECT_SLOT_1: Command = { type: 'inventory/select', slot: 1 };
const USE_ITEM: Command = { type: 'item/use' };
const INTERACT: Command = { type: 'world/interact' };
const FLAG_AT = level3.placements.find((placement) => placement.defId === FLAG_DEF_ID)!.position;

/**
 * How long the stick man can hold the nose up from the moment it boards, in ticks, and cross with
 * nothing more than letting go: every length from `from` to `to`. Shorter, the airplane sinks under
 * the far edge; longer, it stalls over the gap. The gap and the `FLIGHT` values are tuned together
 * to keep this window; a change that narrows it fails here.
 */
const CLIMB_THAT_CROSSES = { start: 16, end: 42 };

/**
 * True for a point above the floor line of the far side: where an airplane has to be to come down
 * on it.
 */
function isOverFarSide(position: { readonly x: number; readonly y: number }): boolean {
  return position.x >= GAP.end && position.y < 0;
}

/**
 * How long before the airplane would pass under the far edge the stick man jumps out of it, in
 * seconds: at the last moment.
 */
const JUMPS_OUT_BEFORE_EDGE = 0.12;

/**
 * A recorded flight: the nose held up from the first tick after boarding for `ticks` ticks, then
 * let go.
 */
function makeClimbFor(ticks: number): { atTick: number; command: Command }[] {
  return [
    { atTick: 0, command: { type: 'airplane/steer', direction: 1 } },
    ...(Number.isFinite(ticks)
      ? [{ atTick: ticks, command: { type: 'airplane/steer', direction: 0 } as Command }]
      : []),
  ];
}

/**
 * Plays a recorded flight from the tick after boarding for as long as the stick man is seated, and
 * returns how many ticks that was. `seen` is shown the airplane and the stick man after every tick
 * it was seated on.
 */
function playFlight(
  sim: SimHandle,
  commands: readonly { readonly atTick: number; readonly command: Command }[],
  seen: (now: {
    airplane: NonNullable<ReturnType<typeof getAirplane>>;
    stickMan: ReturnType<typeof getStickMan>;
  }) => void = () => undefined,
): number {
  for (let tick = 0; tick < 20 * TICK_RATE; tick += 1) {
    sim.step(commands.filter((entry) => entry.atTick === tick).map((entry) => entry.command));
    const stickMan = getStickMan(sim);
    const airplane = getAirplane(sim);
    if (stickMan.action !== 'seated') {
      return tick;
    }
    if (!airplane) {
      return tick;
    }
    seen({ airplane, stickMan });
  }
  throw new Error('still seated after 20 seconds');
}

/**
 * From the start of level 3 on its own: reads the letter, which gives the paper, folds it, sets the
 * airplane down, lifts it, carries it to the edge and puts it down there.
 */
function putAirplaneOnEdge(sim: SimHandle): void {
  walkTo(sim, LETTER_AT.x);
  for (const command of [INTERACT, INTERACT, USE_ITEM, USE_ITEM, INTERACT]) {
    sim.step([command]);
  }
  walkTo(sim, GAP.start - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
  sim.step([INTERACT]);
  expect(getAirplane(sim)).toMatchObject({ state: 'resting', isOnEdge: true });
}

/**
 * The stick man is back at the start with the airplane as the item in the stick man's hand, none in
 * the world, the flag not reached, and neither a letter there nor a sheet of paper on its way.
 */
function expectLevelRestartedWithAirplaneInHand(sim: SimHandle): void {
  expect(sim.level).toBe(3);
  expect(getStickMan(sim)).toMatchObject({ action: 'standing', feet: level3.start });
  expect(getAirplane(sim)).toBeUndefined();
  expect(getItemSlots(sim)).toEqual([{ slot: 1, itemDefId: AIRPLANE_ITEM_ID, isSelected: true }]);
  expect(getFlag(sim)!.isReached).toBe(false);
  for (let tick = 0; tick < 3 * TICK_RATE; tick += 1) {
    sim.step();
    expect(getLetter(sim)).toBeUndefined();
    expect(getFallenItem(sim)).toBeUndefined();
  }
}

/**
 * The last tick on which the stick man still stands on the first segment, walking right from the
 * start.
 */
const TICK_AT_EDGE = Math.floor(((GAP.start - level3.start.x) / PLAYER.walkSpeed) * TICK_RATE) - 1;

/**
 * Plays the commands for long enough to walk to the gap and fall all the way down it. Says how far
 * right the stick man ever stood on the floor, and whether the level started again.
 */
function playToEnd(
  sim: SimHandle,
  commands: readonly { readonly atTick: number; readonly command: Command }[],
): { furthestStoodAt: number; hasRestarted: boolean } {
  let furthestStoodAt = -Infinity;
  let hasRestarted = false;
  let previousX = getStickMan(sim).feet.x;
  for (let tick = 0; tick < TICK_AT_EDGE + 3 * TICK_RATE && !hasRestarted; tick += 1) {
    sim.step(commands.filter((entry) => entry.atTick === tick).map((entry) => entry.command));
    const { feet, action } = getStickMan(sim);
    // The stick man only ever goes back to where a level starts, without walking there, when the
    // level starts again.
    if (Math.abs(feet.x - previousX) > 1) {
      hasRestarted = true;
    } else if (action !== 'jumping') {
      furthestStoodAt = Math.max(furthestStoodAt, feet.x);
    }
    previousX = feet.x;
  }
  return { furthestStoodAt, hasRestarted };
}

/** Walks the stick man to `x` and stops it there, within one tick's walk. */
function walkTo(sim: SimHandle, x: number): void {
  const direction = x > getStickMan(sim).feet.x ? 1 : -1;
  sim.step([{ type: 'player/walk', direction }]);
  for (let tick = 0; tick < 3000 && (x - getStickMan(sim).feet.x) * direction > 0; tick += 1) {
    sim.step();
  }
  sim.step([{ type: 'player/walk', direction: 0 }]);
}

/**
 * Walks the stick man right from where it is until the tick the flag is reached, and lets go of the
 * key.
 */
function walkUntilFlagIsReached(sim: SimHandle): void {
  sim.step([WALK_RIGHT_AT_0.command]);
  for (let tick = 0; tick < 3000 && !getFlag(sim)!.isReached; tick += 1) {
    sim.step();
  }
  sim.step([{ type: 'player/walk', direction: 0 }]);
  expect(getFlag(sim)!.isReached).toBe(true);
  expect(Math.abs(getStickMan(sim).feet.x - FLAG_AT.x)).toBeLessThan(0.5);
}

/** Jumps level 2's gap, reaches its flag and waits for level 3 to start. */
function finishLevel2(sim: SimHandle): void {
  const gap = { start: level2.floor[0]!.end.x, end: level2.floor[1]!.start.x };
  walkTo(sim, gap.start - 0.25 * (gap.end - gap.start));
  sim.step([{ type: 'player/walk', direction: 1 }, { type: 'player/jump' }]);
  for (let tick = 0; tick < 600 && !getFlag(sim)!.isReached; tick += 1) {
    sim.step();
  }
  for (let tick = 0; tick < Math.ceil(LEVEL_END.pauseBeforeNextLevel * TICK_RATE) + 1; tick += 1) {
    sim.step();
  }
}
