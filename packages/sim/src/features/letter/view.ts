import type { Point } from '../../content/levels/types';
import { Sim, type SimHandle } from '../../core/sim';
import { LETTER_WORDS, getLetterDef, type LetterDef } from './defs';
import { findLettersPlacedIn } from './index';
import { lettersSlice, spareItemsSlice } from './state';

/** What is written on a letter, from its first line to its last. */
export interface LetterWords {
  /** How every letter starts. */
  readonly greeting: string;
  /** What the paper can become. */
  readonly fact: string;
  /** What the letter, which is that paper, asks for. */
  readonly request: string;
  /** How every letter ends. */
  readonly signOff: string;
}

/** One of the level's letters as a view needs it. */
export interface LetterView {
  /** The def id of the letter it is. */
  readonly defId: number;
  /** Where it lies, in metres. */
  readonly position: Point;
  /** True while the stick man reads it: `words` is what to show the stick man. */
  readonly isBeingRead: boolean;
  /**
   * How long the stick man has been reading it, in seconds, counted from the start of the tick it
   * took it up on, or null while it lies there.
   */
  readonly readFor: number | null;
  readonly words: LetterWords;
  /**
   * The def id of the recipe it teaches once it is put away: what the drawing on it is of, between
   * the fact and the request.
   */
  readonly recipeDefId: number;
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
    .map((letter) => {
      const isBeingRead = letters.beingRead === letter.def.id;
      const readSinceTick = isBeingRead ? letters.readSinceTick : null;
      return {
        defId: letter.def.id,
        position: letter.position,
        isBeingRead,
        readFor: readSinceTick === null ? null : (handle.tick - readSinceTick) * handle.dt,
        words: getLetterWords(letter.def),
        recipeDefId: letter.def.teachesRecipe,
      };
    });
}

/** The letter the stick man last put away on this level, as a view needs it. */
export interface LetterPutAwayView {
  /** The def id of the letter it was. */
  readonly defId: number;
  readonly words: LetterWords;
  readonly recipeDefId: number;
  /**
   * How long ago it was put away, in seconds, counted from the start of the tick it was put away
   * on: one tick's length once that tick has run.
   */
  readonly putAwayFor: number;
  /** How long it had been read when it was put away, in seconds: where its drawing had got to. */
  readonly readFor: number;
  /**
   * What it became in the stick man's hand: the def id of the item, and the number of the slot it
   * went into, counted from 1. Null when it gave nothing, to the stick man that already had that
   * item or what its recipe makes of it.
   */
  readonly gave: { readonly itemDefId: number; readonly slot: number } | null;
}

/**
 * The letter the stick man last put away since the level started, however long ago, or undefined
 * when it has put none away: how a view shows the letter going where it went. How long that takes
 * to show is the view's.
 */
export function getLetterPutAway(handle: SimHandle): LetterPutAwayView | undefined {
  if (!(handle instanceof Sim)) {
    throw new TypeError('not a sim made by createSim or restoreSim');
  }
  const { lastPutAway } = handle.getStateOf(lettersSlice);
  const def = lastPutAway ? getLetterDef(lastPutAway.letterDefId) : undefined;
  const isKnownLetter = lastPutAway !== null && def !== undefined;
  if (!isKnownLetter) {
    return undefined;
  }
  return {
    defId: def.id,
    words: getLetterWords(def),
    recipeDefId: def.teachesRecipe,
    putAwayFor: (handle.tick - lastPutAway.tick) * handle.dt,
    readFor: (lastPutAway.readTicks ?? 0) * handle.dt,
    gave:
      lastPutAway.givenSlot === null ? null : { itemDefId: def.gives, slot: lastPutAway.givenSlot },
  };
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

// ---- Helpers ----

function getLetterWords(def: LetterDef): LetterWords {
  return {
    greeting: LETTER_WORDS.greeting,
    fact: def.fact,
    request: def.request,
    signOff: LETTER_WORDS.signOff,
  };
}
