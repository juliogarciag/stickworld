import { airplaneDefs } from '../features/airplane/defs';
import { enemyDefs } from '../features/enemy/defs';
import { flagDefs } from '../features/flag/defs';
import { recipeDefs } from '../features/crafting/defs';
import { itemDefs } from '../features/inventory/defs';
import { letterDefs } from '../features/letter/defs';

/**
 * Every def in the game, keyed by a numeric id. Ids are forever: never reuse
 * or renumber one, even after its thing is removed.
 *
 * Each feature claims a block of 100 ids here and spreads its list in below.
 * Claimed blocks:
 *
 *     0-99     reserved
 *     100-199  flag
 *     200-299  inventory: the items the stick man can hold
 *     300-399  letter
 *     400-499  crafting: the recipes
 *     500-599  enemy: the kinds of enemy
 *     600-699  airplane: the paper airplane, a thing of the world and not an item
 *
 * The next free block is 700-799.
 */
export interface Def {
  readonly id: number;
  readonly name: string;
}

export const defs: readonly Def[] = [
  ...flagDefs,
  ...itemDefs,
  ...letterDefs,
  ...recipeDefs,
  ...enemyDefs,
  ...airplaneDefs,
];

assertUniqueIds(defs);

/** The def with this id, or undefined if none has it. */
export function getDef(id: number): Def | undefined {
  return defs.find((def) => def.id === id);
}

// ---- Helpers ----

function assertUniqueIds(list: readonly Def[]): void {
  const seen = new Set<number>();
  for (const def of list) {
    if (seen.has(def.id)) {
      throw new Error(`two defs claim id ${def.id}`);
    }
    seen.add(def.id);
  }
}
