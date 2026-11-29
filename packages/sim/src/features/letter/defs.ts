import type { Def } from '../../content/defs';
import { PAPER_AIRPLANE_RECIPE_ID, SPEAR_RECIPE_ID } from '../crafting/defs';
import { PAPER_ITEM_ID } from '../inventory/defs';

/**
 * Letters: what a level leaves on the floor for the stick man to read. Ids 300-399 are
 * this feature's block in content/defs.ts. A new letter is a new entry here,
 * placed in a level by its id.
 */
export interface LetterDef extends Def {
  /**
   * The two lines that differ from one letter to the next, between the greeting and the sign-off
   * every letter has (`LETTER_WORDS`): what the paper can become, and what the letter, which is
   * that paper and speaks as "me", asks for. Neither names a key (which keys there are is the
   * client's business), and what the keys do is shown beside them as it becomes possible.
   */
  readonly fact: string;
  readonly request: string;
  /**
   * The def id of the recipe that it teaches once it is put away. The drawing on the letter is of
   * this recipe: the client draws the paper becoming what it makes.
   */
  readonly teachesRecipe: number;
  /**
   * The def id of the item the letter becomes when it is put away, for the stick man that has
   * neither that item nor what the recipe makes of it: in its hand, in an empty slot, and lying
   * where the letter was when no slot is empty. It is also what is there again for the stick man
   * who has read the letter: lying where the letter was when the level starts again, or fallen from
   * the sky where the stick man stands (`index.ts` says when).
   */
  readonly gives: number;
}

/** The letter about the paper airplane: it teaches folding the paper it gives into one. */
export const AIRPLANE_LETTER_ID = 300;

/** The letter about the spear: it teaches rolling the paper it gives into one. */
export const SPEAR_LETTER_ID = 301;

export const letterDefs: readonly LetterDef[] = [
  {
    id: AIRPLANE_LETTER_ID,
    name: 'the letter about the paper airplane',
    fact: 'Did you know paper can fly?',
    request: 'Fold me into one.',
    teachesRecipe: PAPER_AIRPLANE_RECIPE_ID,
    gives: PAPER_ITEM_ID,
  },
  {
    id: SPEAR_LETTER_ID,
    name: 'the letter about the spear',
    fact: 'Rolled tight, paper has a point.',
    request: 'Roll me into one.',
    teachesRecipe: SPEAR_RECIPE_ID,
    gives: PAPER_ITEM_ID,
  },
];

/** What every letter starts and ends with, whatever it is about. */
export const LETTER_WORDS = {
  greeting: 'Dear stick man,',
  signOff: '— your letter',
} as const;

/** The letter with this id, or undefined if none has it. */
export function getLetterDef(id: number): LetterDef | undefined {
  return letterDefs.find((def) => def.id === id);
}

/**
 * How letters behave, and the item that is there again in place of one the stick man has read.
 * Metres and seconds.
 */
export const LETTER = {
  /**
   * How close to it the stick man's feet have to be to read it, to go on reading, and to pick up
   * the item that fell there.
   */
  reach: 0.8,
  /**
   * How long after the stick man has lost everything it was for, and is still alive, the item
   * starts to fall.
   */
  fallsAfter: 0.6,
  /** How high above the floor it starts: above the top of the screen. */
  fallsFromHeight: 8.5,
  /** How fast it comes down. Paper: slow and steady. */
  fallSpeed: 3.6,
} as const;
