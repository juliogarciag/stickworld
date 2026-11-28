import type { Point } from '../../content/levels/types';
import { Sim, type SimHandle } from '../../core/sim';
import { getRecipeDef } from '../crafting/defs';
import { getLetterDef } from './defs';
import { findLettersPlacedIn } from './index';
import { lettersSlice, spareItemsSlice } from './state';

/** One of the level's letters as a view needs it. */
export interface LetterView {
  /** The def id of the letter it is. */
  readonly defId: number;
  /** Where it lies, in metres. */
  readonly position: Point;
  /** True while the stick man reads it: `text` is what to show the stick man. */
  readonly isBeingRead: boolean;
  readonly text: string;
  /** The name of the recipe that reading it teaches, or null when it teaches none. */
  readonly teaches: string | null;
}

/**
 * The letters that are there in the level being played, from left to right: none for a level
 * without letters, and not one the stick man has read and put away.
 */
export function getLetters(handle: SimHandle): LetterView[] {
  if (!(handle instanceof Sim)) {
    throw new TypeError('not a sim made by createSim or restoreSim');
  }
  const letters = handle.getStateOf(lettersSlice);
  return findLettersPlacedIn(handle.levelDef)
    .filter((letter) => letters.inLevel.includes(letter.def.id))
    .map((letter) => ({
      defId: letter.def.id,
      position: letter.position,
      isBeingRead: letters.beingRead === letter.def.id,
      text: letter.def.text,
      teaches: getRecipeDef(letter.def.teachesRecipe)?.name ?? null,
    }));
}

/**
 * An item a letter gave, there again for the stick man who has read that letter, as a view needs
 * it: lying where the letter was, or on its way down from the sky.
 */
export interface SpareItemView {
  /** Where it lies, or will lie once it has come down, in metres. */
  readonly position: Point;
  /**
   * How far above that it still is, in metres: 0 once it lies on the floor, where it can be picked
   * up.
   */
  readonly height: number;
  /** The def id of the item it is. */
  readonly itemDefId: number;
  /** The def id of the recipe it is for: what the stick man makes of it once it is picked up. */
  readonly recipeDefId: number;
}

/** The items given again that are in the level, lying or on their way down. */
export function getSpareItems(handle: SimHandle): SpareItemView[] {
  if (!(handle instanceof Sim)) {
    throw new TypeError('not a sim made by createSim or restoreSim');
  }
  return handle.getStateOf(spareItemsSlice).inLevel.flatMap((item) => {
    const def = getLetterDef(item.letterDefId);
    return def
      ? [
          {
            position: { x: item.x, y: item.y },
            height: item.height,
            itemDefId: def.gives,
            recipeDefId: def.teachesRecipe,
          },
        ]
      : [];
  });
}
