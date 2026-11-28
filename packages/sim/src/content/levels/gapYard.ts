import { FLAG_DEF_ID } from '../../features/flag/defs';
import type { Level } from './types';

/**
 * A yard with a gap in its line: a jump clears it and a walk does not, and falling in is a death,
 * which starts it again. A note before the gap says to jump, and is rubbed out once the stick man
 * stands on the far side. It was the game's second level until the Starter level took the place of
 * the first four, and is kept, with its id, as a yard (`practiceLevels`) for the tests of how the
 * stick man jumps, falls and dies.
 */
export const gapYard: Level = {
  id: 2,
  name: 'A gap',
  floor: [
    { start: { x: 0, y: 0 }, end: { x: 6, y: 0 } },
    { start: { x: 6.8, y: 0 }, end: { x: 14, y: 0 } },
  ],
  start: { x: 2, y: 0 },
  placements: [{ defId: FLAG_DEF_ID, position: { x: 11, y: 0 } }],
  notes: [{ position: { x: 5, y: -2.5 }, words: 'jump', topic: 'jumping', rubbedOutPast: 6.8 }],
};
