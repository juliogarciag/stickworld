import { defineSlice } from '../../core/slice';

export interface LettersState {
  /**
   * The def ids of the level's letters that are there: lying on the floor, or in the stick man's
   * hands being read. One the stick man has read and put away is not among them.
   */
  inLevel: number[];
  /** The def id of the letter the stick man reads, or null while it reads none. */
  beingRead: number | null;
  /** The tick on which the stick man took up the letter it reads, or null while it reads none. */
  readSinceTick: number | null;
  /**
   * The letter the stick man last put away on this level, or null when it has put none away since
   * the level started: which one, on which tick, for how many ticks it had been read, and the
   * number of the slot (counted from 1) that was given what the letter became, or null when it gave
   * nothing.
   */
  lastPutAway: {
    letterDefId: number;
    tick: number;
    readTicks: number;
    givenSlot: number | null;
  } | null;
  /**
   * The def id of the letter of the part of the level the stick man last stood on, or null for a
   * level without letters: how coming on to another letter's part is noticed.
   */
  partLetter: number | null;
}

/**
 * Which of the level's letters lie there at the start depends on which the stick man has read
 * before, so the feature's `init` decides it.
 */
export const lettersSlice = defineSlice<LettersState>(
  'letters',
  () => ({
    inLevel: [],
    beingRead: null,
    readSinceTick: null,
    lastPutAway: null,
    partLetter: null,
  }),
  { isCarriedAcrossLevels: false },
);

/**
 * The def ids of the letters the stick man has read and put away. What the stick man has read it
 * remembers across levels and deaths.
 */
export const lettersReadSlice = defineSlice<number[]>('lettersRead', () => [], {
  isCarriedAcrossLevels: true,
});

/**
 * The item a letter gave, there again for the stick man who has read that letter: lying where the
 * letter was when the level starts again, or come down from the sky where the stick man stood.
 */
export interface SpareItemState {
  /** The def id of the letter it is given again for: what it is, and what it is to be made into. */
  letterDefId: number;
  /** Where it lies, or will lie once it has come down, in metres. */
  x: number;
  y: number;
  /** How far above where it will lie it is, in metres. 0 once it lies on the floor. */
  height: number;
}

export interface SpareItemsState {
  /** Those that are there: on their way down, or lying on the floor. */
  inLevel: SpareItemState[];
  /** Ticks left before one starts to fall, or null when none is on its way. */
  ticksUntilFall: number | null;
}

export const spareItemsSlice = defineSlice<SpareItemsState>(
  'spareItems',
  () => ({ inLevel: [], ticksUntilFall: null }),
  { isCarriedAcrossLevels: false },
);
