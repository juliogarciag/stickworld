import { CLUB_ENEMY_ID } from '../../features/enemy/clubEnemy/defs';
import { FLAG_DEF_ID } from '../../features/flag/defs';
import { AIRPLANE_LETTER_ID, SPEAR_LETTER_ID } from '../../features/letter/defs';
import type { Level } from './types';

/**
 * The Starter level: everything the game has, taught in one go on one sheet, from left to right.
 *
 * - A stretch to walk, with the game's name over it and a note about walking.
 * - Two gaps to jump, with a note about jumping before the first: a small one that any jump
 *   clears, then a larger one that asks for the key to be held and the jump to start near the
 *   edge (`starter.test.ts` holds how near).
 * - The letter about the paper airplane, which gives the sheet of paper it is folded from, and
 *   past it a gap far too long to jump. The gap is tuned together with the glide (`FLIGHT` in the
 *   airplane's defs): doing nothing sinks short of the far side, climbing for too long stalls over
 *   the gap, and a climb of the right length crosses.
 * - The far side, where every such flight comes down short of the letter about the spear, which
 *   gives the sheet of paper the spear is rolled from.
 * - A note that says what the spear is good for, in the room the stick man has to back away in,
 *   and then the club enemy at its post, in the middle of the stretch it guards.
 * - The flag, far enough behind that stretch that the halves of a torn enemy have fallen off the
 *   sheet before the stick man reaches it. No level follows, so it ends the game.
 *
 * No flight skips the fight: the enemy stands further from the long gap than an airplane can be
 * kept in the air, with the stick man jumping out of it at the end, so that nobody comes down
 * where the enemy sees them, or behind it, without having walked past the spear's letter
 * (`starter.test.ts` holds the furthest a flight gets). A death starts the level again from its
 * beginning; what a letter the stick man has read gives again is the `letter` feature's.
 */
export const starter: Level = {
  id: 5,
  name: 'Starter',
  floor: [
    { start: { x: 0, y: 0 }, end: { x: 9, y: 0 } },
    { start: { x: 9.8, y: 0 }, end: { x: 14, y: 0 } },
    { start: { x: 15.5, y: 0 }, end: { x: 25, y: 0 } },
    { start: { x: 33, y: 0 }, end: { x: 71, y: 0 } },
  ],
  start: { x: 2, y: 0 },
  placements: [
    { defId: AIRPLANE_LETTER_ID, position: { x: 18.5, y: 0 } },
    { defId: SPEAR_LETTER_ID, position: { x: 40, y: 0 } },
    { defId: FLAG_DEF_ID, position: { x: 68, y: 0 } },
  ],
  enemies: [{ defId: CLUB_ENEMY_ID, position: { x: 57, y: 0 } }],
  notes: [
    { position: { x: 2, y: -5.4 }, words: 'Stickworld', isTitle: true },
    { position: { x: 2.2, y: -2.5 }, words: 'walk', topic: 'walking', rubbedOutPast: 4.2 },
    { position: { x: 8, y: -2.5 }, words: 'jump', topic: 'jumping', rubbedOutPast: 9.8 },
    { position: { x: 46, y: -2.5 }, words: 'a spear is longer than a club' },
  ],
};
