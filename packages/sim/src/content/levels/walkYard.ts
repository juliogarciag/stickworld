import { FLAG_DEF_ID } from '../../features/flag/defs';
import type { Level } from './types';

/**
 * A yard to walk in: one floor line, the flag a few metres to the right of the start, the game's
 * name on the sheet and a note about walking that is rubbed out once the stick man has. It was the
 * game's first level until the Starter level took the place of the first four, and is kept, with
 * its id, as a yard (`practiceLevels`): the tests of the `player`, `flag`, `note` and `game`
 * features and of the sim's core play on it, so the Starter level can be laid out anew without
 * rewriting them.
 */
export const walkYard: Level = {
  id: 1,
  name: 'A walk',
  floor: [{ start: { x: 0, y: 0 }, end: { x: 14, y: 0 } }],
  start: { x: 2, y: 0 },
  placements: [{ defId: FLAG_DEF_ID, position: { x: 11, y: 0 } }],
  notes: [
    { position: { x: 2, y: -5.4 }, words: 'Stickworld', isTitle: true },
    { position: { x: 2.2, y: -2.5 }, words: 'walk', topic: 'walking', rubbedOutPast: 4.2 },
  ],
};
