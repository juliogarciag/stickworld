import { CLUB_ENEMY_ID } from '../../features/enemy/clubEnemy/defs';
import { FLAG_DEF_ID } from '../../features/flag/defs';
import { SPEAR_LETTER_ID } from '../../features/letter/defs';
import type { Level } from './types';

/**
 * Level 4, the last: one floor line with a club enemy before the flag. The letter about the spear
 * lies a few steps from the start, far enough that the level's name is read first, and well out of
 * the enemy's sight: the stick man has the spear in its hand before the enemy comes for it. The
 * enemy's post is the middle of the stretch it guards; the floor between the letter and that
 * stretch is the room the stick man has to back away in, and a note there says what the spear is
 * good for. The flag is far enough behind the stretch that the halves of a torn enemy have fallen
 * off the sheet before the stick man reaches it.
 *
 * There is no gap, so an airplane folded here by a stick man that kept the fold from level 3 flies
 * nowhere: a new sheet falls for the spear. Without the spear there is one way past, and it takes
 * two things done right: make the enemy swing at nothing, then jump over it while it lifts its
 * club (`level4.test.ts` holds how much time that leaves, and that a jump on a straight run never
 * clears it).
 */
export const level4: Level = {
  id: 4,
  name: 'A club in the way',
  floor: [{ start: { x: 0, y: 0 }, end: { x: 31, y: 0 } }],
  start: { x: 2, y: 0 },
  placements: [
    { defId: SPEAR_LETTER_ID, position: { x: 6, y: 0 } },
    { defId: FLAG_DEF_ID, position: { x: 28, y: 0 } },
  ],
  enemies: [{ defId: CLUB_ENEMY_ID, position: { x: 17, y: 0 } }],
  notes: [
    {
      position: { x: 11, y: -2.5 },
      words: 'a spear is longer than a club',
    },
  ],
};
