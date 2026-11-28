import { describe, expect, it } from 'vitest';
import type { Command } from '../../core/commands';
import { createSim } from '../../core/create';
import type { Sim, SimHandle } from '../../core/sim';
import { getAirplane, getFlyingHint } from '../../features/airplane/view';
import { PAPER_AIRPLANE_RECIPE_ID, SPEAR_RECIPE_ID } from '../../features/crafting/defs';
import { getCrafting } from '../../features/crafting/view';
import { clubEnemyDef } from '../../features/enemy/clubEnemy/defs';
import { ENEMY } from '../../features/enemy/defs';
import { getEnemies } from '../../features/enemy/view';
import { FLAG_DEF_ID } from '../../features/flag/defs';
import { getFlag } from '../../features/flag/view';
import { GAME_END } from '../../features/game/defs';
import { getGame } from '../../features/game/view';
import { AIRPLANE_ITEM_ID, PAPER_ITEM_ID, SPEAR_ITEM_ID } from '../../features/inventory/defs';
import { getItemSlots } from '../../features/inventory/view';
import { canSwitchItemUse, getItemUse } from '../../features/item/view';
import { SPEAR_LETTER_ID } from '../../features/letter/defs';
import { getFallenItem, getLetter } from '../../features/letter/view';
import { PLAYER } from '../../features/player/defs';
import { getStickMan } from '../../features/player/view';
import { SPEAR } from '../../features/spear/defs';
import { getInteraction } from '../../features/world/view';
import { STICK_MAN_WIDTH, TICK_RATE } from '../tuning';
import { levels } from './index';
import { level3 } from './level3';
import { level4 } from './level4';

describe('level 4', () => {
  it('is the last level: its flag ends the game', () => {
    expect(levels[levels.length - 1]).toBe(level4);
    expect(getFlag(createSim({ level: 4 }))!.isFinalFlag).toBe(true);
  });

  it('has the letter out of the enemy’s sight, room to back away in before the stretch it guards, and the flag far enough behind it for a torn enemy to be gone', () => {
    // The enemy at its post does not see the stick man that reads the letter.
    expect(POST.x - LETTER_AT.x).toBeGreaterThan(clubEnemyDef.sightDistance + SIGHT_MARGIN);
    // From the letter to where the enemy can come is further than its club and the spear reach.
    expect(STRETCH.start - LETTER_AT.x).toBeGreaterThan(2 * SPEAR.reach);
    // Wherever in its stretch it is torn by a stick man that comes from the start, its halves are
    // off the sheet before the flag is reached.
    const secondsTorn = ENEMY.tearSeconds + ENEMY.lieSeconds + ENEMY.leaveSeconds;
    expect((FLAG_AT.x - STRETCH.end) / PLAYER.walkSpeed).toBeGreaterThan(secondsTorn);
    // The letter is not read while the level's name is still being written above the start.
    expect((LETTER_AT.x - level4.start.x) / PLAYER.walkSpeed).toBeGreaterThan(
      SECONDS_BEFORE_LETTER,
    );
  });

  it('is finished the intended way: the stick man reads the letter, rolls the paper into the spear, tears the enemy that comes for it and walks to the flag, which ends the game', () => {
    const sim = createSim({ level: 4 });
    expect(getItemUse(sim)).toBeNull();
    walkTo(sim, LETTER_AT.x);
    expect(getEnemies(sim)[0]!.action).toBe('waiting');
    expect(getInteraction(sim)).toBe('read');
    sim.step([INTERACT]);
    expect(getLetter(sim)!.isBeingRead).toBe(true);
    sim.step([INTERACT]);
    expect(getItemSlots(sim)).toEqual([{ slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true }]);
    expect(getItemUse(sim)).toBe('craft');
    expect(getCrafting(sim).canMake!.defId).toBe(SPEAR_RECIPE_ID);
    // It knows one recipe: there is nothing to switch to.
    expect(canSwitchItemUse(sim)).toBe(false);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]!.itemDefId).toBe(SPEAR_ITEM_ID);
    expect(getItemUse(sim)).toBe('thrust');

    const wasStruck = thrustAtEnemyAndWalkToFlag(sim);
    expect(wasStruck).toBe(false);
    expect(getFlag(sim)).toMatchObject({ isReached: true, isFinalFlag: true });
    // The torn enemy is off the sheet by the time the flag is reached.
    expect(getEnemies(sim)).toEqual([]);

    // No level follows: the game is over. The stick man stays where it is, cheering, until playing
    // again is offered.
    const stoodAt = getStickMan(sim).feet;
    for (let tick = 0; tick < Math.round(GAME_END.playAgainAfter * TICK_RATE) - 5; tick += 1) {
      sim.step([WALK_RIGHT]);
    }
    expect(sim.level).toBe(4);
    expect(getFlag(sim)).toMatchObject({ isReached: true, raised: 1, isFinalFlag: true });
    expect(getStickMan(sim)).toMatchObject({ action: 'cheering', feet: stoodAt });
    expect(getGame(sim)).toEqual({ isOver: true, isPlayAgainOffered: false });
  });

  it.each(buildArrivals())(
    'reads the same for the stick man that comes from level 3 with %s: the letter gives a sheet for the spear, the airplane is the other thing to make, and the spear gets it to the flag',
    (_, arrive, slotOnArrival) => {
      const sim = createSim({ level: 3 }) as Sim;
      arrive(sim);
      sim.startLevel(4);
      expect(getItemSlots(sim)[0]!.itemDefId).toBe(slotOnArrival);
      expect(getAirplane(sim)).toBeUndefined();
      // With no gap on the sheet, nothing says to take an airplane to an edge.
      expect(getFlyingHint(sim)).toBeNull();
      walkTo(sim, LETTER_AT.x);
      sim.step([INTERACT]);
      sim.step([INTERACT]);
      // One slot: the sheet takes the place of an airplane, and paper it had is the sheet.
      expect(getItemSlots(sim)).toEqual([{ slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true }]);
      expect(getFallenItem(sim)).toBeUndefined();
      // The letter read last says what the paper is for; the other recipe is one switch away.
      expect(getCrafting(sim).canMake!.defId).toBe(SPEAR_RECIPE_ID);
      expect(getCrafting(sim).couldMakeInstead!.defId).toBe(PAPER_AIRPLANE_RECIPE_ID);
      expect(canSwitchItemUse(sim)).toBe(true);
      sim.step([USE_ITEM]);
      expect(getItemSlots(sim)[0]!.itemDefId).toBe(SPEAR_ITEM_ID);
      expect(thrustAtEnemyAndWalkToFlag(sim)).toBe(false);
      expect(getGame(sim).isOver).toBe(true);
    },
  );

  it('is tried again without the chores: struck down with the spear, the stick man starts again with the spear in its hand, no letter to read and the enemy back at its post', () => {
    const sim = createSim({ level: 4 });
    walkTo(sim, LETTER_AT.x);
    for (const command of [INTERACT, INTERACT, USE_ITEM]) {
      sim.step([command]);
    }
    // It walks into the club without thrusting.
    sim.step([WALK_RIGHT]);
    stepUntil(sim, () => getStickMan(sim).action === 'struck');
    stepUntil(sim, () => getStickMan(sim).action !== 'struck');
    expect(sim.level).toBe(4);
    expect(getStickMan(sim).feet).toEqual(level4.start);
    expect(getItemSlots(sim)).toEqual([{ slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true }]);
    expect(getLetter(sim)).toBeUndefined();
    expect(getEnemies(sim)).toMatchObject([{ position: { x: POST.x }, torn: null }]);
    expect(thrustAtEnemyAndWalkToFlag(sim)).toBe(false);
  });

  it('is not finished by walking to the flag: without the spear the stick man is struck down and starts again, every time', () => {
    const sim = createSim({ level: 4 });
    let timesStruck = 0;
    let wasStruck = false;
    let furthest = 0;
    for (let tick = 0; tick < 40 * TICK_RATE; tick += 1) {
      // The key is still held when the level starts again: the client sends the walk again.
      sim.step(getStickMan(sim).walkDirectionAsked === 1 ? [] : [WALK_RIGHT]);
      const isStruck = getStickMan(sim).action === 'struck';
      const isStruckNow = isStruck && !wasStruck;
      timesStruck += isStruckNow ? 1 : 0;
      wasStruck = isStruck;
      furthest = Math.max(furthest, getStickMan(sim).feet.x);
    }
    expect(timesStruck).toBeGreaterThan(1);
    expect(getFlag(sim)!.isReached).toBe(false);
    expect(furthest).toBeLessThan(POST.x);
  });

  it('is not finished with the paper unrolled, nor with an airplane folded from it: neither does anything to the enemy', () => {
    for (const commandsAfterReading of [[], [SWITCH_USE, USE_ITEM]]) {
      const sim = createSim({ level: 3 }) as Sim;
      readLevel3Letter(sim);
      sim.startLevel(4);
      walkTo(sim, LETTER_AT.x);
      for (const command of [INTERACT, INTERACT, ...commandsAfterReading]) {
        sim.step([command]);
      }
      sim.step([WALK_RIGHT]);
      stepUntil(sim, () => getStickMan(sim).action === 'struck');
      expect(getEnemies(sim)[0]!.torn).toBeNull();
      expect(getFlag(sim)!.isReached).toBe(false);
    }
  });

  it('is not finished by running at the enemy and jumping, whenever the stick man takes off: the swing reaches higher than a jump', () => {
    const ticksToPost = Math.ceil(((POST.x - level4.start.x) / PLAYER.walkSpeed) * TICK_RATE);
    for (let jumpAtTick = 0; jumpAtTick <= ticksToPost; jumpAtTick += 1) {
      const sim = createSim({ level: 4 });
      sim.step([WALK_RIGHT]);
      let wasStruck = false;
      for (let tick = 0; tick < 2 * ticksToPost && !wasStruck; tick += 1) {
        sim.step(tick === jumpAtTick ? [JUMP] : []);
        wasStruck = getStickMan(sim).action === 'struck';
      }
      expect(wasStruck, `jumping at tick ${jumpAtTick}`).toBe(true);
      expect(getFlag(sim)!.isReached).toBe(false);
    }
  });

  it('is not finished by walking into the enemy between two swings: its body is in the way', () => {
    const sim = createSim({ level: 4 });
    makeEnemySwingAtNothing(sim);
    sim.step([WALK_RIGHT]);
    let furthest = 0;
    for (let tick = 0; tick < 4 * TICK_RATE && getStickMan(sim).action !== 'struck'; tick += 1) {
      sim.step();
      furthest = Math.max(furthest, getStickMan(sim).feet.x);
    }
    expect(getStickMan(sim).action).toBe('struck');
    expect(furthest).toBeLessThan(getEnemies(sim)[0]!.position.x - clubEnemyDef.width / 2);
  });

  it('can be finished without the spear, and only one way: after the enemy has swung at nothing, a jump that takes off in a window of most of a second clears it', () => {
    const jumpsThatClear = TICKS_BACK_IN.filter((jumpAtTick) =>
      doesJumpClearEnemy({ ticksWaitedAfterSwing: 0, jumpAtTick }),
    );
    // Sooner, the stick man comes down in front of the enemy or on it and is there for the next
    // swing; later, the club is up again before the stick man is over. Tuning the enemy or how the
    // stick man moves changes this window; widen or narrow it on purpose, never by accident.
    expect(jumpsThatClear).toEqual(
      TICKS_BACK_IN.filter(
        (tick) => JUMP_THAT_CLEARS.start <= tick && tick <= JUMP_THAT_CLEARS.end,
      ),
    );
    // It is the harder way, not a trick of one tick: the enemy has to be made to swing first (a
    // jump on a straight run never clears it, above), and then the jump has this long. The spear
    // asks for one press with the enemy in reach.
    const seconds = (JUMP_THAT_CLEARS.end - JUMP_THAT_CLEARS.start + 1) / TICK_RATE;
    expect(seconds).toBeGreaterThanOrEqual(0.5);
    expect(seconds).toBeLessThan(clubEnemyDef.recoverSeconds / 2);
  });

  it('leaves that jump time to spare: the stick man who waits after the swing before going back in still gets past, up to a point', () => {
    const jumpAtTick = JUMP_THAT_CLEARS.start;
    const waitsThatPass = WAITS.filter((ticksWaitedAfterSwing) =>
      doesJumpClearEnemy({ ticksWaitedAfterSwing, jumpAtTick }),
    );
    expect(waitsThatPass).toEqual(WAITS.filter((ticks) => ticks <= LONGEST_WAIT_THAT_PASSES));
    // Half a second is the least a player is given.
    expect(LONGEST_WAIT_THAT_PASSES / TICK_RATE).toBeGreaterThanOrEqual(0.5);
  });

  it('is not a dead end: after the end the stick man walks and jumps about, cannot leave the sheet, and playing again starts the game over with nothing kept', () => {
    const sim = createSim({ level: 4 });
    walkTo(sim, LETTER_AT.x);
    for (const command of [INTERACT, INTERACT, USE_ITEM]) {
      sim.step([command]);
    }
    thrustAtEnemyAndWalkToFlag(sim);
    sim.step([{ type: 'game/playAgain' }]);
    expect(sim.level).toBe(4);
    for (let tick = 0; tick < Math.round(GAME_END.playAgainAfter * TICK_RATE) + 1; tick += 1) {
      sim.step();
    }
    expect(getGame(sim)).toEqual({ isOver: true, isPlayAgainOffered: true });
    expect(getStickMan(sim).action).toBe('standing');
    // The spear is not thrust under the flag: J has no use after the end. (That K has none with
    // something in reach is held on level 3, where an airplane can lie beside the flag.)
    expect(getItemUse(sim)).toBeNull();

    // Holding a walk key for as long as the stick man likes, jumping all the way, the stick man
    // ends up at the end of the line and not past it.
    const line = level4.floor[0]!;
    for (const [direction, end] of [
      [1, line.end.x],
      [-1, line.start.x],
    ] as const) {
      sim.step([{ type: 'player/walk', direction }]);
      const actions = new Set<string>();
      for (let tick = 0; tick < 16 * TICK_RATE; tick += 1) {
        sim.step(tick % 40 === 0 ? [JUMP] : []);
        actions.add(getStickMan(sim).action);
        expect(getStickMan(sim).feet.y).toBeLessThanOrEqual(0);
      }
      expect([...actions].sort()).toEqual(['jumping', 'walking']);
      expect(Math.abs(getStickMan(sim).feet.x - end)).toBeCloseTo(STICK_MAN_WIDTH / 2, 9);
      expect(sim.level).toBe(4);
      expect(getFlag(sim)!.isReached).toBe(true);
    }

    sim.step([{ type: 'game/playAgain' }]);
    expect(sim.level).toBe(1);
    expect(getStickMan(sim)).toMatchObject({ action: 'standing', feet: levels[0]!.start });
    expect(getGame(sim)).toEqual({ isOver: false, isPlayAgainOffered: false });
    // Nothing is kept from the game before: no spear, and rolling one is not known.
    expect(getItemSlots(sim)).toEqual([{ slot: 1, itemDefId: null, isSelected: false }]);
    expect(getCrafting(sim).knownRecipes).toEqual([]);
    // The letter read in the game before is not remembered, and the enemy is back: on level 4 both
    // are there again.
    (sim as Sim).startLevel(4);
    expect(getLetter(sim)).toMatchObject({ isBeingRead: false });
    expect(getItemSlots(sim)[0]?.itemDefId).toBeNull();
    expect(getEnemies(sim)).toMatchObject([{ position: { x: POST.x }, torn: null }]);
  });
});

// ---- Helpers ----

const WALK_RIGHT: Command = { type: 'player/walk', direction: 1 };
const WALK_LEFT: Command = { type: 'player/walk', direction: -1 };
const STOP: Command = { type: 'player/walk', direction: 0 };
const JUMP: Command = { type: 'player/jump' };
const USE_ITEM: Command = { type: 'item/use' };
const SWITCH_USE: Command = { type: 'item/switchUse' };
const INTERACT: Command = { type: 'world/interact' };

const LETTER_AT = level4.placements.find(
  (placement) => placement.defId === SPEAR_LETTER_ID,
)!.position;
const FLAG_AT = level4.placements.find((placement) => placement.defId === FLAG_DEF_ID)!.position;
/** How much further from the letter than it sees the enemy's post has to be, in metres. */
const SIGHT_MARGIN = 2;
/**
 * The least the walk from the start to the letter takes, in seconds: about how long the view takes
 * to write the level's name over where the stick man starts, which the sim cannot ask it.
 */
const SECONDS_BEFORE_LETTER = 1.5;
/** The enemy's post, and the stretch of floor it guards and does not leave. */
const POST = level4.enemies![0]!.position;
const STRETCH = {
  start: POST.x - clubEnemyDef.guardedStretch,
  end: POST.x + clubEnemyDef.guardedStretch,
};

/** On level 3, with what its letter is for: the letter read and put away, the paper in hand. */
function readLevel3Letter(sim: SimHandle): void {
  walkTo(sim, level3.placements.find((placement) => placement.defId !== FLAG_DEF_ID)!.position.x);
  sim.step([INTERACT]);
  sim.step([INTERACT]);
  expect(getItemSlots(sim)[0]!.itemDefId).toBe(PAPER_ITEM_ID);
}

/**
 * What the stick man may hold when level 3 is behind it, each as what it does on level 3 before
 * level 4 starts, and what is in its slot when it does. It knows the airplane in every case.
 */
function buildArrivals(): (readonly [string, (sim: SimHandle) => void, number | null])[] {
  return [
    ['the paper', readLevel3Letter, PAPER_ITEM_ID],
    [
      'an airplane in its slot',
      (sim) => {
        readLevel3Letter(sim);
        sim.step([USE_ITEM]);
      },
      AIRPLANE_ITEM_ID,
    ],
    [
      'nothing, the airplane it flew left on the floor',
      (sim) => {
        readLevel3Letter(sim);
        sim.step([USE_ITEM]);
        sim.step([USE_ITEM]);
        expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
      },
      null,
    ],
  ];
}

/**
 * After the enemy has swung at nothing and the stick man has started back in, the ticks on which a
 * jump clears it, counted from the tick the stick man starts walking back: from `start` to `end`.
 */
const JUMP_THAT_CLEARS = { start: 41, end: 90 };
/** Every tick tried for that jump: from the stick man starting back until it is at the body. */
const TICKS_BACK_IN = Array.from({ length: 120 }, (_, tick) => tick);
/** Every wait tried between the end of the swing and going back in, in ticks. */
const WAITS = Array.from({ length: 81 }, (_, ticks) => ticks);
/**
 * The longest the stick man may stand still after the club has come down, in ticks, and still get
 * past, jumping as early as clears the enemy.
 */
const LONGEST_WAIT_THAT_PASSES = 46;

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

/**
 * With the spear in its hand the stick man walks right, thrusts once as the enemy comes into the
 * spear's reach and walks on, never stopping, until the flag is reached. True when it was struck
 * on the way.
 */
function thrustAtEnemyAndWalkToFlag(sim: SimHandle): boolean {
  sim.step([WALK_RIGHT]);
  stepUntil(sim, () => getEnemies(sim)[0]!.position.x - getStickMan(sim).feet.x <= SPEAR.reach);
  sim.step([USE_ITEM]);
  let wasStruck = false;
  stepUntil(sim, () => {
    wasStruck ||= getStickMan(sim).action === 'struck';
    return wasStruck || getFlag(sim)!.isReached;
  });
  sim.step([STOP]);
  return wasStruck;
}

/**
 * The stick man walks at the enemy until its club goes back, walks away until the club has come
 * down, and stops.
 */
function makeEnemySwingAtNothing(sim: SimHandle): void {
  sim.step([WALK_RIGHT]);
  stepUntil(sim, () => getEnemies(sim)[0]!.action === 'windingUp');
  sim.step([WALK_LEFT]);
  stepUntil(sim, () => getEnemies(sim)[0]!.action === 'recovering');
  sim.step([STOP]);
}

/**
 * The way past the enemy without the spear, on a fresh level 4: the enemy swings at nothing, the
 * stick man waits, walks back in and jumps `jumpAtTick` ticks after it started back. True when it
 * reached the flag without being struck.
 */
function doesJumpClearEnemy(play: { ticksWaitedAfterSwing: number; jumpAtTick: number }): boolean {
  const sim = createSim({ level: 4 });
  makeEnemySwingAtNothing(sim);
  for (let tick = 0; tick < play.ticksWaitedAfterSwing; tick += 1) {
    sim.step();
  }
  sim.step([WALK_RIGHT]);
  let wasStruck = false;
  for (let tick = 0; tick < 12 * TICK_RATE && !wasStruck && !getFlag(sim)!.isReached; tick += 1) {
    sim.step(tick === play.jumpAtTick ? [JUMP] : []);
    wasStruck = getStickMan(sim).action === 'struck';
  }
  return !wasStruck && getFlag(sim)!.isReached;
}
