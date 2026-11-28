import { airplaneYard } from './airplaneYard';
import { clubYard } from './clubYard';
import { gapYard } from './gapYard';
import { starter } from './starter';
import type { Level } from './types';
import { walkYard } from './walkYard';

/**
 * Every level, in the order they are played. Add a new level by adding one line here; the level
 * itself is a new file next to this one. A level's id is not its place here: ids are forever, and
 * the Starter level, the first, has an id after those of the four levels it took the place of.
 * Ids 1 to 3 are yards now (below) and 4 is retired.
 */
export const levels: readonly Level[] = [starter];

/**
 * Levels that are not part of the game: no level leads to one and its flag leads nowhere. Each is
 * a yard with one thing in it, small enough for a feature's tests to play on and to try that thing
 * in, reached only by its id (`VITE_LEVEL=<id>`, `loadLevel(<id>)` in a dev build,
 * `createSim({ level })` in a test).
 */
export const practiceLevels: readonly Level[] = [walkYard, gapYard, airplaneYard, clubYard];

/**
 * The number written on a level's sheet: its place in the game, counted from 1. A yard is not in
 * the game and has its id there.
 */
export function getPageNumber(level: Level): number {
  const index = levels.findIndex((candidate) => candidate.id === level.id);
  return index === -1 ? level.id : index + 1;
}

/**
 * The level with this id, of the game or for practice. Throws for an id no level has: asking for a
 * level that does not exist is a bug in the caller.
 */
export function getLevelById(id: number): Level {
  const level = [...levels, ...practiceLevels].find((candidate) => candidate.id === id);
  if (!level) {
    throw new RangeError(
      `no level ${id}; the levels are ${[...levels, ...practiceLevels].map((candidate) => candidate.id).join(', ')}`,
    );
  }
  return level;
}
