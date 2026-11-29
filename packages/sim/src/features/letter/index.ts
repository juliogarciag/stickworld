import type { Level, Point } from '../../content/levels/types';
import type { Feature } from '../../core/feature';
import type { Sim } from '../../core/sim';
import { giveRecipeResult, hasRecipeResult, selectRecipe, teachRecipe } from '../crafting';
import { getRecipeDef } from '../crafting/defs';
import { giveItem, giveOneMoreItem } from '../inventory/give';
import { countHeldItems, isHoldingItem, selectItem } from '../inventory/held';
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
 *   what its recipe makes at once: the spear in its hand, the airplane lying
 *   where its letter was, to be lifted (ADR 0013).
 * - Where any other letter it has read was, the item that letter gave lies
 *   when the level starts again, unless the stick man still has what that
 *   letter's recipe makes; interacting next to it picks it up.
 * - And whenever the stick man has nothing of what the letter of the part it
 *   stands in was for, without dying, that item falls from the sky to where
 *   the stick man stands, to be picked up the same way.
 *
 * None of this takes the place of an item the stick man holds (ADR 0012): what
 * is given goes into an empty slot. Each letter is a sheet of its own, given
 * beside the sheet of another letter (ADR 0013).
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
    // The sheets the stick man holds beyond the one that is the start letter's: each is the sheet
    // of another letter it has read, which then needs none lying where it was.
    const isStartLetterRead = startLetter !== undefined && lettersRead.includes(startLetter.def.id);
    let otherSheetsHeld = startLetter
      ? countHeldItems(sim, startLetter.def.gives) - (isStartLetterRead ? 1 : 0)
      : 0;
    for (const letter of placed) {
      if (!lettersRead.includes(letter.def.id)) {
        continue;
      }
      const recipe = getRecipeDef(letter.def.teachesRecipe);
      if (letter.def.id !== startLetter?.def.id) {
        // The stick man comes to where this one was later. What it made of what the letter gave it
        // may still hold, since a slot is kept, and so may the sheet itself, beside the start
        // letter's; otherwise what the letter gave waits there.
        const isSheetHeld = otherSheetsHeld > 0 && letter.def.gives === startLetter?.def.gives;
        if (isSheetHeld) {
          otherSheetsHeld -= 1;
        }
        const shouldLaySpareItem = !isSheetHeld && !hasLetterRecipeResult(sim, letter.def);
        if (shouldLaySpareItem) {
          putSpareItemDown(sim, letter);
        }
        continue;
      }
      // What the letter of this part of the level taught is what the paper is for here.
      selectRecipe(sim, letter.def.teachesRecipe);
      // The stick man that has learned what it teaches and lost what it made of it with the level
      // starts again with that: an item in an empty slot, the airplane lying where the letter was.
      const shouldGiveRecipeResult = recipe !== undefined && !hasSomethingOfLetter(sim, letter.def);
      if (shouldGiveRecipeResult) {
        giveRecipeResult(sim, recipe, letter.position);
      }
      // What this part asks for first is in its hand, so a retry begins with no slot to choose:
      // what the recipe makes when that is an item the stick man holds, and otherwise the paper.
      const isRecipeResultInHand = recipe !== undefined && selectItem(sim, recipe.makes);
      if (!isRecipeResultInHand) {
        selectItem(sim, letter.def.gives);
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
      !hasSomethingOfLetter(sim, here) &&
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
 * the stick man picks it up, into the stick man's hand. Undefined while the stick man holds that
 * item already, or has what its letter's recipe makes of it: it is not taken, and stays where it
 * lies. Otherwise there is an empty slot for it (ADR 0013).
 */
export function getSpareItemInteraction(sim: Sim) {
  const spareItems = sim.getStateOf(spareItemsSlice);
  const withinReach = spareItems.inLevel.find(
    (item) => item.height <= 0 && isWithinReach(sim, item),
  );
  const def = withinReach && getLetterDef(withinReach.letterDefId);
  // A sheet is for what its letter taught, and the stick man makes nothing it already has; nor
  // does it pick up a sheet while it holds one: two sheets come only from two letters.
  const canPickUp = def !== undefined && !hasSomethingOfLetter(sim, def);
  if (!canPickUp) {
    return undefined;
  }
  return {
    means: 'pickUp' as const,
    perform: () => {
      giveItem(sim, def.gives);
      // It is given again for what its letter taught, whatever was made of the last.
      selectRecipe(sim, def.teachesRecipe);
      spareItems.inLevel = spareItems.inLevel.filter((item) => item !== withinReach);
    },
  };
}

// ---- Helpers ----

/** What `letter` gave lies on the floor where the letter was, to be picked up. */
function putSpareItemDown(sim: Sim, letter: PlacedLetter): void {
  sim.getStateOf(spareItemsSlice).inLevel.push({
    letterDefId: letter.def.id,
    x: letter.position.x,
    y: letter.position.y,
    height: 0,
  });
}

/**
 * The stick man stops reading, and the letter it was reading is gone from the floor: it has taught
 * its recipe and become the item that recipe is made from, in the stick man's hand, so the key
 * that uses it has a use at once. It goes into an empty slot, also beside the sheet another letter
 * became: two letters are two sheets. The stick man that already has what the recipe makes is
 * given none. Nothing changes when the stick man is not reading.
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
  // The letter is the paper, so each letter is a sheet of its own: it is given though the stick
  // man holds the sheet of another letter, in a slot of its own. Only the stick man that already
  // has what this letter's recipe makes is given none.
  const givenSlot = hasLetterRecipeResult(sim, def) ? null : giveOneMoreItem(sim, def.gives);
  if (givenSlot === null) {
    selectItem(sim, def.gives);
  }
  letters.lastPutAway = { letterDefId: def.id, tick: sim.tick, readTicks, givenSlot };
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
 * True while the stick man has what the recipe of the letter `def` makes: the spear in a slot, the
 * airplane in the world.
 */
function hasLetterRecipeResult(sim: Sim, def: LetterDef): boolean {
  const recipe = getRecipeDef(def.teachesRecipe);
  return recipe !== undefined && hasRecipeResult(sim, recipe);
}

/**
 * True while the stick man still has the item the letter `def` gives, or what its recipe makes of
 * that item: it is not without what that letter was for.
 */
function hasSomethingOfLetter(sim: Sim, def: LetterDef): boolean {
  return isHoldingItem(sim, def.gives) || hasLetterRecipeResult(sim, def);
}
