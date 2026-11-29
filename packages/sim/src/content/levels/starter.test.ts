import { describe, expect, it } from 'vitest';
import type { Command } from '../../core/commands';
import { Sim } from '../../core/sim';
import type { SimSnapshot } from '../../core/snapshot';
import { features } from '../../features';
import { AIRPLANE, FLIGHT } from '../../features/airplane/defs';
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
import { PAPER_ITEM_ID, SPEAR_ITEM_ID } from '../../features/inventory/defs';
import { getHeldItem, getItemSlots } from '../../features/inventory/view';
import { canSwitchItemUse, getItemUse } from '../../features/item/view';
import { AIRPLANE_LETTER_ID, LETTER, SPEAR_LETTER_ID } from '../../features/letter/defs';
import { getLetters, getSpareItems } from '../../features/letter/view';
import { getNotes } from '../../features/note/view';
import { PLAYER } from '../../features/player/defs';
import { getStickMan } from '../../features/player/view';
import { SPEAR } from '../../features/spear/defs';
import { getInteraction } from '../../features/world/view';
import { STICK_MAN_HEIGHT, TICK_RATE } from '../tuning';
import { levels } from './index';
import { starter } from './starter';

describe('the Starter level', () => {
  it('is the whole game so far: the first level, and its flag ends the game', () => {
    expect(levels).toEqual([starter]);
    expect(getFlag(createSim())!.isFinalFlag).toBe(true);
  });

  it('has, from left to right: a walk, a small gap and a larger one that a jump clears, the airplane’s letter, a gap far too long to jump, the spear’s letter, the enemy and the flag', () => {
    const small = SMALL_GAP.end - SMALL_GAP.start;
    const larger = LARGER_GAP.end - LARGER_GAP.start;
    expect(small).toBeLessThan(larger / 1.5);
    expect(larger).toBeLessThan(LONGEST_JUMP);
    expect(LONG_GAP.end - LONG_GAP.start).toBeGreaterThan(3 * LONGEST_JUMP);
    const placesInOrder = [
      starter.start.x,
      SMALL_GAP.start,
      LARGER_GAP.end,
      AIRPLANE_LETTER_AT.x,
      LONG_GAP.start,
      LONG_GAP.end,
      SPEAR_LETTER_AT.x,
      STRETCH.start,
      POST.x,
      STRETCH.end,
      FLAG_AT.x,
    ];
    expect(placesInOrder).toEqual([...placesInOrder].sort((left, right) => left - right));
    // Neither letter is read while the level's name is still being written above the start, and
    // the airplane's is far enough from the edge to fold the paper before getting there.
    expect(AIRPLANE_LETTER_AT.x - LARGER_GAP.end).toBeGreaterThan(STICK_MAN_HEIGHT);
    expect(LONG_GAP.start - AIRPLANE_LETTER_AT.x).toBeGreaterThan(2 * STICK_MAN_HEIGHT);
  });

  it('has the spear’s letter out of the enemy’s sight, room to back away in before the stretch it guards, and the flag far enough behind it for a torn enemy to be gone', () => {
    // The enemy at its post does not see the stick man that reads the letter.
    expect(POST.x - SPEAR_LETTER_AT.x).toBeGreaterThan(clubEnemyDef.sightDistance + 2);
    // From the letter to where the enemy can come is further than its club and the spear reach.
    expect(STRETCH.start - SPEAR_LETTER_AT.x).toBeGreaterThan(2 * SPEAR.reach);
    // Wherever in its stretch it is torn by a stick man that comes from the letter, its halves are
    // off the sheet before the flag is reached.
    const secondsTorn = ENEMY.tearSeconds + ENEMY.lieSeconds + ENEMY.leaveSeconds;
    expect((FLAG_AT.x - STRETCH.end) / PLAYER.walkSpeed).toBeGreaterThan(secondsTorn);
  });

  it('is finished the intended way: walk, jump both gaps, read the letter, fold the paper and fly, read the second letter, roll the spear, tear the enemy and walk to the flag, which ends the game', () => {
    const sim = createSim();
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getLetters(sim).map((letter) => letter.defId)).toEqual([
      AIRPLANE_LETTER_ID,
      SPEAR_LETTER_ID,
    ]);
    expect(getNotesStillThere(sim)).toEqual(['Stickworld', 'walk', 'jump', SPEAR_NOTE]);

    // A walk, and the note about it is rubbed out.
    walkTo(sim, SMALL_GAP.start - 2);
    expect(getNotesStillThere(sim)).toEqual(['Stickworld', 'jump', SPEAR_NOTE]);

    // Two jumps, and the note about jumping goes after the first.
    jumpOver(sim, SMALL_GAP);
    expect(getNotesStillThere(sim)).toEqual(['Stickworld', SPEAR_NOTE]);
    jumpOver(sim, LARGER_GAP);
    expect(sim.level).toBe(starter.id);
    expect(getItemUse(sim)).toBeNull();

    // The first letter: it teaches the airplane and gives the sheet it is folded from.
    walkTo(sim, AIRPLANE_LETTER_AT.x);
    expect(getInteraction(sim)).toBe('read');
    sim.step([INTERACT]);
    expect(getLetters(sim)[0]).toMatchObject({ isBeingRead: true, teaches: 'paper airplane' });
    expect(getLetters(sim)[0]!.text).toMatch(/sheet of paper/);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getInteraction(sim)).toBe('putLetterAway');
    sim.step([INTERACT]);
    expect(getLetters(sim).map((letter) => letter.defId)).toEqual([SPEAR_LETTER_ID]);
    expect(getItemUse(sim)).toBe('craft');
    expect(getCrafting(sim).canMake!.defId).toBe(PAPER_AIRPLANE_RECIPE_ID);
    expect(canSwitchItemUse(sim)).toBe(false);
    sim.step([USE_ITEM]);
    // The fold leaves no item: the airplane is over the stick man's head, and no slot holds it.
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getStickMan(sim).isCarrying).toBe(true);
    expect(getItemSlots(sim)).toEqual(NO_ITEMS);
    expect(getItemUse(sim)).toBeNull();
    expect(getInteraction(sim)).toBe('putDown');
    expect(getFlyingHint(sim)).toBe('takeToEdge');

    // The flight: carried to the edge, put down on it, boarded, a climb of the right length, and
    // let go.
    playFlightAcross(sim);
    const landedAt = getStickMan(sim).feet;
    expect(getStickMan(sim).action).toBe('standing');
    expect(landedAt.y).toBe(0);
    expect(landedAt.x).toBeGreaterThan(LONG_GAP.end);
    expect(landedAt.x).toBeLessThan(SPEAR_LETTER_AT.x - LETTER.reach);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getItemSlots(sim)).toEqual(NO_ITEMS);
    expect(getEnemies(sim)[0]).toMatchObject({ action: 'waiting', position: { x: POST.x } });

    // The second letter: it teaches the spear and gives the sheet it is rolled from, and the paper
    // is for the spear, with no switch to offer while the airplane it came in is there.
    walkTo(sim, SPEAR_LETTER_AT.x);
    expect(getInteraction(sim)).toBe('read');
    sim.step([INTERACT]);
    expect(getLetters(sim)[0]).toMatchObject({ isBeingRead: true, teaches: 'spear' });
    expect(getLetters(sim)[0]!.text).toMatch(/sheet of paper/);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    sim.step([INTERACT]);
    expect(getLetters(sim)).toEqual([]);
    expect(getEnemies(sim)[0]!.action).toBe('waiting');
    expect(getCrafting(sim).canMake!.defId).toBe(SPEAR_RECIPE_ID);
    expect(getCrafting(sim).couldMakeInstead).toBeNull();
    expect(canSwitchItemUse(sim)).toBe(false);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)[0]!.itemDefId).toBe(SPEAR_ITEM_ID);
    expect(getItemUse(sim)).toBe('thrust');

    // The enemy, torn by one thrust as it comes, and the flag.
    expect(thrustAtEnemyAndWalkToFlag(sim)).toBe(false);
    expect(getFlag(sim)).toMatchObject({ isReached: true, isFinalFlag: true });
    expect(getEnemies(sim)).toEqual([]);
    expect(sim.level).toBe(starter.id);
    expect(getGame(sim)).toEqual({ isOver: true, isPlayAgainOffered: false });
    // Nothing fell from the sky on the way: the stick man never lacked what a letter was for.
    expect(getSpareItems(sim)).toEqual([]);
  });

  it('is not a dead end: once playing again is offered it starts the game over with nothing kept, both letters back on the floor and the enemy at its post', () => {
    const sim = restore(getSnapshotWithSpear());
    thrustAtEnemyAndWalkToFlag(sim);
    for (let tick = 0; tick < Math.round(GAME_END.playAgainAfter * TICK_RATE) + 1; tick += 1) {
      sim.step();
    }
    expect(getGame(sim)).toEqual({ isOver: true, isPlayAgainOffered: true });
    sim.step([{ type: 'game/playAgain' }]);
    expect(sim.level).toBe(starter.id);
    expect(getStickMan(sim)).toMatchObject({ action: 'standing', feet: starter.start });
    expect(getGame(sim)).toEqual({ isOver: false, isPlayAgainOffered: false });
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getCrafting(sim).knownRecipes).toEqual([]);
    expect(getLetters(sim).map((letter) => letter.defId)).toEqual([
      AIRPLANE_LETTER_ID,
      SPEAR_LETTER_ID,
    ]);
    expect(getSpareItems(sim)).toEqual([]);
    expect(getEnemies(sim)).toMatchObject([{ position: { x: POST.x }, torn: null }]);
  });
});

describe('the Starter level’s two gaps to jump', () => {
  it('are not walked over: the stick man falls into the first and the level starts again', () => {
    const sim = createSim();
    sim.step([WALK_RIGHT]);
    const furthestStoodAt = stepUntilLevelStartsAgain(sim);
    expect(furthestStoodAt).toBeLessThanOrEqual(SMALL_GAP.start);
    expect(getStickMan(sim).feet).toEqual(starter.start);
  });

  it('are an easy jump and a harder one: the first is cleared from anywhere in most of a second of walking up to it, the second only from near its edge', () => {
    const clearsSmall = TAKE_OFFS.filter((ticksBeforeEdge) =>
      doesJumpClear(SMALL_GAP, ticksBeforeEdge),
    );
    const clearsLarger = TAKE_OFFS.filter((ticksBeforeEdge) =>
      doesJumpClear(LARGER_GAP, ticksBeforeEdge),
    );
    // How many ticks before the stick man would walk off the edge it takes off: tuning the jump or
    // the gaps changes these windows; widen or narrow them on purpose, never by accident.
    expect(clearsSmall).toEqual(
      TAKE_OFFS.filter(
        (ticks) => SMALL_GAP_TAKE_OFF.start <= ticks && ticks <= SMALL_GAP_TAKE_OFF.end,
      ),
    );
    expect(clearsLarger).toEqual(
      TAKE_OFFS.filter(
        (ticks) => LARGER_GAP_TAKE_OFF.start <= ticks && ticks <= LARGER_GAP_TAKE_OFF.end,
      ),
    );
    expect(clearsSmall.length / TICK_RATE).toBeGreaterThan(0.5);
    // The harder one still leaves a quarter of a second, and no more than half the first.
    expect(clearsLarger.length / TICK_RATE).toBeGreaterThanOrEqual(0.25);
    expect(clearsLarger.length).toBeLessThanOrEqual(clearsSmall.length / 2);
  });

  it('is not cleared, the larger one, by a tap of the key: the hop is too short, and the key has to be held', () => {
    const sim = createSim();
    jumpOver(sim, SMALL_GAP);
    walkTo(sim, LARGER_GAP.start - TAKE_OFF_BEFORE_EDGE);
    sim.step([WALK_RIGHT, JUMP]);
    for (let tick = 0; tick < 6; tick += 1) {
      sim.step();
    }
    sim.step([{ type: 'player/letGoOfJump' }]);
    stepUntilLevelStartsAgain(sim);
    expect(getStickMan(sim).feet).toEqual(starter.start);
  });

  it('are jumped with the airplane over its head as with free hands, as a level that starts again asks: the same take-offs from the floor clear each with the airplane kept, and a jump asked for after the edge lands the stick man but lets go of the airplane', () => {
    for (const gap of [SMALL_GAP, LARGER_GAP]) {
      const jumps = TAKE_OFFS.map((ticksBeforeEdge) => ({
        ticksBeforeEdge,
        ...playCarryingJump(gap, ticksBeforeEdge),
      }));
      const freeHands = gap === SMALL_GAP ? SMALL_GAP_TAKE_OFF : LARGER_GAP_TAKE_OFF;
      const carrying =
        gap === SMALL_GAP ? SMALL_GAP_TAKE_OFF_CARRYING : LARGER_GAP_TAKE_OFF_CARRYING;
      // The stick man itself lands from the take-offs that clear the gap with free hands.
      expect(jumps.filter((jump) => jump.isCleared).map((jump) => jump.ticksBeforeEdge)).toEqual(
        TAKE_OFFS.filter((ticks) => freeHands.start <= ticks && ticks <= freeHands.end),
      );
      // Tuning the jump it has carrying, or the gaps, changes these windows; widen or narrow them
      // on purpose, never by accident.
      expect(
        jumps.filter((jump) => jump.isAirplaneKept).map((jump) => jump.ticksBeforeEdge),
      ).toEqual(TAKE_OFFS.filter((ticks) => carrying.start <= ticks && ticks <= carrying.end));
      // The one difference: a jump asked for after the edge is forgiven, but the stick man that
      // has dropped below the floor line has let go of the airplane by then.
      expect(carrying).toEqual({ start: 0, end: freeHands.end });
    }
    // The harder one still leaves most of a quarter of a second with the airplane kept.
    const ticksOverLarger = LARGER_GAP_TAKE_OFF_CARRYING.end - LARGER_GAP_TAKE_OFF_CARRYING.start;
    expect((ticksOverLarger + 1) / TICK_RATE).toBeGreaterThanOrEqual(0.2);
  });
});

describe('the Starter level’s long gap', () => {
  it('cannot be jumped, whenever the stick man takes off, with the airplane over its head or put down first: the stick man never stands past it, and the level starts again', () => {
    // Every take-off is tried with the airplane over its head and with it put down first: the
    // jump is as high either way.
    for (const isCarrying of [true, false]) {
      for (const ticksBeforeEdge of TAKE_OFFS) {
        const sim = restore(getSnapshotBeforeLongGap());
        sim.step(isCarrying ? [] : [INTERACT]);
        expect(getStickMan(sim).isCarrying).toBe(isCarrying);
        sim.step([WALK_RIGHT]);
        const ticksToEdge = countTicksToWalk(LONG_GAP.start - getStickMan(sim).feet.x);
        for (let tick = 0; tick < ticksToEdge - ticksBeforeEdge; tick += 1) {
          sim.step();
        }
        sim.step([JUMP]);
        const furthestStoodAt = stepUntilLevelStartsAgain(sim);
        const context = `${ticksBeforeEdge} ticks before the edge, carrying: ${isCarrying}`;
        expect(furthestStoodAt, context).toBeLessThanOrEqual(LONG_GAP.start);
        expect(getFlag(sim)!.isReached).toBe(false);
      }
    }
  });

  it('is hard but fair: every climb of a length in a window of a third of a second crosses, lands short of the spear’s letter, and nothing but letting go is asked after it', () => {
    expect(
      (CLIMB_THAT_CROSSES.end - CLIMB_THAT_CROSSES.start + 1) / TICK_RATE,
    ).toBeGreaterThanOrEqual(0.33);
    for (let ticks = 0; ticks <= 2 * CLIMB_THAT_CROSSES.end; ticks += 1) {
      const sim = restore(getSnapshotBoarded());
      playFlight(sim, makeClimbFor(ticks));
      const doesCross = CLIMB_THAT_CROSSES.start <= ticks && ticks <= CLIMB_THAT_CROSSES.end;
      if (!doesCross) {
        // Shorter, it sinks under the far edge; longer, it stalls over the gap.
        expectLevelStartedAgainCarryingAirplane(sim, `climbing for ${ticks} ticks`);
        continue;
      }
      expect(getStickMan(sim), `climbing for ${ticks} ticks`).toMatchObject({
        action: 'standing',
        feet: { y: 0 },
      });
      expect(getStickMan(sim).feet.x, `climbing for ${ticks} ticks`).toBeGreaterThan(LONG_GAP.end);
      // The letter is ahead of wherever such a flight comes down: it is walked past, not flown
      // over.
      expect(getStickMan(sim).feet.x, `climbing for ${ticks} ticks`).toBeLessThan(
        SPEAR_LETTER_AT.x - LETTER.reach,
      );
    }
  });

  it('cannot be finished by boarding and doing nothing, nor by climbing all the way: the level starts again', () => {
    for (const ticks of [0, Infinity]) {
      const sim = restore(getSnapshotBoarded());
      let wasOverFarSide = false;
      playFlight(sim, makeClimbFor(ticks), (airplane) => {
        wasOverFarSide ||= airplane.position.x >= LONG_GAP.end && airplane.position.y < 0;
      });
      expect(wasOverFarSide, `climbing for ${ticks} ticks`).toBe(false);
      expectLevelStartedAgainCarryingAirplane(sim, `climbing for ${ticks} ticks`);
    }
  });
});

describe('no flight on the Starter level', () => {
  it('can end where the enemy sees the stick man, or behind it: an airplane kept level until it stalls falls short of that, by what the glide loses every second', () => {
    // Over the far side an airplane is never lower than it left, so what it climbed and dived has
    // cost it speed, not given any: it is no faster than it left less what it has lost since. It
    // stalls no later than `secondsAloft` after leaving, and has gone no further than that speed
    // adds up to.
    const secondsAloft = (FLIGHT.launchSpeed - FLIGHT.stallSpeed) / FLIGHT.speedLostPerSecond;
    const furthestGlide = ((FLIGHT.launchSpeed + FLIGHT.stallSpeed) / 2) * secondsAloft;
    expect(FLIGHT.speedGainedPerMetreDived).toBeLessThan(FLIGHT.speedLostPerMetreClimbed);
    // What is left to the stick man after the stall: the airplane's fall, or a jump out of it.
    expect(LONG_GAP.start + furthestGlide + DRIFT_AFTER_STALL).toBeLessThan(ENEMY_SIGHT_START);
  });

  it('does, of those tried: after a dive or none, held level at every height, with a jump out at the end, the stick man is never seen by the enemy, and stands short of its sight', () => {
    let furthestStoodAt = 0;
    for (const diveTicks of [0, 6, 12, 18]) {
      for (const pitchHeld of [-0.08, -0.04, 0, 0.02, 0.04, 0.08, 0.12, 0.2]) {
        for (const heightHeld of [0.2, 0.5, 1, 2, 3.5]) {
          for (const doesJumpOut of [false, true]) {
            const sim = restore(getSnapshotBoarded());
            const flight = { diveTicks, pitchHeld, heightHeld, doesJumpOut };
            const { stoodAt, wasSeenByEnemy } = playLongestFlight(sim, flight);
            const context = JSON.stringify(flight);
            expect(wasSeenByEnemy, context).toBe(false);
            if (stoodAt !== undefined) {
              expect(stoodAt, context).toBeLessThan(ENEMY_SIGHT_START);
              furthestStoodAt = Math.max(furthestStoodAt, stoodAt);
            }
          }
        }
      }
    }
    // The flights tried do get most of the way the bound allows: the bound is not slack by much.
    expect(furthestStoodAt).toBeGreaterThan(SPEAR_LETTER_AT.x + 5);
    expect(ENEMY_SIGHT_START - furthestStoodAt).toBeGreaterThan(2);
  });

  it('cannot go on under the far side: an airplane that dived into the gap falls where it comes under the floor line, the enemy never sees it, and the level starts again', () => {
    for (const diveTicks of [20, 30, 45]) {
      const sim = restore(getSnapshotBoarded());
      let furthestUnderFloor = 0;
      let deepest = 0;
      let wasSeenByEnemy = false;
      sim.step([{ type: 'airplane/steer', direction: -1 }]);
      for (let tick = 1; tick < 30 * TICK_RATE; tick += 1) {
        // Down into the gap, then the nose worked to keep it level, under the far side.
        const airplane = getAirplane(sim);
        const isSeated = getStickMan(sim).action === 'seated' && airplane !== undefined;
        if (!isSeated) {
          break;
        }
        const isGlidingUnderFloor = airplane.state === 'flying' && airplane.position.y > 0;
        if (isGlidingUnderFloor) {
          furthestUnderFloor = Math.max(furthestUnderFloor, airplane.position.x);
          deepest = Math.max(deepest, airplane.position.y);
        }
        wasSeenByEnemy ||= getEnemies(sim)[0]!.action !== 'waiting';
        const isLevellingOut = tick >= diveTicks && airplane.pitch < 0;
        sim.step([{ type: 'airplane/steer', direction: isLevellingOut ? 1 : 0 }]);
      }
      const context = `diving for ${diveTicks} ticks`;
      // It was well below the floor, gliding, and glided no further than the end of the far line.
      expect(deepest, context).toBeGreaterThan(0.2);
      expect(furthestUnderFloor, context).toBeGreaterThan(LONG_GAP.end - 1);
      expect(furthestUnderFloor, context).toBeLessThanOrEqual(LONG_GAP.end);
      expect(wasSeenByEnemy, context).toBe(false);
      expectLevelStartedAgainCarryingAirplane(sim, context);
    }
  });
});

describe('the Starter level’s enemy', () => {
  it('is not walked past: without the spear the stick man is struck down and starts the level again from its beginning', () => {
    const sim = restore(getSnapshotOnFarSide());
    // Past the letter without reading it.
    sim.step([WALK_RIGHT]);
    stepUntil(sim, () => getStickMan(sim).action === 'struck');
    expect(getStickMan(sim).feet.x).toBeLessThan(POST.x);
    expect(getFlag(sim)!.isReached).toBe(false);
    stepUntil(sim, () => getStickMan(sim).action !== 'struck');
    expect(getStickMan(sim).feet).toEqual(starter.start);
  });

  it('is not passed with the paper unrolled, nor with an airplane folded from it and carried over its head: neither does anything to it, and the stick man that is struck lets go of the airplane', () => {
    for (const isFoldingAirplane of [false, true]) {
      const sim = restore(getSnapshotOnFarSide());
      if (isFoldingAirplane) {
        // The fold is only offered once the airplane it came in is gone.
        putAirplaneOffFarSide(sim);
      }
      walkTo(sim, SPEAR_LETTER_AT.x);
      sim.step([INTERACT]);
      sim.step([INTERACT]);
      expect(getCrafting(sim).canMake!.defId).toBe(SPEAR_RECIPE_ID);
      expect(canSwitchItemUse(sim)).toBe(isFoldingAirplane);
      if (isFoldingAirplane) {
        sim.step([SWITCH_USE]);
        sim.step([USE_ITEM]);
        expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
      }
      sim.step([WALK_RIGHT]);
      stepUntil(sim, () => getStickMan(sim).action === 'struck');
      expect(getEnemies(sim)[0]!.torn).toBeNull();
      expect(getFlag(sim)!.isReached).toBe(false);
      sim.step();
      expect(getStickMan(sim).isCarrying).toBe(false);
      expect(getAirplane(sim)?.state).not.toBe('carried');
    }
  });

  it('is not passed by running at it and jumping, whenever the stick man takes off: the swing reaches higher than a jump', () => {
    const approach = restore(getSnapshotOnFarSide());
    walkTo(approach, ENEMY_SIGHT_START - 1);
    const snapshot = approach.takeSnapshot();
    const ticksToPost = countTicksToWalk(POST.x - getStickMan(approach).feet.x);
    for (let jumpAtTick = 0; jumpAtTick <= ticksToPost; jumpAtTick += 1) {
      const sim = restore(snapshot);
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

  it('can be passed without the spear, and only one way: after it has swung at nothing, a jump that takes off in a window of most of a second clears it', () => {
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
    const seconds = (JUMP_THAT_CLEARS.end - JUMP_THAT_CLEARS.start + 1) / TICK_RATE;
    expect(seconds).toBeGreaterThanOrEqual(0.5);
    expect(seconds).toBeLessThan(clubEnemyDef.recoverSeconds / 2);
  });

  it('leaves that jump time to spare: the stick man who waits after the swing before going back in still gets past, up to a point', () => {
    const waitsThatPass = WAITS.filter((ticksWaitedAfterSwing) =>
      doesJumpClearEnemy({ ticksWaitedAfterSwing, jumpAtTick: JUMP_THAT_CLEARS.start }),
    );
    expect(waitsThatPass).toEqual(WAITS.filter((ticks) => ticks <= LONGEST_WAIT_THAT_PASSES));
    // Half a second is the least a player is given.
    expect(LONGEST_WAIT_THAT_PASSES / TICK_RATE).toBeGreaterThanOrEqual(0.5);
  });
});

describe('a death on the Starter level', () => {
  it('before the first letter starts it again as it began: nothing in the hand, both letters on the floor, and the intended way still gets to the flag', () => {
    const sim = createSim();
    jumpOver(sim, SMALL_GAP);
    sim.step([WALK_RIGHT]);
    stepUntilLevelStartsAgain(sim);
    sim.step([STOP]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: null, isSelected: false },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getLetters(sim).map((letter) => letter.defId)).toEqual([
      AIRPLANE_LETTER_ID,
      SPEAR_LETTER_ID,
    ]);
    expect(getSpareItems(sim)).toEqual([]);
    expect(getNotesStillThere(sim)).toContain('jump');
    expectIntendedWayReachesFlag(sim);
  });

  it('in the flight costs no chores: the level starts again with the airplane over the stick man’s head, the spear’s letter still on the floor, and a retry is walk, jump, jump, put down, board', () => {
    const sim = restore(getSnapshotBoarded());
    playFlight(sim, []);
    expectLevelStartedAgainCarryingAirplane(sim, 'after a lost flight');
    expect(getLetters(sim).map((letter) => letter.defId)).toEqual([SPEAR_LETTER_ID]);
    expect(getSpareItems(sim)).toEqual([]);
    expect(getFlyingHint(sim)).toBe('takeToEdge');
    expectIntendedWayReachesFlag(sim);
  });

  it('at the enemy, with both letters read and the spear in its hand, keeps the spear in its slot, put away, and gives the airplane over its head: no letter is read twice, nothing is picked up or folded, and a retry is walk, jump, jump, put down, board, thrust', () => {
    const sim = restore(getSnapshotWithSpear());
    sim.step([WALK_RIGHT]);
    stepUntil(sim, () => getStickMan(sim).action === 'struck');
    stepUntil(sim, () => getStickMan(sim).action !== 'struck');
    sim.step([STOP]);
    expect(getStickMan(sim).feet).toEqual(starter.start);
    // The spear it died with is kept in its slot, and the airplane it needs first is over its
    // head, with the spear put away for as long as both its hands are on it.
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getHeldItem(sim)).toEqual({ slot: null, itemDefId: null, isPutAway: true });
    expect(getItemUse(sim)).toBeNull();
    expect(getLetters(sim)).toEqual([]);
    // It holds what the spear's letter was for: no sheet waits where that letter was.
    expect(getSpareItems(sim)).toEqual([]);
    expect(getEnemies(sim)).toMatchObject([{ position: { x: POST.x }, torn: null }]);
    // Nothing falls from the sky at the start, however long it stands there.
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)).toEqual([]);

    walkToLongGap(sim);
    playFlightAcross(sim);
    // Its hands free, the spear is the item in its hand without a slot being chosen.
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getItemUse(sim)).toBe('thrust');
    walkTo(sim, SPEAR_LETTER_AT.x);
    for (let tick = 0; tick < 3 * TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)).toEqual([]);
    expect(getInteraction(sim)).toBeNull();
    expect(thrustAtEnemyAndWalkToFlag(sim)).toBe(false);
    expect(getGame(sim).isOver).toBe(true);
  });

  it('at the enemy without the spear’s letter read leaves that letter where it lies, and gives the airplane over the stick man’s head', () => {
    const sim = restore(getSnapshotOnFarSide());
    sim.step([WALK_RIGHT]);
    stepUntil(sim, () => getStickMan(sim).action === 'struck');
    stepUntil(sim, () => getStickMan(sim).action !== 'struck');
    sim.step([STOP]);
    expectLevelStartedAgainCarryingAirplane(sim, 'struck without the spear');
    expect(getLetters(sim).map((letter) => letter.defId)).toEqual([SPEAR_LETTER_ID]);
    expect(getSpareItems(sim)).toEqual([]);
    expectIntendedWayReachesFlag(sim);
  });

  it('with the paper for the spear still unrolled starts again with that paper, for the airplane, and no airplane over its head: one press folds it past the gaps to jump, and the paper for the spear waits where its letter was', () => {
    const sim = restore(getSnapshotOnFarSide());
    walkTo(sim, SPEAR_LETTER_AT.x);
    sim.step([INTERACT]);
    sim.step([INTERACT]);
    sim.step([WALK_RIGHT]);
    stepUntil(sim, () => getStickMan(sim).action === 'struck');
    stepUntil(sim, () => getStickMan(sim).action !== 'struck');
    sim.step([STOP]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getCrafting(sim).canMake!.defId).toBe(PAPER_AIRPLANE_RECIPE_ID);
    expect(getAirplane(sim)).toBeUndefined();
    expect(getSpareItems(sim)).toMatchObject([{ position: SPEAR_LETTER_AT, height: 0 }]);
    // The paper is what it has of the airplane's letter: it jumps the gaps with its hands free and
    // folds it where the letter was.
    expectIntendedWayReachesFlag(sim);
  });
});

describe('the two item slots, on the Starter level', () => {
  it('never hold the airplane: the stick man that flew across reads the spear’s letter with the airplane on the floor behind it, the paper is for the spear with no switch, and the spear is all it holds', () => {
    const sim = restore(getSnapshotOnFarSide());
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getItemSlots(sim)).toEqual(NO_ITEMS);
    walkTo(sim, SPEAR_LETTER_AT.x);
    expect(getInteraction(sim)).toBe('read');
    sim.step([INTERACT]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: PAPER_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    sim.step([INTERACT]);
    // One airplane at a time: with one in the world the fold is not offered, by J or by L.
    expect(getCrafting(sim).canMake!.defId).toBe(SPEAR_RECIPE_ID);
    expect(getCrafting(sim).couldMakeInstead).toBeNull();
    expect(canSwitchItemUse(sim)).toBe(false);
    sim.step([SWITCH_USE]);
    expect(getCrafting(sim).canMake!.defId).toBe(SPEAR_RECIPE_ID);
    sim.step([USE_ITEM]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    expect(getItemUse(sim)).toBe('thrust');
    // Nothing falls from the sky and nothing lies about: it has everything.
    for (let tick = 0; tick < 5 * TICK_RATE; tick += 1) {
      sim.step();
    }
    expect(getSpareItems(sim)).toEqual([]);
    expect(thrustAtEnemyAndWalkToFlag(sim)).toBe(false);
    expect(getGame(sim).isOver).toBe(true);
  });

  it('hold the spear and the paper side by side: the stick man that died with the spear and lost the airplane it was given picks the sheet that falls up into its other slot, where it is for the airplane, and the fold leaves the spear in its hand', () => {
    const sim = restore(getSnapshotWithSpear());
    sim.step([WALK_RIGHT]);
    stepUntil(sim, () => getStickMan(sim).action === 'struck');
    stepUntil(sim, () => getStickMan(sim).action !== 'struck');
    sim.step([STOP]);
    // Put down past the left end of the floor, the airplane it started again with is lost.
    walkTo(sim, starter.floor[0]!.start.x + 0.1);
    sim.step([INTERACT]);
    stepUntil(sim, () => getAirplane(sim) === undefined);
    expect(getItemUse(sim)).toBe('thrust');
    stepUntil(sim, () => getInteraction(sim) === 'pickUp');
    sim.step([INTERACT]);
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: false },
      { slot: 2, itemDefId: PAPER_ITEM_ID, isSelected: true },
    ]);
    // It holds the spear: the paper is for the airplane, and there is nothing to switch to.
    expect(getCrafting(sim).canMake!.defId).toBe(PAPER_AIRPLANE_RECIPE_ID);
    expect(canSwitchItemUse(sim)).toBe(false);
    // Each slot's key takes its item in the stick man's hand, and J is that item's use.
    sim.step([{ type: 'inventory/select', slot: 1 }]);
    expect(getItemUse(sim)).toBe('thrust');
    sim.step([{ type: 'inventory/select', slot: 2 }]);
    expect(getItemUse(sim)).toBe('craft');
    sim.step([USE_ITEM]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
    sim.step([INTERACT]);
    expect(getItemUse(sim)).toBe('thrust');
  });
});

describe('what a letter gave, on the Starter level', () => {
  it('falls again for the airplane on the near side: the airplane put down past the edge is lost, a sheet comes down where the stick man stands, and it is folded with one press', () => {
    const sim = restore(getSnapshotBeforeLongGap());
    // Too far out for the edge to hold it.
    walkTo(sim, LONG_GAP.start - 0.1);
    expect(getInteraction(sim)).toBe('putDown');
    sim.step([INTERACT]);
    stepUntil(sim, () => getAirplane(sim) === undefined);
    stepUntil(sim, () => getInteraction(sim) === 'pickUp');
    expect(getSpareItems(sim)).toMatchObject([
      { itemDefId: PAPER_ITEM_ID, recipeDefId: PAPER_AIRPLANE_RECIPE_ID, height: 0 },
    ]);
    sim.step([INTERACT]);
    expect(getCrafting(sim).canMake!.defId).toBe(PAPER_AIRPLANE_RECIPE_ID);
    sim.step([USE_ITEM]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getItemSlots(sim)).toEqual(NO_ITEMS);
  });

  it('falls again for the spear on the far side: the paper folded into a second airplane there, once the first is lost, is the wrong thing, a sheet comes down, and with the airplane put down the next press picks it up, and it is rolled with one press', () => {
    const sim = restore(getSnapshotOnFarSide());
    putAirplaneOffFarSide(sim);
    walkTo(sim, SPEAR_LETTER_AT.x);
    for (const command of [INTERACT, INTERACT, SWITCH_USE, USE_ITEM]) {
      sim.step([command]);
    }
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getItemSlots(sim)).toEqual(NO_ITEMS);
    stepUntil(sim, () => getSpareItems(sim)[0]?.height === 0);
    expect(getSpareItems(sim)).toMatchObject([
      { itemDefId: PAPER_ITEM_ID, recipeDefId: SPEAR_RECIPE_ID, height: 0 },
    ]);
    // What is in its hands comes first; then the sheet at its feet comes before the airplane it
    // has just put down, which is not lifted again by the press meant for the sheet.
    expect(getInteraction(sim)).toBe('putDown');
    sim.step([INTERACT]);
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getInteraction(sim)).toBe('pickUp');
    sim.step([INTERACT]);
    expect(getCrafting(sim).canMake!.defId).toBe(SPEAR_RECIPE_ID);
    expect(canSwitchItemUse(sim)).toBe(false);
    sim.step([USE_ITEM]);
    // The second airplane is still there, on the floor, and the spear is all a slot holds.
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getItemSlots(sim)).toEqual([
      { slot: 1, itemDefId: SPEAR_ITEM_ID, isSelected: true },
      { slot: 2, itemDefId: null, isSelected: false },
    ]);
  });

  it('does not fall for the airplane on the far side, where the spear is what the paper is for: with the spear in its hand and the airplane it came in pushed off the sheet, the stick man is left alone', () => {
    const sim = restore(getSnapshotWithSpear());
    putAirplaneOffFarSide(sim);
    for (let tick = 0; tick < 6 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getSpareItems(sim)).toEqual([]);
    }
    expect(getItemSlots(sim)[0]!.itemDefId).toBe(SPEAR_ITEM_ID);
  });

  it('is for what is needed where the stick man stands, once the airplane is out of the way: the paper for the spear, flown back unrolled to the near side, is still for the spear while the airplane it came in is there, and is folded into a new one with one press when that one is lost', () => {
    const sim = restore(getSnapshotOnFarSide());
    walkTo(sim, SPEAR_LETTER_AT.x);
    sim.step([INTERACT]);
    sim.step([INTERACT]);
    expect(getCrafting(sim).canMake!.defId).toBe(SPEAR_RECIPE_ID);
    // Back to the airplane, lifted, set on the far side's edge with its nose to the left, and
    // flown back.
    walkTo(sim, getAirplane(sim)!.position.x);
    sim.step([INTERACT]);
    walkTo(sim, LONG_GAP.end + AIRPLANE.putDownAhead + AIRPLANE.length / 4);
    sim.step([INTERACT]);
    expect(getInteraction(sim)).toBe('board');
    sim.step([INTERACT]);
    playFlight(sim, makeClimbFor(CLIMB_THAT_CROSSES.start + 6));
    sim.step();
    expect(getStickMan(sim)).toMatchObject({ action: 'standing', feet: { y: 0 } });
    expect(getStickMan(sim).feet.x).toBeLessThan(LONG_GAP.start);
    expect(getItemSlots(sim)[0]!.itemDefId).toBe(PAPER_ITEM_ID);
    // One airplane at a time: while this one is there the fold is not offered, and the stick man
    // that knows the spear and holds none can still roll the paper.
    expect(getAirplane(sim)).toMatchObject({ state: 'resting' });
    expect(getCrafting(sim).canMake!.defId).toBe(SPEAR_RECIPE_ID);
    expect(canSwitchItemUse(sim)).toBe(false);

    // The airplane lifted and put down past the edge of the long gap: it is lost, and the paper is
    // for what this part of the level needs.
    walkTo(sim, getAirplane(sim)!.position.x);
    sim.step([INTERACT]);
    walkTo(sim, LONG_GAP.start - 0.1);
    sim.step([INTERACT]);
    stepUntil(sim, () => getAirplane(sim) === undefined);
    expect(getCrafting(sim).canMake!.defId).toBe(PAPER_AIRPLANE_RECIPE_ID);
    sim.step([USE_ITEM]);
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    // It holds what the airplane's letter was for: nothing falls from the sky.
    for (let tick = 0; tick < 6 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getSpareItems(sim)).toEqual([]);
    }
  });

  it('does not fall on the far side before the spear’s letter is read: the letter that lies there gives it', () => {
    const sim = restore(getSnapshotOnFarSide());
    for (let tick = 0; tick < 6 * TICK_RATE; tick += 1) {
      sim.step();
      expect(getSpareItems(sim)).toEqual([]);
    }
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

/** Both slots with nothing in them. */
const NO_ITEMS = [
  { slot: 1, itemDefId: null, isSelected: false },
  { slot: 2, itemDefId: null, isSelected: false },
];

interface Gap {
  readonly start: number;
  readonly end: number;
}

function getGapAfterLine(index: number): Gap {
  return { start: starter.floor[index]!.end.x, end: starter.floor[index + 1]!.start.x };
}

const SMALL_GAP = getGapAfterLine(0);
const LARGER_GAP = getGapAfterLine(1);
const LONG_GAP = getGapAfterLine(2);

function getPlaceOf(defId: number): { readonly x: number; readonly y: number } {
  return starter.placements.find((placement) => placement.defId === defId)!.position;
}

const AIRPLANE_LETTER_AT = getPlaceOf(AIRPLANE_LETTER_ID);
const SPEAR_LETTER_AT = getPlaceOf(SPEAR_LETTER_ID);
const FLAG_AT = getPlaceOf(FLAG_DEF_ID);
/** The enemy's post, and the stretch of floor it guards and does not leave. */
const POST = starter.enemies![0]!.position;
const STRETCH = {
  start: POST.x - clubEnemyDef.guardedStretch,
  end: POST.x + clubEnemyDef.guardedStretch,
};
/** The nearest to the long gap that the enemy, at its post, sees the stick man. */
const ENEMY_SIGHT_START = POST.x - clubEnemyDef.sightDistance;
const SPEAR_NOTE = 'a spear is longer than a club';

/** How far a jump with the key held carries the stick man, taking off as late as it can. */
const LONGEST_JUMP =
  PLAYER.walkSpeed *
  (Math.sqrt((2 * PLAYER.jumpHeight) / PLAYER.riseGravity) +
    Math.sqrt((2 * PLAYER.jumpHeight) / PLAYER.fallGravity) +
    PLAYER.jumpAskedLateWindow);

/**
 * How much further than the airplane's glide the stick man can get once it has stalled, in metres:
 * the airplane drifts on as it falls, or the stick man jumps out and walks on through the air. A
 * stalled airplane is no faster than its stall speed and falls for under a second from any height
 * a level flight has, and a jump is a jump from the floor with a short fall after it.
 */
const DRIFT_AFTER_STALL = LONGEST_JUMP + 0.5;

/** How far from the edge the stick man takes off in the recorded jumps, in metres. */
const TAKE_OFF_BEFORE_EDGE = 0.2;

/** Every take-off tried for a jump over a gap: this many ticks before the stick man walks off. */
const TAKE_OFFS = Array.from({ length: 70 }, (_, index) => index - 9);
/**
 * The take-offs that clear each gap to jump, in ticks before the stick man would walk off the
 * edge: from `start` to `end`. A negative number is a jump asked for just after the edge, which
 * the game forgives.
 */
const SMALL_GAP_TAKE_OFF = { start: -5, end: 32 };
const LARGER_GAP_TAKE_OFF = { start: -5, end: 13 };
/**
 * The take-offs that clear each gap to jump with the airplane still over the stick man's head,
 * which is how a level that starts again has it: the same as with free hands, but only from the
 * floor. A jump asked for after the edge lands the stick man and lets go of the airplane, which
 * falls into the gap. These windows are why the jump it has carrying is a full jump
 * (`PLAYER.jumpHeightCarrying`, ADR 0013): with a lower one the larger gap is not crossed with the
 * airplane at all.
 */
const SMALL_GAP_TAKE_OFF_CARRYING = { start: 0, end: 32 };
const LARGER_GAP_TAKE_OFF_CARRYING = { start: 0, end: 13 };

/**
 * How long the stick man can hold the nose up from the moment it boards, in ticks, and cross with
 * nothing more than letting go: every length from `start` to `end`. Shorter, the airplane sinks
 * under the far edge; longer, it stalls over the gap. The gap and the `FLIGHT` values are tuned
 * together to keep this window; a change that narrows it fails here.
 */
const CLIMB_THAT_CROSSES = { start: 14, end: 33 };

/**
 * After the enemy has swung at nothing and the stick man has started back in, the ticks on which a
 * jump clears it, counted from the tick the stick man starts walking back: from `start` to `end`.
 * Either end moves by a tick with where exactly the stick man stood when it turned back, which
 * moves with the floor in front of the enemy: a level laid out anew may shift them by one.
 */
const JUMP_THAT_CLEARS = { start: 42, end: 90 };
/** Every tick tried for that jump: from the stick man starting back until it is at the body. */
const TICKS_BACK_IN = Array.from({ length: 120 }, (_, tick) => tick);
/** Every wait tried between the end of the swing and going back in, in ticks. */
const WAITS = Array.from({ length: 81 }, (_, ticks) => ticks);
/**
 * The longest the stick man may stand still after the club has come down, in ticks, and still get
 * past, jumping as early as clears the enemy.
 */
const LONGEST_WAIT_THAT_PASSES = 45;

function createSim(): Sim {
  return new Sim({ features, start: { seed: 1, level: starter.id } });
}

function restore(snapshot: SimSnapshot): Sim {
  return new Sim({ features, snapshot });
}

/** The words of the notes that have not been rubbed out, in the order the level lists them. */
function getNotesStillThere(sim: Sim): string[] {
  return getNotes(sim)
    .filter((note) => note.rubbedOutFor === null)
    .map((note) => note.words);
}

function countTicksToWalk(metres: number): number {
  return Math.ceil((metres / PLAYER.walkSpeed) * TICK_RATE);
}

function stepUntil(sim: Sim, isDone: () => boolean): void {
  for (let tick = 0; !isDone(); tick += 1) {
    if (tick > 6000) {
      throw new Error('never got there');
    }
    sim.step();
  }
}

/** Walks the stick man to `x` and stops it there, within one tick's walk. */
function walkTo(sim: Sim, x: number): void {
  const direction = x > getStickMan(sim).feet.x ? 1 : -1;
  sim.step([{ type: 'player/walk', direction }]);
  stepUntil(sim, () => (x - getStickMan(sim).feet.x) * direction <= 0);
  sim.step([STOP]);
}

/** Walks up to `gap`, jumps it with the key held and stops on the far side. */
function jumpOver(sim: Sim, gap: Gap): void {
  walkTo(sim, gap.start - TAKE_OFF_BEFORE_EDGE);
  sim.step([WALK_RIGHT, JUMP]);
  stepUntil(sim, () => getStickMan(sim).action !== 'jumping');
  sim.step([STOP]);
  expect(getStickMan(sim).feet.y).toBe(0);
  expect(getStickMan(sim).feet.x).toBeGreaterThan(gap.end);
}

/**
 * From the start of the level to the floor line of the long gap, over both gaps to jump. The
 * stick man that sets out with the airplane over its head gets there with it: it is not let go
 * of, and so no sheet falls for it and nothing is picked up or folded.
 */
function walkToLongGap(sim: Sim): void {
  const isCarrying = getStickMan(sim).isCarrying;
  jumpOver(sim, SMALL_GAP);
  jumpOver(sim, LARGER_GAP);
  expect(getStickMan(sim).isCarrying).toBe(isCarrying);
  if (isCarrying) {
    expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
    expect(getItemUse(sim)).toBeNull();
    expect(
      getSpareItems(sim).filter((item) => item.recipeDefId === PAPER_AIRPLANE_RECIPE_ID),
    ).toEqual([]);
  }
}

/**
 * Steps until the stick man is back where the level starts, having been somewhere else, and says
 * how far right it ever stood on the floor before that.
 */
function stepUntilLevelStartsAgain(sim: Sim): number {
  let furthestStoodAt = -Infinity;
  let previousX = getStickMan(sim).feet.x;
  for (let tick = 0; tick < 6000; tick += 1) {
    sim.step();
    const { feet, action } = getStickMan(sim);
    // The stick man only ever goes back to where a level starts, without walking there, when the
    // level starts again.
    if (Math.abs(feet.x - previousX) > 1) {
      return furthestStoodAt;
    }
    if (action !== 'jumping') {
      furthestStoodAt = Math.max(furthestStoodAt, feet.x);
    }
    previousX = feet.x;
  }
  throw new Error('the level never started again');
}

/**
 * True when a jump with the key held, asked for `ticksBeforeEdge` ticks before the stick man would
 * walk off the near edge of `gap`, puts the stick man on the far side.
 */
function doesJumpClear(gap: Gap, ticksBeforeEdge: number): boolean {
  const sim = createSim();
  if (gap !== SMALL_GAP) {
    jumpOver(sim, SMALL_GAP);
  }
  return doesJumpPutStickManPast(sim, gap, ticksBeforeEdge);
}

/**
 * The same jump by a stick man that carries the airplane from the start of the level, as one that
 * starts it again does: whether it puts the stick man on the far side of `gap`, and whether the
 * airplane is still over its head there.
 */
function playCarryingJump(
  gap: Gap,
  ticksBeforeEdge: number,
): { isCleared: boolean; isAirplaneKept: boolean } {
  const sim = restore(getSnapshotStartedAgainCarrying());
  if (gap !== SMALL_GAP) {
    jumpOver(sim, SMALL_GAP);
  }
  expect(getStickMan(sim).isCarrying).toBe(true);
  const isCleared = doesJumpPutStickManPast(sim, gap, ticksBeforeEdge);
  return { isCleared, isAirplaneKept: isCleared && getStickMan(sim).isCarrying };
}

/**
 * True when the stick man of `sim`, on the floor line before `gap`, walks up to it, jumps with the
 * key held `ticksBeforeEdge` ticks before it would walk off the edge and stands on the far side.
 */
function doesJumpPutStickManPast(sim: Sim, gap: Gap, ticksBeforeEdge: number): boolean {
  // From far enough back that every take-off tried is still ahead.
  walkTo(sim, gap.start - 3);
  sim.step([WALK_RIGHT]);
  const ticksToEdge = countTicksToWalk(gap.start - getStickMan(sim).feet.x);
  for (let tick = 0; tick < ticksToEdge - ticksBeforeEdge; tick += 1) {
    sim.step();
  }
  sim.step([JUMP]);
  for (let tick = 0; tick < 3 * TICK_RATE; tick += 1) {
    sim.step();
    const { feet, action } = getStickMan(sim);
    if (feet.x < gap.start - 4) {
      return false;
    }
    const isStandingPastGap = action !== 'jumping' && feet.y === 0 && feet.x >= gap.end;
    if (isStandingPastGap) {
      return true;
    }
  }
  return false;
}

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
 * Plays a recorded flight from the tick after boarding for as long as the stick man is seated.
 * `seen` is shown the airplane after every tick the stick man was seated on.
 */
function playFlight(
  sim: Sim,
  commands: readonly { readonly atTick: number; readonly command: Command }[],
  seen: (airplane: NonNullable<ReturnType<typeof getAirplane>>) => void = () => undefined,
): void {
  for (let tick = 0; tick < 30 * TICK_RATE; tick += 1) {
    sim.step(commands.filter((entry) => entry.atTick === tick).map((entry) => entry.command));
    const airplane = getAirplane(sim);
    const isFlightOver = getStickMan(sim).action !== 'seated' || !airplane;
    if (isFlightOver) {
      return;
    }
    seen(airplane);
  }
  throw new Error('still seated after 30 seconds');
}

/**
 * With the airplane over its head and the long gap ahead on the same floor line: the stick man
 * carries it to the edge, puts it down there, boards it and flies a climb that crosses.
 */
function playFlightAcross(sim: Sim): void {
  boardOnEdge(sim);
  playFlight(sim, makeClimbFor(CLIMB_THAT_CROSSES.start + 6));
  expect(getStickMan(sim).feet.x).toBeGreaterThan(LONG_GAP.end);
}

function boardOnEdge(sim: Sim): void {
  walkTo(sim, LONG_GAP.start - AIRPLANE.putDownAhead - AIRPLANE.length / 4);
  expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  // J never puts the airplane down: K does.
  expect(getItemUse(sim)).toBeNull();
  expect(getInteraction(sim)).toBe('putDown');
  sim.step([INTERACT]);
  expect(getAirplane(sim)).toMatchObject({ state: 'resting', isOnEdge: true });
  expect(getInteraction(sim)).toBe('board');
  sim.step([INTERACT]);
  expect(getStickMan(sim).action).toBe('seated');
}

/**
 * Flies an airplane that has just been boarded as far as it goes: the nose is worked to hold
 * `pitchHeld` below `heightHeld` metres and level above it, until it stalls or comes down. With
 * `doesJumpOut` the stick man jumps out when it stalls and walks on through the air. For its first
 * `diveTicks` ticks the nose is held down instead, into the gap, for the speed that gives. Says
 * where the stick man then stands on the floor, or undefined when it died instead, and whether
 * the enemy saw it at any time.
 */
function playLongestFlight(
  sim: Sim,
  flight: { diveTicks: number; pitchHeld: number; heightHeld: number; doesJumpOut: boolean },
): { stoodAt: number | undefined; wasSeenByEnemy: boolean } {
  let steering: -1 | 0 | 1 = 0;
  let wasSeenByEnemy = false;
  for (let tick = 0; tick < 60 * TICK_RATE; tick += 1) {
    const airplane = getAirplane(sim);
    const stickMan = getStickMan(sim);
    wasSeenByEnemy ||= getEnemies(sim)[0]!.action !== 'waiting';
    const hasDied = stickMan.feet.x < LONG_GAP.start - 5;
    if (hasDied) {
      return { stoodAt: undefined, wasSeenByEnemy };
    }
    const isOnOwnFeet = stickMan.action === 'standing' || stickMan.action === 'walking';
    if (isOnOwnFeet) {
      return { stoodAt: stickMan.feet.x, wasSeenByEnemy };
    }
    const commands: Command[] = [];
    const isFlying = stickMan.action === 'seated' && airplane?.state === 'flying';
    if (isFlying) {
      const pitchWanted = -airplane.position.y < flight.heightHeld ? flight.pitchHeld : 0;
      const levelSteering = airplane.pitch < pitchWanted ? 1 : 0;
      const wanted = tick < flight.diveTicks ? -1 : levelSteering;
      if (wanted !== steering) {
        steering = wanted;
        commands.push({ type: 'airplane/steer', direction: wanted });
      }
    }
    const hasStalled = stickMan.action === 'seated' && airplane?.state === 'falling';
    const isJumpingOut = hasStalled && flight.doesJumpOut;
    if (isJumpingOut) {
      commands.push(WALK_RIGHT, JUMP);
    }
    sim.step(commands);
  }
  throw new Error('still in the air after a minute');
}

/**
 * The stick man is back at the start with a new airplane over its head, which is in the world and
 * in no slot, nothing in its slots, the airplane's letter gone and no sheet of paper on its way.
 */
function expectLevelStartedAgainCarryingAirplane(sim: Sim, context: string): void {
  expect(getStickMan(sim), context).toMatchObject({
    action: 'standing',
    feet: starter.start,
    isCarrying: true,
  });
  expect(getAirplane(sim), context).toMatchObject({ state: 'carried' });
  expect(getItemSlots(sim), context).toEqual(NO_ITEMS);
  expect(getInteraction(sim), context).toBe('putDown');
  expect(getSpareItems(sim), context).toEqual([]);
  expect(getFlag(sim)!.isReached).toBe(false);
  expect(getLetters(sim).map((letter) => letter.defId)).not.toContain(AIRPLANE_LETTER_ID);
}

/**
 * With the spear in its hand the stick man walks right, thrusts once as the enemy comes into the
 * spear's reach and walks on, never stopping, until the flag is reached. True when it was struck
 * on the way.
 */
function thrustAtEnemyAndWalkToFlag(sim: Sim): boolean {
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
 * From the start of the level, as a player that knows the way plays it: whatever a letter gave is
 * taken where it is (read, picked up, already in the hand or over its head) and made into what is
 * needed there, with the keys the prompts offer and never the switch.
 */
function expectIntendedWayReachesFlag(sim: Sim): void {
  expect(getStickMan(sim).feet.x).toBeLessThan(SMALL_GAP.start);
  walkToLongGap(sim);
  takeLetterGift(sim, AIRPLANE_LETTER_AT, PAPER_AIRPLANE_RECIPE_ID);
  expect(getAirplane(sim)).toMatchObject({ state: 'carried' });
  playFlightAcross(sim);
  takeLetterGift(sim, SPEAR_LETTER_AT, SPEAR_RECIPE_ID);
  expect(getItemSlots(sim)[0]!.itemDefId).toBe(SPEAR_ITEM_ID);
  expect(getItemUse(sim)).toBe('thrust');
  expect(thrustAtEnemyAndWalkToFlag(sim)).toBe(false);
  expect(getGame(sim).isOver).toBe(true);
}

/**
 * Walks to where a letter lies or lay and does what the keys offer there until the stick man holds
 * what `recipeDefId` makes: reads the letter and puts it away, or picks up the sheet that lies in
 * its place, and makes the recipe with one press, which has to be the one offered.
 */
function takeLetterGift(sim: Sim, place: { readonly x: number }, recipeDefId: number): void {
  walkTo(sim, place.x);
  const interaction = getInteraction(sim);
  if (interaction === 'read') {
    sim.step([INTERACT]);
    sim.step([INTERACT]);
  } else if (interaction === 'pickUp') {
    sim.step([INTERACT]);
  }
  if (getItemUse(sim) === 'craft') {
    expect(getCrafting(sim).canMake!.defId).toBe(recipeDefId);
    sim.step([USE_ITEM]);
  }
}

/**
 * On the far side with the airplane it came in on the floor: the stick man lifts it, puts it down
 * past the edge it flew to, and the airplane falls into the long gap and is lost.
 */
function putAirplaneOffFarSide(sim: Sim): void {
  walkTo(sim, getAirplane(sim)!.position.x);
  expect(getInteraction(sim)).toBe('lift');
  sim.step([INTERACT]);
  walkTo(sim, LONG_GAP.end + 0.1);
  sim.step([INTERACT]);
  stepUntil(sim, () => getAirplane(sim) === undefined);
}

/**
 * The stick man walks at the enemy until its club goes back, walks away until the club has come
 * down, and stops.
 */
function makeEnemySwingAtNothing(sim: Sim): void {
  sim.step([WALK_RIGHT]);
  stepUntil(sim, () => getEnemies(sim)[0]!.action === 'windingUp');
  sim.step([WALK_LEFT]);
  stepUntil(sim, () => getEnemies(sim)[0]!.action === 'recovering');
  sim.step([STOP]);
}

/**
 * The way past the enemy without the spear, from the far side: the enemy swings at nothing, the
 * stick man waits, walks back in and jumps `jumpAtTick` ticks after it started back. True when it
 * reached the flag without being struck.
 */
function doesJumpClearEnemy(play: { ticksWaitedAfterSwing: number; jumpAtTick: number }): boolean {
  const sim = restore(getSnapshotAfterSwingAtNothing());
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

/**
 * Where a test starts in the middle of the level: the level played the intended way as far as
 * that, once, and kept as a snapshot.
 */
const snapshots: Record<string, SimSnapshot> = {};

function getSnapshot(name: string, play: () => Sim): SimSnapshot {
  snapshots[name] ??= play().takeSnapshot();
  return snapshots[name];
}

/**
 * The level started again after a lost flight: at its start, a new airplane over its head and
 * nothing in its slots.
 */
function getSnapshotStartedAgainCarrying(): SimSnapshot {
  return getSnapshot('startedAgainCarrying', () => {
    const sim = restore(getSnapshotBoarded());
    playFlight(sim, []);
    sim.step([STOP]);
    return sim;
  });
}

/** Past both gaps to jump, the airplane's letter read and the airplane folded, over its head. */
function getSnapshotBeforeLongGap(): SimSnapshot {
  return getSnapshot('beforeLongGap', () => {
    const sim = createSim();
    walkToLongGap(sim);
    takeLetterGift(sim, AIRPLANE_LETTER_AT, PAPER_AIRPLANE_RECIPE_ID);
    return sim;
  });
}

/** Seated in the airplane on the tick it leaves the edge of the long gap. */
function getSnapshotBoarded(): SimSnapshot {
  return getSnapshot('boarded', () => {
    const sim = restore(getSnapshotBeforeLongGap());
    boardOnEdge(sim);
    return sim;
  });
}

/** Standing where a flight that crossed came down, the spear's letter still on the floor ahead. */
function getSnapshotOnFarSide(): SimSnapshot {
  return getSnapshot('onFarSide', () => {
    const sim = restore(getSnapshotBoarded());
    playFlight(sim, makeClimbFor(CLIMB_THAT_CROSSES.start + 6));
    return sim;
  });
}

/** Past the spear's letter, read, the spear rolled and in its hand, out of the enemy's sight. */
function getSnapshotWithSpear(): SimSnapshot {
  return getSnapshot('withSpear', () => {
    const sim = restore(getSnapshotOnFarSide());
    takeLetterGift(sim, SPEAR_LETTER_AT, SPEAR_RECIPE_ID);
    return sim;
  });
}

/** On the far side without the spear, the enemy having just swung at nothing. */
function getSnapshotAfterSwingAtNothing(): SimSnapshot {
  return getSnapshot('afterSwingAtNothing', () => {
    const sim = restore(getSnapshotOnFarSide());
    makeEnemySwingAtNothing(sim);
    return sim;
  });
}
