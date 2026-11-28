import { FLAG_DEF_ID } from '../../features/flag/defs';
import { AIRPLANE_LETTER_ID } from '../../features/letter/defs';
import type { Level } from './types';

/**
 * A yard to fly in: a gap far too long to jump, with the flag on the far side, and the letter
 * about the paper airplane just in front of the start. The gap is as long as the Starter level's,
 * which is tuned together with the glide (`FLIGHT` in the airplane's defs): doing nothing sinks
 * short of the far side, climbing for too long stalls over the gap, and a climb of the right
 * length crosses. It was the game's third level until the Starter level took the place of the
 * first four, and is kept, with its id, as a yard (`practiceLevels`) for the tests of the
 * `airplane`, `letter` and `crafting` features.
 */
export const airplaneYard: Level = {
  id: 3,
  name: 'A long way across',
  floor: [
    { start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    { start: { x: 18, y: 0 }, end: { x: 27, y: 0 } },
  ],
  start: { x: 2, y: 0 },
  placements: [
    { defId: AIRPLANE_LETTER_ID, position: { x: 3.6, y: 0 } },
    { defId: FLAG_DEF_ID, position: { x: 22, y: 0 } },
  ],
};
