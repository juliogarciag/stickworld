import { describe, expect, it } from 'vitest';
import { airplaneYard } from '../../content/levels/airplaneYard';
import { STICK_MAN_HEIGHT } from '../../content/tuning';
import type { Command } from '../../core/commands';
import { Sim } from '../../core/sim';
import { hashSnapshot } from '../../core/snapshot';
import { features } from '..';
import { putNewAirplaneOverHead } from '../airplane';
import { AIRPLANE } from '../airplane/defs';
import { getAirplane } from '../airplane/view';
import { teachRecipe } from '../crafting';
import { PAPER_AIRPLANE_RECIPE_ID, SPEAR_RECIPE_ID } from '../crafting/defs';
import { getCrafting } from '../crafting/view';
import { canSwitchItemUse, getItemUse } from '../item/view';
import { getPlayerBody, strikePlayerWith } from '../player/body';
import { getStickMan } from '../player/view';
import { getSpear } from '../spear/view';
import { getInteraction } from '../world/view';
import { ITEM_SLOT_COUNT, PAPER_ITEM_ID, SPEAR_ITEM_ID } from './defs';
import { giveItem } from './give';
import { getHeldItem, getItemSlots } from './view';

describe('with both hands on the airplane over its head', () => {
  it('has nothing from a slot in its hand: the spear stays in its slot, which stays the selected one, and every slot is put away', () => {
    const sim = createSimNextToAirplaneWith(SPEAR_ITEM_ID);
    expect(getHeldItem(sim)).toEqual(SPEAR_IN_HAND);
    expect(getSpear(sim)).toMatchObject({ action: 'ready' });
    sim.step([INTERACT]);
    expect(getStickMan(sim).isCarrying).toBe(true);
    expect(getHeldItem(sim)).toEqual(PUT_AWAY);
    expect(getItemSlots(sim)[0]).toEqual(SPEAR_SLOT);
    expect(getItemSlots(sim)).toHaveLength(ITEM_SLOT_COUNT);
    expect(getSpear(sim)).toBeUndefined();
  });

  it('does not thrust the spear: the key answers nothing and a press does nothing', () => {
    const sim = createSimNextToAirplaneWith(SPEAR_ITEM_ID);
    expect(getItemUse(sim)).toBe('thrust');
    sim.step([INTERACT]);
    expect(getItemUse(sim)).toBeNull();
    expect(doesPressingChangeAnything(sim, [[USE_ITEM]])).toBe(false);
    // Put down, the spear is ready: the press did not begin a thrust that waited.
    sim.step([INTERACT]);
    expect(getSpear(sim)).toMatchObject({ action: 'ready' });
  });

  it('does not roll the paper, which is for the spear while there is an airplane: no key is offered and the presses do nothing', () => {
    const sim = createSimNextToAirplaneWith(PAPER_ITEM_ID);
    teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
    teachRecipe(sim, SPEAR_RECIPE_ID);
    // There is one airplane at a time, so there is no fold to make, nor to switch to.
    expect(getItemUse(sim)).toBe('craft');
    expect(canSwitchItemUse(sim)).toBe(false);
    expect(getCrafting(sim)).toMatchObject({ canMake: SPEAR, couldMakeInstead: null });
    sim.step([INTERACT]);
    expect(getItemUse(sim)).toBeNull();
    expect(canSwitchItemUse(sim)).toBe(false);
    expect(getCrafting(sim)).toMatchObject({ canMake: null, couldMakeInstead: null });
    const presses = [[USE_ITEM], [SWITCH_USE], [SWITCH_USE, USE_ITEM]];
    expect(doesPressingChangeAnything(sim, presses)).toBe(false);
    expect(getItemSlots(sim)[0]).toMatchObject({ itemDefId: PAPER_ITEM_ID, isSelected: true });
    // Put down, the paper is what it was, and for what it was for.
    sim.step([INTERACT]);
    expect(getItemUse(sim)).toBe('craft');
    expect(getCrafting(sim)).toMatchObject({ canMake: SPEAR, couldMakeInstead: null });
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]).toMatchObject({ itemDefId: SPEAR_ITEM_ID, isSelected: true });
  });

  it('has no use for the paper while there is an airplane and the fold is all the stick man knows: the sheet waits in its slot, carried or not', () => {
    const sim = createSimNextToAirplaneWith(PAPER_ITEM_ID);
    teachRecipe(sim, PAPER_AIRPLANE_RECIPE_ID);
    expect(getItemUse(sim)).toBeNull();
    expect(getCrafting(sim)).toMatchObject({ canMake: null, couldMakeInstead: null });
    sim.step([INTERACT]);
    expect(getHeldItem(sim)).toEqual(PUT_AWAY);
    expect(doesPressingChangeAnything(sim, [[USE_ITEM], [SWITCH_USE]])).toBe(false);
    sim.step([INTERACT]);
    expect(doesPressingChangeAnything(sim, [[USE_ITEM], [SWITCH_USE]])).toBe(false);
    expect(getHeldItem(sim)).toEqual({ slot: 1, itemDefId: PAPER_ITEM_ID, isPutAway: false });
  });

  it("does nothing on 'inventory/select', for any slot: the selected slot stays the selected one", () => {
    const sim = createSimNextToAirplaneWith(SPEAR_ITEM_ID);
    // A second item, so that there is another slot to choose: the paper, in its hand.
    giveItem(sim, PAPER_ITEM_ID);
    const slots = [
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ];
    expect(getItemSlots(sim)).toEqual(slots);
    sim.step([INTERACT]);
    const presses = getItemSlots(sim).map((itemSlot): Command[] => [
      { type: 'inventory/select', slot: itemSlot.slot },
    ]);
    expect(doesPressingChangeAnything(sim, presses)).toBe(false);
    expect(getHeldItem(sim)).toEqual(PUT_AWAY);
    expect(getItemSlots(sim)).toEqual(slots);
    // Hands free, the same key answers again: it takes the other item in its hand.
    sim.step([INTERACT]);
    expect(getHeldItem(sim)).toEqual({ slot: 2, itemDefId: PAPER_ITEM_ID, isPutAway: false });
    sim.step([SELECT_SLOT_1]);
    expect(getItemSlots(sim)[0]).toEqual(SPEAR_SLOT);
    expect(getHeldItem(sim)).toEqual(SPEAR_IN_HAND);
  });

  it('leaves the one key that puts the airplane down, and with it the selected item is in its hand again with no other press', () => {
    const sim = createSimNextToAirplaneWith(SPEAR_ITEM_ID);
    sim.step([INTERACT]);
    expect(getInteraction(sim)).toBe('putDown');
    sim.step([INTERACT]);
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(getHeldItem(sim)).toEqual(SPEAR_IN_HAND);
    expect(getSpear(sim)).toMatchObject({ action: 'ready' });
    expect(getItemUse(sim)).toBe('thrust');
  });

  it('keeps an empty hand empty: with no item at all nothing is in its hand before, during or after', () => {
    const sim = createSimNextToAirplaneWith(null);
    const emptySlots = [
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ];
    expect(getHeldItem(sim)).toEqual(EMPTY_HAND);
    sim.step([INTERACT]);
    expect(getStickMan(sim).isCarrying).toBe(true);
    expect(getHeldItem(sim)).toEqual(PUT_AWAY);
    expect(getItemSlots(sim)).toEqual(emptySlots);
    sim.step([INTERACT]);
    expect(getStickMan(sim).isCarrying).toBe(false);
    expect(getHeldItem(sim)).toEqual(EMPTY_HAND);
    expect(getItemSlots(sim)).toEqual(emptySlots);
    expect(getSpear(sim)).toBeUndefined();
  });

  it('has its hands free again when the airplane falls out of them into a gap', () => {
    const sim = createSimNextToAirplaneWith(SPEAR_ITEM_ID);
    sim.step([INTERACT]);
    sim.step([WALK_RIGHT]);
    stepUntil(sim, () => !getStickMan(sim).isCarrying);
    expect(getHeldItem(sim)).toEqual(SPEAR_IN_HAND);
    expect(getSpear(sim)).toBeDefined();
  });

  it('is struck down as before: it lets go of the airplane, and the spear is in its slot, on this level and when the level starts again', () => {
    const sim = createSimNextToAirplaneWith(SPEAR_ITEM_ID);
    sim.step([INTERACT]);
    strikePlayerWith(sim, makeBlowAcross(sim));
    // From the blow on it has let go: nothing is put away, before the airplane has begun to fall.
    expect(getHeldItem(sim)).toEqual(SPEAR_IN_HAND);
    sim.step();
    expect(getStickMan(sim)).toMatchObject({ action: 'struck', isCarrying: false });
    expect(getAirplane(sim)!.state).toBe('falling');
    expect(getItemSlots(sim)[0]).toMatchObject({ itemDefId: SPEAR_ITEM_ID, isSelected: true });
    expect(getItemUse(sim)).toBeNull();
    const { level } = sim;
    stepUntil(sim, () => getStickMan(sim).action !== 'struck');
    expect(sim.level).toBe(level);
    expect(getHeldItem(sim)).toEqual(SPEAR_IN_HAND);
  });

  it('is in the snapshot with nothing new stored: a restored sim has the same put away, and gives the same back', () => {
    const sim = createSimNextToAirplaneWith(SPEAR_ITEM_ID);
    sim.step([INTERACT]);
    const restored = new Sim({ features, snapshot: sim.takeSnapshot() });
    expect(getItemSlots(restored)).toEqual(getItemSlots(sim));
    expect(getHeldItem(restored)).toEqual(PUT_AWAY);
    expect(getSpear(restored)).toBeUndefined();
    restored.step([INTERACT]);
    expect(getHeldItem(restored)).toEqual(SPEAR_IN_HAND);
  });
});

describe('seated in the airplane', () => {
  it('has nothing from a slot in its hand for the whole flight: no spear, no key for it, no slot chosen', () => {
    const sim = createSimSeatedWith(SPEAR_ITEM_ID);
    const presses = [[USE_ITEM], [SELECT_SLOT_1], [SWITCH_USE], [USE_ITEM, SELECT_SLOT_1]];
    expect(doesPressingChangeAnything(sim, presses)).toBe(false);
    let ticksSeated = 0;
    while (getStickMan(sim).action === 'seated') {
      expect(getHeldItem(sim)).toEqual(PUT_AWAY);
      expect(getItemSlots(sim)[0]).toEqual(SPEAR_SLOT);
      expect(getSpear(sim)).toBeUndefined();
      expect(getItemUse(sim)).toBeNull();
      // The presses are heard by nothing: the slot stays selected and no thrust begins.
      sim.step([USE_ITEM, SELECT_SLOT_1]);
      ticksSeated += 1;
    }
    expect(ticksSeated).toBeGreaterThan(10);
  });

  it('has the selected item in its hand again when it jumps out, with no press', () => {
    const sim = createSimSeatedWith(SPEAR_ITEM_ID);
    sim.step();
    sim.step([{ type: 'player/jump' }]);
    expect(getStickMan(sim).action).toBe('jumping');
    expect(getHeldItem(sim)).toEqual(SPEAR_IN_HAND);
    expect(getSpear(sim)).toMatchObject({ action: 'ready' });
    expect(getItemUse(sim)).toBe('thrust');
  });

  it('has the selected item in its hand again when it stands up from the airplane that came down on the far side', () => {
    const sim = createSimSeatedWith(SPEAR_ITEM_ID);
    for (let tick = 0; tick < CLIMB_TICKS_THAT_CROSS; tick += 1) {
      sim.step([{ type: 'airplane/steer', direction: 1 }]);
    }
    sim.step([{ type: 'airplane/steer', direction: 0 }]);
    stepUntil(sim, () => getStickMan(sim).action !== 'seated');
    expect(getStickMan(sim).action).toBe('standing');
    expect(getStickMan(sim).feet.x).toBeGreaterThan(airplaneYard.floor[1]!.start.x);
    expect(getHeldItem(sim)).toEqual(SPEAR_IN_HAND);
    expect(getSpear(sim)).toMatchObject({ action: 'ready' });
    expect(getItemUse(sim)).toBe('thrust');
  });
});

// ---- Helpers ----

const SELECT_SLOT_1: Command = { type: 'inventory/select', slot: 1 };
const USE_ITEM: Command = { type: 'item/use' };
const SWITCH_USE: Command = { type: 'item/switchUse' };
const INTERACT: Command = { type: 'world/interact' };
const WALK_RIGHT: Command = { type: 'player/walk', direction: 1 };
const STOP: Command = { type: 'player/walk', direction: 0 };

/**
 * The spear's slot as the view has it, in its hand or put away: it keeps its item and stays
 * selected.
 */
const SPEAR_SLOT = { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true };
const SPEAR_IN_HAND = { slot: 1, itemDefId: SPEAR_ITEM_ID, isPutAway: false };
const EMPTY_HAND = { slot: null, itemDefId: null, isPutAway: false };
const PUT_AWAY = { slot: null, itemDefId: null, isPutAway: true };
const SPEAR = { defId: SPEAR_RECIPE_ID, name: 'spear' };

const EDGE = airplaneYard.floor[0]!.end.x;
/**
 * A climb of this many ticks from the boarding crosses the airplane yard's gap, as in
 * `airplane.test.ts`.
 */
const CLIMB_TICKS_THAT_CROSS = 28;

/**
 * In the airplane yard, past its letter, with an airplane on the floor in front of the stick man,
 * within reach, where it put it down, and the item `itemDefId` in its hand, in slot 1, or for null
 * nothing in either slot. The next interaction lifts the airplane.
 */
function createSimNextToAirplaneWith(itemDefId: number | null): Sim {
  const sim = new Sim({ features, start: { seed: 1, level: airplaneYard.id } });
  // Out of reach of the letter, so that interacting is about the airplane alone.
  walkTo(sim, EDGE - 3);
  putNewAirplaneOverHead(sim);
  expect(getAirplane(sim)!.state).toBe('carried');
  sim.step([INTERACT]);
  expect(getAirplane(sim)!.state).toBe('resting');
  if (itemDefId !== null) {
    expect(giveItem(sim, itemDefId)).toBe(true);
  }
  expect(getHeldItem(sim)).toEqual({
    slot: itemDefId === null ? null : 1,
    itemDefId,
    isPutAway: false,
  });
  expect(getInteraction(sim)).toBe('lift');
  return sim;
}

/**
 * The same stick man, having carried the airplane to the edge, put it down there and boarded it:
 * seated in it on the first tick of its flight, the item `itemDefId` still in the selected slot.
 */
function createSimSeatedWith(itemDefId: number | null): Sim {
  const sim = createSimNextToAirplaneWith(itemDefId);
  sim.step([INTERACT]);
  walkTo(sim, EDGE - AIRPLANE.putDownAhead - 0.2);
  sim.step([INTERACT]);
  expect(getInteraction(sim)).toBe('board');
  sim.step([INTERACT]);
  expect(getStickMan(sim).action).toBe('seated');
  return sim;
}

function walkTo(sim: Sim, x: number): void {
  const direction = x > getStickMan(sim).feet.x ? 1 : -1;
  sim.step([{ type: 'player/walk', direction }]);
  stepUntil(sim, () => (x - getStickMan(sim).feet.x) * direction <= 0);
  sim.step([STOP]);
}

function stepUntil(sim: Sim, isDone: () => boolean): void {
  let ticks = 0;
  while (!isDone()) {
    sim.step();
    ticks += 1;
    if (ticks > 3000) {
      throw new Error('never got there');
    }
  }
}

/**
 * Steps `sim` once for each list of `presses`, and says whether it ended up any different from a
 * copy of it stepped as many times with nothing pressed.
 */
function doesPressingChangeAnything(sim: Sim, presses: readonly (readonly Command[])[]): boolean {
  const untouched = new Sim({ features, snapshot: sim.takeSnapshot() });
  for (const commands of presses) {
    sim.step(commands);
    untouched.step();
  }
  return hashSnapshot(sim.takeSnapshot()) !== hashSnapshot(untouched.takeSnapshot());
}

/** A blow through the middle of the stick man where it is now. */
function makeBlowAcross(sim: Sim) {
  const { x, y } = getPlayerBody(sim);
  return {
    start: { x: x - 1, y: y - STICK_MAN_HEIGHT / 2 },
    end: { x: x + 1, y: y - STICK_MAN_HEIGHT / 2 },
    thickness: 0.2,
    direction: 1 as const,
  };
}
