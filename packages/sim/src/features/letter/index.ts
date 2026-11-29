import type { Level, Point } from '../../content/levels/types';
import type { Feature } from '../../core/feature';
import type { Sim } from '../../core/sim';
import { hasAirplane } from '../airplane';
import { selectRecipe, teachRecipe } from '../crafting';
import { getRecipeDef } from '../crafting/defs';
import { AIRPLANE_ITEM_ID } from '../inventory/defs';
import { giveItemInHand } from '../inventory/give';
import { findSlotHolding, isHoldingItem, selectItem } from '../inventory/held';
import { isFlagReached } from '../flag';
import { getPlayerBody, isPlayerStruck, startReading, stopReading } from '../player/body';
import { LETTER, getLetterDef, type LetterDef } from './defs';
import { lettersReadSlice, lettersSlice, spareItemsSlice } from './state';

/**
 * The letters a level leaves on the floor. Interacting next to one reads it,
 * and while the stick man reads it stands where it is: the keys that walk and
 * jump it do nothing, and nothing is given. Interacting again puts it away, and
 * so does being struck down, and the letter is the paper: put
 * away, it teaches its recipe and becomes the item the recipe is made from, in
 * the stick man's hand. Then it is gone from the floor, and what it taught the
 * stick man knows for good. What the stick man can lose is the item, and it is
 * never left without it (ADR 0011):
 *
 * - Each letter is for a part of the level: the floor line it lies on and the
 *   lines after it, as far as the next letter's (`findLetterFor`). The lines
 *   before the first letter are the first letter's.
 * - A level that starts again gives the stick man who has read the letter of
 *   the part it starts in, and has nothing left of what that letter was for,
 *   what its recipe makes at once, in its hand.
 * - Where any other letter it has read was, the item that letter gave lies
 *   when the level starts again, and interacting next to it picks it up.
 * - And whenever the stick man has nothing of what the letter of the part it
 *   stands in was for, without dying, that item falls from the sky to where
 *   the stick man stands, to be picked up the same way.
 *
 * An item picked up is for what its letter taught: that recipe is the chosen
 * one from then on. And the stick man that comes on to the part of a letter
 * it has read has that letter's recipe chosen, whatever it chose before.
 */
export const letterFeature: Feature = {
  name: 'letter',
  slices: [lettersSlice, lettersReadSlice, spareItemsSlice],

  init(sim) {
    const placed = findLettersPlacedIn(sim.levelDef);
    const lettersRead = sim.getStateOf(lettersReadSlice);
    // A letter the stick man has read before does not lie there again when the level starts again.
    sim.getStateOf(lettersSlice).inLevel = placed
      .map((letter) => letter.def.id)
      .filter((id) => !lettersRead.includes(id));

    const startLetter = findLetterFor(sim.levelDef, sim.levelDef.start.x);
    sim.getStateOf(lettersSlice).partLetter = startLetter?.def.id ?? null;
    for (const letter of placed) {
      if (!lettersRead.includes(letter.def.id)) {
        continue;
      }
      if (letter.def.id !== startLetter?.def.id) {
        // The stick man comes to where this one was later, with its hands full of what it needs
        // first: what the letter gave waits there.
        sim.getStateOf(spareItemsSlice).inLevel.push({
          letterDefId: letter.def.id,
          x: letter.position.x,
          y: letter.position.y,
          height: 0,
        });
        continue;
      }
      // What the letter of this part of the level taught is what the paper is for here.
      selectRecipe(sim, letter.def.teachesRecipe);
      if (!hasRecipeResult(sim, letter.def)) {
        // The stick man has learned what it teaches and lost what the stick man made of it with the
        // level: the stick man starts again with that in the stick man's hand.
        giveItemInHand(sim, getRecipeDef(letter.def.teachesRecipe)?.makes ?? letter.def.gives);
      }
    }
  },

  update(sim) {
    const letters = sim.getStateOf(lettersSlice);
    const beingRead = findLettersPlacedIn(sim.levelDef).find(
      (letter) => letter.def.id === letters.beingRead,
    );
    // Struck down, the stick man holds nothing up to read; nor under a flag it has reached, where
    // the keys no longer answer and the letter would be lost unread with the level.
    const canStillRead =
      beingRead !== undefined &&
      isWithinReach(sim, beingRead.position) &&
      !isPlayerStruck(sim) &&
      !isFlagReached(sim);
    if (!canStillRead) {
      putAway(sim);
    }

    const spareItems = sim.getStateOf(spareItemsSlice);
    for (const item of spareItems.inLevel) {
      item.height = Math.max(0, item.height - LETTER.fallSpeed * sim.dt);
    }
    const player = getPlayerBody(sim);
    const here = findLetterFor(sim.levelDef, player.x)?.def;
    const hasComeToOtherPart =
      here !== undefined && player.isOnFloor && here.id !== letters.partLetter;
    if (hasComeToOtherPart) {
      // What the letter of this part taught is what the paper is for here, as when a level starts
      // in it: paper carried over from another part is not left meaning what it meant there. And a
      // sheet that was about to fall for the part that was left does not fall for this one.
      letters.partLetter = here.id;
      selectRecipe(sim, here.teachesRecipe);
      spareItems.ticksUntilFall = null;
    }
    // A letter that still lies there gives it, and so does one that is there already to be picked
    // up; with the flag reached the stick man needs none.
    const isItemNeeded =
      here !== undefined &&
      sim.getStateOf(lettersReadSlice).includes(here.id) &&
      !letters.inLevel.includes(here.id) &&
      !spareItems.inLevel.some((item) => item.letterDefId === here.id) &&
      !hasRecipeResult(sim, here) &&
      !isFlagReached(sim);
    if (!isItemNeeded) {
      spareItems.ticksUntilFall = null;
    } else if (spareItems.ticksUntilFall === null) {
      spareItems.ticksUntilFall = Math.round(LETTER.fallsAfter / sim.dt);
    } else if (spareItems.ticksUntilFall > 0) {
      spareItems.ticksUntilFall -= 1;
    } else if (player.isOnFloor) {
      // It comes down where the stick man stands, so the stick man sees it and has it at the stick
      // man's feet. In the air the stick man has no place for it yet: it waits for the stick man to
      // land.
      spareItems.ticksUntilFall = null;
      spareItems.inLevel.push({
        letterDefId: here.id,
        x: player.x,
        y: player.y,
        height: LETTER.fallsFromHeight,
      });
    }
  },
};

/** A letter of a level: which one, and where it lies. */
export interface PlacedLetter {
  readonly def: LetterDef;
  readonly position: Point;
}

/** The level's letters with where each lies, from left to right. */
export function findLettersPlacedIn(level: Level): PlacedLetter[] {
  return level.placements
    .flatMap((placement) => {
      const def = getLetterDef(placement.defId);
      return def ? [{ def, position: placement.position }] : [];
    })
    .sort((left, right) => left.position.x - right.position.x);
}

/**
 * The letter that the part of the level at `x` belongs to, read or not, or undefined for a level
 * without letters: the last one, from left to right, that lies on the floor line at `x` or on one
 * that starts before it, and the first letter where there is none.
 */
export function findLetterFor(level: Level, x: number): PlacedLetter | undefined {
  const placed = findLettersPlacedIn(level);
  const lastLineReached = level.floor.filter((line) => line.start.x <= x).at(-1);
  const reached = placed.filter(
    (letter) => lastLineReached !== undefined && letter.position.x <= lastLineReached.end.x,
  );
  return reached.at(-1) ?? placed[0];
}

/** True while the stick man reads a letter. */
export function isReadingLetter(sim: Sim): boolean {
  return sim.getStateOf(lettersSlice).beingRead !== null;
}

/**
 * What interacting does while the stick man reads a letter, for `features/world`: the stick man
 * puts it away, and the press does nothing else.
 */
export function getLetterBeingRead(sim: Sim) {
  if (!isReadingLetter(sim)) {
    return undefined;
  }
  return { means: 'putLetterAway' as const, perform: () => putAway(sim) };
}

/**
 * What interacting does next to a letter that lies on the floor, for `features/world`: the stick
 * man reads it.
 */
export function getLetterInteraction(sim: Sim) {
  const letters = sim.getStateOf(lettersSlice);
  if (letters.beingRead !== null) {
    return undefined;
  }
  const withinReach = findLettersPlacedIn(sim.levelDef).find(
    (letter) => letters.inLevel.includes(letter.def.id) && isWithinReach(sim, letter.position),
  );
  if (!withinReach) {
    return undefined;
  }
  const { def } = withinReach;
  return {
    means: 'read' as const,
    // Nothing is taught or given yet: the letter is the paper, and the stick man holds it up.
    perform: () => {
      letters.beingRead = def.id;
      letters.readSinceTick = sim.tick;
      startReading(sim);
    },
  };
}

/**
 * What interacting does next to an item given again that lies on the floor, for `features/world`:
 * the stick man picks it up, into the stick man's hand.
 */
export function getSpareItemInteraction(sim: Sim) {
  const spareItems = sim.getStateOf(spareItemsSlice);
  const withinReach = spareItems.inLevel.find(
    (item) => item.height <= 0 && isWithinReach(sim, item),
  );
  const def = withinReach && getLetterDef(withinReach.letterDefId);
  if (!def) {
    return undefined;
  }
  return {
    means: 'pickUp' as const,
    perform: () => {
      giveItemInHand(sim, def.gives);
      // It is given again for what its letter taught, whatever was made of the last.
      selectRecipe(sim, def.teachesRecipe);
      spareItems.inLevel = spareItems.inLevel.filter((item) => item !== withinReach);
    },
  };
}

// ---- Helpers ----

/**
 * The stick man stops reading, and the letter it was reading is gone from the floor: it has taught
 * its recipe and become the item that recipe is made from, in the stick man's hand, so the key
 * that uses it has a use at once. With no slot free it takes the place of what the stick man held:
 * a letter is read once, and what it gives is the way on. The stick man that already has that item,
 * or what the recipe makes of it, is given nothing. Nothing changes when the stick man is not
 * reading.
 */
function putAway(sim: Sim): void {
  const letters = sim.getStateOf(lettersSlice);
  const def = letters.beingRead === null ? undefined : getLetterDef(letters.beingRead);
  const readTicks = sim.tick - (letters.readSinceTick ?? sim.tick);
  letters.inLevel = letters.inLevel.filter((id) => id !== letters.beingRead);
  letters.beingRead = null;
  letters.readSinceTick = null;
  if (!def) {
    return;
  }
  stopReading(sim);
  const lettersRead = sim.getStateOf(lettersReadSlice);
  if (!lettersRead.includes(def.id)) {
    lettersRead.push(def.id);
  }
  teachRecipe(sim, def.teachesRecipe);
  const isGiven = !hasRecipeResult(sim, def);
  if (isGiven) {
    giveItemInHand(sim, def.gives);
  } else {
    selectItem(sim, def.gives);
  }
  letters.lastPutAway = {
    letterDefId: def.id,
    tick: sim.tick,
    readTicks,
    givenSlot: isGiven ? findSlotHolding(sim, def.gives) : null,
  };
}

/**
 * True while the stick man stands on the floor within reach of something that lies at `position`:
 * a letter, or an item given again.
 */
function isWithinReach(sim: Sim, position: { readonly x: number }): boolean {
  const player = getPlayerBody(sim);
  return player.isOnFloor && Math.abs(player.x - position.x) <= LETTER.reach;
}

/**
 * True while the stick man still has the item the letter gives, or what its recipe makes of that
 * item. The only thing a recipe makes that leaves the stick man's slots for the world is the
 * airplane, so that is the one asked about here, for the letter whose recipe makes it.
 */
function hasRecipeResult(sim: Sim, def: LetterDef): boolean {
  const made = getRecipeDef(def.teachesRecipe)?.makes;
  const isMadeInWorld = made === AIRPLANE_ITEM_ID && hasAirplane(sim);
  return (
    isHoldingItem(sim, def.gives) ||
    (made !== undefined && isHoldingItem(sim, made)) ||
    isMadeInWorld
  );
}
