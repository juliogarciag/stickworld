import { describe, expect, it } from 'vitest';
import { airplaneYard } from '../../content/levels/airplaneYard';
import { STICK_MAN_HEIGHT } from '../../content/tuning';
import type { Blow } from '../../core/blow';
import type { Command } from '../../core/commands';
import { Sim } from '../../core/sim';
import { features } from '..';
import { PAPER_ITEM_ID } from '../inventory/defs';
import { giveItem } from '../inventory/give';
import { getHeldItem, getItemSlots } from '../inventory/view';
import { getItemUse } from '../item/view';
import { AIRPLANE_LETTER_ID } from '../letter/defs';
import { getLetters } from '../letter/view';
import { getPlayerBody, strikePlayerWith } from '../player/body';
import { PLAYER } from '../player/defs';
import { getStickMan } from '../player/view';
import { getInteraction } from '../world/view';
import { AIRPLANE, FLIGHT } from './defs';
import { __testing__, hasAirplane, putNewAirplaneOnFloor, putNewAirplaneOverHead } from './index';
import { getAirplane, getFlyingHint, getSteeringAsked } from './view';

describe("a new airplane over the stick man's head", () => {
  it('is carried from the moment the paper is folded: the paper is gone from its slot and both hands are on the airplane', () => {
    const sim = createSimCarryingAirplane();
    const { feet } = getStickMan(sim);
    expect(getAirplane(sim)).toEqual({
      position: { x: feet.x, y: feet.y - STICK_MAN_HEIGHT - AIRPLANE.carriedAbove },
      facing: 1,
      madeAtTick: expect.any(Number),
      length: AIRPLANE.length,
      height: AIRPLANE.height,
      state: 'carried',
      verticalSpeed: 0,
      speed: 0,
      pitch: 0,
      stallSpeed: FLIGHT.stallSpeed,
      isOnEdge: false,
    });
    expect(getStickMan(sim).isCarrying).toBe(true);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getHeldItem(sim)).toEqual({ slot: null, itemDefId: null, isPutAway: true });
    expect(getItemUse(sim)).toBeNull();
    expect(getInteraction(sim)).toBe('putDown');
  });

  it('is made by `putNewAirplaneOverHead` where the stick man stands, facing the way it faces, with nothing asked of its slots', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    sim.step([{ type: 'player/walk', direction: -1 }]);
    sim.step([{ type: 'player/walk', direction: 0 }]);
    expect(hasAirplane(sim)).toBe(false);
    putNewAirplaneOverHead(sim);
    const { feet } = getStickMan(sim);
    expect(hasAirplane(sim)).toBe(true);
    expect(getAirplane(sim)).toMatchObject({
      state: 'carried',
      facing: -1,
      position: { x: feet.x, y: feet.y - STICK_MAN_HEIGHT - AIRPLANE.carriedAbove },
      speed: 0,
      pitch: 0,
    });
    expect(getStickMan(sim).isCarrying).toBe(true);
    expect(getInteraction(sim)).toBe('putDown');
  });

  it('is not made while there is an airplane in the world already: there is one at a time', () => {
    const resting = createSimWithAirplaneOnFloor();
    const before = resting.takeSnapshot();
    putNewAirplaneOverHead(resting);
    expect(resting.takeSnapshot()).toEqual(before);
    expect(getAirplane(resting)!.state).toBe('resting');
    expect(getStickMan(resting).isCarrying).toBe(false);

    const carrying = createSimCarryingAirplane();
    const carriedBefore = carrying.takeSnapshot();
    putNewAirplaneOverHead(carrying);
    expect(carrying.takeSnapshot()).toEqual(carriedBefore);
  });

  it('keeps which way the player last asked to steer', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    sim.step([{ type: 'airplane/steer', direction: 1 }]);
    putNewAirplaneOverHead(sim);
    expect(getSteeringAsked(sim)).toBe(1);
  });
});

describe('using the held item', () => {
  it('never puts the airplane down: carried or resting, with nothing else, the key has no use and changes nothing', () => {
    for (const createSim of [createSimCarryingAirplane, createSimWithAirplaneOnFloor]) {
      const sim = createSim();
      const untouched = createSim();
      const { state } = getAirplane(sim)!;
      expect(getItemUse(sim)).toBeNull();
      sim.step([USE_ITEM]);
      untouched.step();
      expect(getAirplane(sim)!.state).toBe(state);
      expect(sim.takeSnapshot()).toEqual(untouched.takeSnapshot());
    }
  });
});

describe('lifting, carrying and putting down', () => {
  it('lifts it only from within reach', () => {
    const sim = createSimWithAirplaneOnFloor();
    // From the far side of it: on the near side lies the letter, which the same key reads.
    walkTo(sim, getAirplane(sim)!.position.x + AIRPLANE.reach + 0.3);
    expect(getInteraction(sim)).toBeNull();
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('resting');
    walkTo(sim, getAirplane(sim)!.position.x + AIRPLANE.reach - 0.2);
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('carried');
  });

  it("carries it over the stick man's head wherever the stick man walks, turning with the stick man", () => {
    const sim = createSimCarryingAirplane();
    sim.step([{ type: 'player/walk', direction: -1 }]);
    for (let tick = 0; tick < 30; tick += 1) {
      sim.step();
      const { feet } = getStickMan(sim);
      expect(getAirplane(sim)).toMatchObject({
        state: 'carried',
        facing: -1,
        position: { x: feet.x, y: feet.y - STICK_MAN_HEIGHT - AIRPLANE.carriedAbove },
      });
    }
    expect(getStickMan(sim)).toMatchObject({ action: 'walking', isCarrying: true });
  });

  it('puts it down on the floor in front of the stick man, the way the stick man faces', () => {
    const sim = createSimCarryingAirplane();
    sim.step([{ type: 'player/walk', direction: -1 }]);
    sim.step([{ type: 'player/walk', direction: 0 }]);
    const { feet } = getStickMan(sim);
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toEqual({
      position: { x: feet.x - AIRPLANE.putDownAhead, y: 0 },
      facing: -1,
      madeAtTick: expect.any(Number),
      length: AIRPLANE.length,
      height: AIRPLANE.height,
      state: 'resting',
      verticalSpeed: 0,
      speed: 0,
      pitch: 0,
      stallSpeed: FLIGHT.stallSpeed,
      isOnEdge: false,
    });
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getItemUse(sim)).toBeNull();
  });

  it("puts it down in front of the stick man and leaves the stick man's hands free", () => {
    const sim = createSimCarryingAirplane();
    const { feet } = getStickMan(sim);
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({
      state: 'resting',
      position: { x: feet.x + AIRPLANE.putDownAhead, y: 0 },
      isOnEdge: false,
    });
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(getInteraction(sim)).toBe('lift');
  });

  it("is neither lifted nor put down while the stick man's feet are off the floor", () => {
    const sim = createSimWithAirplaneOnFloor();
    sim.step([{ type: 'player/jump' }]);
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('resting');

    const carrying = createSimCarryingAirplane();
    carrying.step([{ type: 'player/jump' }]);
    carrying.step([INTERACT]);
    expect(getAirplane(carrying)!.state).toBe('carried');
  });

  it("shortens the stick man's jump while the stick man carries it, by a tuning value of its own", () => {
    expect(measureHeightOfJump(createSimWithAirplaneOnFloor())).toBeCloseTo(PLAYER.jumpHeight, 1);
    expect(measureHeightOfJump(createSimCarryingAirplane())).toBeCloseTo(
      PLAYER.jumpHeightCarrying,
      1,
    );
    expect(PLAYER.jumpHeightCarrying).toBeLessThan(PLAYER.jumpHeight);
  });

  it('jumps with it as high as the movement tuning says, when that is tuned: lower than with free hands, when the carrying jump is tuned lower', () => {
    const sim = createSimCarryingAirplane();
    sim.step([{ type: 'player/tuneMovement', tuning: { jumpHeightCarrying: 1.5 } }]);
    expect(measureHeightOfJump(sim)).toBeCloseTo(1.5, 1);
    // Its hands free again, the jump is the whole one: the two numbers are told apart.
    sim.step([INTERACT]);
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(measureHeightOfJump(sim)).toBeCloseTo(PLAYER.jumpHeight, 1);
  });

  it("stays over the stick man's head through a jump on the floor", () => {
    const sim = createSimCarryingAirplane();
    sim.step([{ type: 'player/jump' }]);
    for (let tick = 0; tick < 60; tick += 1) {
      sim.step();
    }
    expect(getStickMan(sim)).toMatchObject({ action: 'standing', isCarrying: true });
    expect(getAirplane(sim)!.state).toBe('carried');
  });
});

describe('the edge', () => {
  it('lets it sit on the edge with its nose out when its middle has floor under it', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - 0.2);
    sim.step([INTERACT]);
    const airplane = getAirplane(sim)!;
    expect(airplane).toMatchObject({ state: 'resting', isOnEdge: true });
    expect(airplane.position.x).toBeCloseTo(getStickMan(sim).feet.x + AIRPLANE.putDownAhead, 6);
  });

  it('pulls it back onto the edge when it is put down a little past it', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - AIRPLANE.putDownAhead + AIRPLANE.edgeOverhangTolerance / 2);
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({
      state: 'resting',
      isOnEdge: true,
      position: { x: EDGE - AIRPLANE.edgeInset, y: 0 },
    });
    for (let tick = 0; tick < 300; tick += 1) {
      sim.step();
    }
    expect(getAirplane(sim)!.state).toBe('resting');
  });

  it('rests anywhere with floor under its middle, and nowhere further past an end than it is saved from', () => {
    const { findRestingPlace } = __testing__;
    const { floor } = airplaneYard;
    const findRestFacingRight = (middle: number) => findRestingPlace(floor, { middle, facing: 1 });
    const findRestFacingLeft = (middle: number) => findRestingPlace(floor, { middle, facing: -1 });
    expect(findRestFacingRight(5)).toBe(5);
    expect(findRestFacingRight(EDGE)).toBe(EDGE);
    expect(findRestFacingRight(EDGE + AIRPLANE.edgeOverhangTolerance)).toBe(
      EDGE - AIRPLANE.edgeInset,
    );
    expect(findRestFacingRight(EDGE + AIRPLANE.edgeOverhangTolerance + 0.01)).toBeUndefined();
    expect(findRestFacingLeft(-AIRPLANE.edgeOverhangTolerance)).toBe(AIRPLANE.edgeInset);
    expect(findRestFacingLeft(-AIRPLANE.edgeOverhangTolerance - 0.01)).toBeUndefined();
    expect(findRestFacingLeft(FAR_SIDE - 0.1)).toBe(FAR_SIDE + AIRPLANE.edgeInset);
    // Never on to the far side of a gap: put down nose first just short of it, it falls.
    expect(findRestFacingRight(FAR_SIDE - 0.1)).toBeUndefined();
    expect(findRestFacingLeft(EDGE + 0.1)).toBeUndefined();
  });

  it('is lifted, not boarded, where its nose sticks out past the end of the paper: there is nowhere to fly to', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, AIRPLANE.putDownAhead + 0.2);
    sim.step([INTERACT]);
    const airplane = getAirplane(sim)!;
    expect(airplane).toMatchObject({ state: 'resting', facing: -1, isOnEdge: false });
    expect(airplane.position.x - airplane.length / 2).toBeLessThan(0);
    expect(getInteraction(sim)).toBe('lift');
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('carried');
  });

  it('is boarded, not lifted, where it sits on an edge (flight.test.ts has the flight)', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - 0.2);
    sim.step([INTERACT]);
    expect(getInteraction(sim)).toBe('board');
    sim.step([INTERACT]);
    expect(getStickMan(sim)).toMatchObject({ action: 'seated', isCarrying: false });
    expect(getAirplane(sim)!.state).toBe('flying');
  });
});

describe('losing the airplane', () => {
  it('falls and is lost when the stick man puts it down too far past the edge', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - 0.2);
    sim.step([INTERACT]);
    expect(getStickMan(sim).isCarrying).toBe(false);
    expectAirplaneToFallAndBeLost(sim);
    expect(getStickMan(sim).action).toBe('standing');
  });

  it("falls out of the stick man's hands when the stick man carries it off the edge: it is not carried down the gap with the stick man", () => {
    const sim = createSimCarryingAirplane();
    sim.step([{ type: 'player/walk', direction: 1 }]);
    let hasLetGoDuringFall = false;
    const states = recordUntilLevelStartsAgain(sim, () => {
      const airplane = getAirplane(sim);
      if (airplane?.state === 'falling') {
        hasLetGoDuringFall = true;
        expect(getStickMan(sim).isCarrying).toBe(false);
        expect(airplane.position.x).toBeGreaterThan(EDGE);
      }
    });
    expect(hasLetGoDuringFall).toBe(true);
    expect(states).toEqual(STATES_OF_AIRPLANE_LET_GO_OVER_GAP);
    expectOnlyNewAirplaneAtLetterPosition(sim);
  });

  it("falls out of the stick man's hands when the stick man jumps into the gap with it", () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - 0.3);
    sim.step([{ type: 'player/walk', direction: 1 }, { type: 'player/jump' }]);
    expect(recordUntilLevelStartsAgain(sim)).toEqual(STATES_OF_AIRPLANE_LET_GO_OVER_GAP);
    expectOnlyNewAirplaneAtLetterPosition(sim);
  });

  it("falls out of the stick man's hands when the stick man is struck down, and comes down on the floor", () => {
    const sim = createSimCarryingAirplane();
    const { x } = getAirplane(sim)!.position;
    expect(strikePlayerWith(sim, makeBlowAcross(sim))).toBe(true);
    sim.step();
    expect(getAirplane(sim)).toMatchObject({ state: 'falling', position: { x } });
    expect(getStickMan(sim)).toMatchObject({ action: 'struck', isCarrying: false });
    expect(getInteraction(sim)).toBeNull();
    for (let tick = 0; tick < 600 && getAirplane(sim)!.state !== 'resting'; tick += 1) {
      sim.step();
    }
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', position: { x, y: 0 } });
    expect(getStickMan(sim).action).toBe('struck');
  });

  it('is gone from the floor when the stick man dies while it rests there: the level starts again with a new one lying where the letter was instead', () => {
    const sim = createSimWithAirplaneOnFloor();
    const left = getAirplane(sim)!;
    expect(left.position.x).not.toBe(LETTER_POSITION.x);
    sim.step([{ type: 'player/walk', direction: -1 }]);
    // One at rest after another: by its state alone the new one is not told from the one left.
    expect(recordUntilLevelStartsAgain(sim)).toEqual(['resting']);
    expectOnlyNewAirplaneAtLetterPosition(sim);
    expect(getAirplane(sim)!.madeAtTick).toBeGreaterThan(left.madeAtTick);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getLetters(sim)[0]).toBeUndefined();
  });
});

describe('an airplane given back on the floor', () => {
  it('is laid by `putNewAirplaneOnFloor` at the position, its nose to the right, with the hands of the stick man free', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    sim.step([{ type: 'player/walk', direction: -1 }]);
    sim.step([{ type: 'player/walk', direction: 0 }]);
    const position = { x: getStickMan(sim).feet.x + AIRPLANE.reach - 0.2, y: 0 };
    putNewAirplaneOnFloor(sim, position);
    expect(hasAirplane(sim)).toBe(true);
    expect(getAirplane(sim)).toEqual({
      position,
      facing: 1,
      madeAtTick: sim.tick,
      length: AIRPLANE.length,
      height: AIRPLANE.height,
      state: 'resting',
      verticalSpeed: 0,
      speed: 0,
      pitch: 0,
      stallSpeed: FLIGHT.stallSpeed,
      isOnEdge: false,
    });
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(getHeldItem(sim).isPutAway).toBe(false);
    expect(getFlyingHint(sim)).toBe('takeToEdge');
    // It stays where it was laid, and the key lifts it from within reach.
    for (let tick = 0; tick < 60; tick += 1) {
      sim.step();
    }
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', position });
    expect(getInteraction(sim)).toBe('lift');
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('carried');
    expect(getStickMan(sim).isCarrying).toBe(true);
  });

  it('is not laid while there is an airplane in the world already: there is one at a time', () => {
    for (const createSim of [createSimCarryingAirplane, createSimWithAirplaneOnFloor]) {
      const sim = createSim();
      const before = sim.takeSnapshot();
      putNewAirplaneOnFloor(sim, { x: 1, y: 0 });
      expect(sim.takeSnapshot()).toEqual(before);
    }
  });

  it('keeps which way the player last asked to steer', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    sim.step([{ type: 'airplane/steer', direction: -1 }]);
    putNewAirplaneOnFloor(sim, { x: 1, y: 0 });
    expect(getSteeringAsked(sim)).toBe(-1);
  });

  it('is told from the airplane before it by the tick it was made on, a new one after a lost flight included', () => {
    const sim = createSimCarryingAirplane();
    const folded = getAirplane(sim)!;
    // Put down and lifted, it is the same airplane.
    sim.step([INTERACT]);
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.madeAtTick).toBe(folded.madeAtTick);
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
    sim.step([INTERACT]);
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'flying', madeAtTick: folded.madeAtTick });
    recordUntilLevelStartsAgain(sim);
    expectOnlyNewAirplaneAtLetterPosition(sim);
    expect(getAirplane(sim)!.madeAtTick).toBeGreaterThan(folded.madeAtTick);
  });
});

describe('`hasAirplane`', () => {
  it('is true only while there is an airplane in the world: not before the fold, and not once it is lost', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    expect(hasAirplane(sim)).toBe(false);
    walkTo(sim, getLetters(sim)[0]!.position.x);
    sim.step([INTERACT]);
    sim.step([INTERACT]);
    expect(getItemSlots(sim)[0]?.itemDefId).toBe(PAPER_ITEM_ID);
    expect(hasAirplane(sim)).toBe(false);
    sim.step([USE_ITEM]);
    expect(getAirplane(sim)!.state).toBe('carried');
    expect(hasAirplane(sim)).toBe(true);
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('resting');
    expect(hasAirplane(sim)).toBe(true);
    sim.step([INTERACT]);
    walkTo(sim, EDGE - 0.2);
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('falling');
    expect(hasAirplane(sim)).toBe(true);
    expectAirplaneToFallAndBeLost(sim);
  });

  it('is true while it flies with the stick man seated in it', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - 0.2);
    sim.step([INTERACT]);
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('flying');
    expect(hasAirplane(sim)).toBe(true);
  });
});

describe('that the airplane has to be taken to an edge', () => {
  it('is not said to the stick man who has no airplane: before the letter, and with only the paper', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 3 } });
    expect(getFlyingHint(sim)).toBeNull();
    giveItem(sim, PAPER_ITEM_ID);
    expect(getFlyingHint(sim)).toBeNull();
  });

  it("is said from the moment the stick man has one, over the stick man's head from the fold on or on the floor away from an edge", () => {
    const sim = createSimCarryingAirplane();
    expect(getFlyingHint(sim)).toBe('takeToEdge');
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', isOnEdge: false });
    expect(getFlyingHint(sim)).toBe('takeToEdge');
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('carried');
    expect(getFlyingHint(sim)).toBe('takeToEdge');
  });

  it('turns into its being ready the moment it sits on an edge, where the key boards it', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
    expect(getFlyingHint(sim)).toBe('takeToEdge');
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting', isOnEdge: true });
    expect(getInteraction(sim)).toBe('board');
    expect(getFlyingHint(sim)).toBe('readyToBoard');
  });

  it('says it is ready for as long as it sits on the edge, the stick man away from it included', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
    sim.step([INTERACT]);
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - AIRPLANE.reach - 1);
    expect(getInteraction(sim)).toBeNull();
    expect(getFlyingHint(sim)).toBe('readyToBoard');
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
    expect(getInteraction(sim)).toBe('board');
    expect(getFlyingHint(sim)).toBe('readyToBoard');
  });

  it('is not said to be ready once the stick man has boarded it', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
    sim.step([INTERACT]);
    expect(getFlyingHint(sim)).toBe('readyToBoard');
    sim.step([INTERACT]);
    expect(getStickMan(sim).action).toBe('seated');
    expect(getFlyingHint(sim)).toBeNull();
  });

  it("is not said from the stick man's boarding on, and is said again when the level starts again after a lost flight", () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
    sim.step([INTERACT]);
    sim.step([INTERACT]);
    expect(getStickMan(sim).action).toBe('seated');
    expect(getFlyingHint(sim)).toBeNull();
    recordUntilLevelStartsAgain(sim);
    // The flight was lost: the stick man is back at the start with a new airplane lying where the
    // letter was, and is told again where it goes.
    expectOnlyNewAirplaneAtLetterPosition(sim);
    expect(getFlyingHint(sim)).toBe('takeToEdge');
  });

  it('is not said after a flight that crossed: the stick man stands on the far side with the airplane beside it', () => {
    const sim = createSimCarryingAirplane();
    walkTo(sim, EDGE - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
    sim.step([INTERACT]);
    sim.step([INTERACT, { type: 'airplane/steer', direction: 1 }]);
    for (let tick = 0; tick < CLIMB_TICKS_THAT_CROSS; tick += 1) {
      sim.step();
    }
    sim.step([{ type: 'airplane/steer', direction: 0 }]);
    for (let tick = 0; tick < 900 && getStickMan(sim).action === 'seated'; tick += 1) {
      sim.step();
    }
    expect(getStickMan(sim).feet.x).toBeGreaterThan(FAR_SIDE);
    expect(getAirplane(sim)!.state).toBe('resting');
    expect(getFlyingHint(sim)).toBeNull();
  });

  it('is not said on a level with no gap to fly over', () => {
    const sim = new Sim({ features, start: { seed: 1, level: 1 } });
    putNewAirplaneOverHead(sim);
    expect(getAirplane(sim)!.state).toBe('carried');
    expect(getFlyingHint(sim)).toBeNull();
    sim.step([INTERACT]);
    expect(getAirplane(sim)!.state).toBe('resting');
    expect(getFlyingHint(sim)).toBeNull();
  });
});

describe('the airplane in a snapshot', () => {
  it('is carried on by a restored sim exactly as by the one it was taken from', () => {
    const sim = createSimCarryingAirplane();
    const restored = new Sim({ features, snapshot: sim.takeSnapshot() });
    for (const each of [sim, restored]) {
      each.step([{ type: 'player/walk', direction: 1 }]);
      for (let tick = 0; tick < 500; tick += 1) {
        each.step();
      }
    }
    expect(restored.takeSnapshot()).toEqual(sim.takeSnapshot());
  });
});

// ---- Helpers ----

const EDGE = airplaneYard.floor[0]!.end.x;
const LETTER_POSITION = airplaneYard.placements.find(
  (placement) => placement.defId === AIRPLANE_LETTER_ID,
)!.position;
const FAR_SIDE = airplaneYard.floor[1]!.start.x;
/**
 * A climb of this many ticks from the boarding crosses the airplane yard's gap: well inside the
 * window `starter.test.ts` holds for a gap of this length.
 */
const CLIMB_TICKS_THAT_CROSS = 28;

const USE_ITEM: Command = { type: 'item/use' };
const INTERACT: Command = { type: 'world/interact' };

/**
 * What becomes of an airplane the stick man lets go of over a gap it dies in, tick by tick with
 * every run of the same state as one: it falls, and the level that starts again when the stick man
 * is out of sight lays a new one on the floor where the letter was. The stick man falls faster
 * than paper does, so the level starts again before the airplane that fell is gone.
 */
const STATES_OF_AIRPLANE_LET_GO_OVER_GAP = ['carried', 'falling', 'resting'];

/**
 * In the airplane yard, where the letter was, with the letter read and put away and the paper it
 * gave folded: the airplane is over the stick man's head from the fold on.
 */
function createSimCarryingAirplane(): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: 3 } });
  walkTo(sim, getLetters(sim)[0]!.position.x);
  // Read the letter, put it away, which selects the paper the stick man holds already, fold.
  for (const command of [INTERACT, INTERACT, USE_ITEM]) {
    sim.step([command]);
  }
  expect(getAirplane(sim)!.state).toBe('carried');
  return sim;
}

/** The same, with the airplane put down in front of the stick man. */
function createSimWithAirplaneOnFloor(): Sim {
  const sim = createSimCarryingAirplane();
  sim.step([INTERACT]);
  expect(getAirplane(sim)!.state).toBe('resting');
  return sim;
}

/**
 * Steps until the stick man has dropped below the floor and the level has started again, the stick
 * man back where it starts, and gives the airplane's state after every tick, every run of the same
 * state as one, with `'lost'` for a tick with no airplane. `check` runs after every tick.
 */
function recordUntilLevelStartsAgain(sim: Sim, check: () => void = () => undefined): string[] {
  const states: string[] = [];
  let hasDroppedBelowFloor = false;
  for (let tick = 0; tick < 1200; tick += 1) {
    sim.step();
    states.push(getAirplane(sim)?.state ?? 'lost');
    check();
    const { feet } = getStickMan(sim);
    hasDroppedBelowFloor ||= feet.y > 0;
    const isBackAtStart = feet.x === airplaneYard.start.x && feet.y === airplaneYard.start.y;
    const hasStartedAgain = hasDroppedBelowFloor && isBackAtStart;
    if (hasStartedAgain) {
      return collapseRepeats(states);
    }
  }
  throw new Error('the level never started again');
}

/** `states` with every run of the same state as one. */
function collapseRepeats<State>(states: readonly State[]): State[] {
  return states.filter((state, index) => state !== states[index - 1]);
}

/**
 * The only airplane there is now is the new one the level that started again laid on the floor
 * where the letter was: the stick man is where it starts, its hands free.
 */
function expectOnlyNewAirplaneAtLetterPosition(sim: Sim): void {
  expect(getStickMan(sim)).toMatchObject({ feet: airplaneYard.start, isCarrying: false });
  expect(getHeldItem(sim).isPutAway).toBe(false);
  expect(getAirplane(sim)).toMatchObject({
    state: 'resting',
    position: LETTER_POSITION,
    facing: 1,
    isOnEdge: false,
  });
}

/** A blow through the middle of the stick man where it is now, from one side to the other. */
function makeBlowAcross(sim: Sim): Blow {
  const { x, y } = getPlayerBody(sim);
  return {
    start: { x: x - 1, y: y - STICK_MAN_HEIGHT / 2 },
    end: { x: x + 1, y: y - STICK_MAN_HEIGHT / 2 },
    thickness: 0.2,
    direction: 1,
  };
}

/** Walks the stick man to `x` and stops it there, within one tick's walk. */
function walkTo(sim: Sim, x: number): void {
  const direction = x > getStickMan(sim).feet.x ? 1 : -1;
  sim.step([{ type: 'player/walk', direction }]);
  for (let tick = 0; tick < 3000 && (x - getStickMan(sim).feet.x) * direction > 0; tick += 1) {
    sim.step();
  }
  sim.step([{ type: 'player/walk', direction: 0 }]);
}

function measureHeightOfJump(sim: Sim): number {
  sim.step([{ type: 'player/jump' }]);
  let highest = 0;
  for (let tick = 0; tick < 90; tick += 1) {
    sim.step();
    highest = Math.max(highest, -getStickMan(sim).feet.y);
  }
  return highest;
}

/** It is past the edge, falls further every tick, and then there is no airplane anywhere. */
function expectAirplaneToFallAndBeLost(sim: Sim): void {
  expect(getAirplane(sim)).toMatchObject({ state: 'falling', isOnEdge: false });
  expect(getAirplane(sim)!.position.x).toBeGreaterThan(EDGE);
  let previousY = getAirplane(sim)!.position.y;
  for (let tick = 0; tick < 600 && getAirplane(sim); tick += 1) {
    sim.step();
    const airplane = getAirplane(sim);
    if (!airplane) {
      break;
    }
    expect(airplane.state).toBe('falling');
    expect(airplane.position.y).toBeGreaterThan(previousY);
    previousY = airplane.position.y;
  }
  expect(previousY).toBeGreaterThan(PLAYER.fallBelowFloor / 2);
  expect(hasAirplane(sim)).toBe(false);
}
