import { describe, expect, it } from 'vitest';
import { getPageNumber, levels, practiceLevels } from '.';
import { findEnemyDef } from '../../features/enemy/defs';
import { getDef } from '../defs';
import { STICK_MAN_WIDTH } from '../tuning';

describe('levels', () => {
  it('have ids of their own, the yards too: an id is forever, and is not a level’s place in the game', () => {
    const ids = [...levels, ...practiceLevels].map((level) => level.id);
    expect(new Set(ids).size).toBe(ids.length);
    // 4 was the last of the four levels the Starter level took the place of, and is not used again.
    expect(ids).not.toContain(4);
  });

  it('are numbered on their sheets by their place in the game, counted from 1, and the yards by their ids', () => {
    expect(levels.map(getPageNumber)).toEqual(levels.map((_, index) => index + 1));
    expect(practiceLevels.map(getPageNumber)).toEqual(practiceLevels.map((level) => level.id));
  });

  describe.each([...levels, ...practiceLevels].map((level) => [level.id, level] as const))(
    'level %i',
    (_, level) => {
      it('has a floor of segments that run left to right and do not overlap', () => {
        expect(level.floor.length).toBeGreaterThan(0);
        for (const segment of level.floor) {
          expect(segment.end.x).toBeGreaterThan(segment.start.x);
        }
        for (let index = 1; index < level.floor.length; index += 1) {
          expect(level.floor[index].start.x).toBeGreaterThanOrEqual(level.floor[index - 1].end.x);
        }
      });

      it('has a flat floor, all at one height: landing and dropping past the end of a line are worked out for nothing else yet', () => {
        for (const segment of level.floor) {
          expect(segment.end.y).toBe(segment.start.y);
          expect(segment.start.y).toBe(level.floor[0].start.y);
        }
      });

      it('has no gap the stick man is too wide to fall into: the two ends of a gap never push the stick man at once', () => {
        for (let index = 1; index < level.floor.length; index += 1) {
          const gap = level.floor[index].start.x - level.floor[index - 1].end.x;
          if (gap > 0) {
            expect(gap).toBeGreaterThan(STICK_MAN_WIDTH);
          }
        }
      });

      it('starts the stick man over the floor', () => {
        expect(
          level.floor.some(
            (segment) => segment.start.x <= level.start.x && level.start.x <= segment.end.x,
          ),
        ).toBe(true);
      });

      it('places only things that have a def', () => {
        for (const placement of level.placements) {
          expect(getDef(placement.defId), `def ${placement.defId}`).toBeDefined();
        }
      });

      it('posts only enemies that are a kind of enemy, each over the floor', () => {
        for (const placement of level.enemies ?? []) {
          expect(findEnemyDef(placement.defId), `def ${placement.defId}`).toBeDefined();
          expect(
            level.floor.some(
              (segment) =>
                segment.start.x <= placement.position.x && placement.position.x <= segment.end.x,
            ),
          ).toBe(true);
        }
      });
    },
  );
});
