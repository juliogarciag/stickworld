# 45 - Level 4

Proof for issue #45: level 4 exists, is played from its start to its flag in the real app, and the game ends there instead of at level 3's flag.

Every script starts its own `pnpm dev`, opens Chromium and plays with the keyboard (arrows, Space, J, K, L, Enter), reading what the sim says through `window.__game`. Run all of them from anywhere:

```bash
bash verifications/45-level-4/run.sh
```

| Script | What it proves | Proof |
|---|---|---|
| `01-the-whole-game-ends-at-level-4.mjs` | The game played from level 1: a walk, a jump, a flight, and level 4 the intended way. Level 3's flag no longer ends the game and a page turns to level 4. There the enemy waits out of sight, the letter about the spear is read, J rolls the spear with L offering the airplane instead, one thrust tears the enemy, the flag ends the game, and Enter plays again from level 1. | `proof/01-*.png`, `.json`, `.txt` |
| `02-without-the-spear.mjs` | Walking at the enemy gets the stick man struck down and the level starts again. The one way past without the spear works with real keys: make it swing at nothing, run back in and jump over it while it lifts its club. A death with the spear costs no chores: the retry starts with the spear in hand and no letter. | `proof/02-*.png`, `.json`, `.txt` |
| `03-what-the-stick-man-arrives-holding.mjs` | Level 4 for the stick man that comes from level 3 with the paper, or with an airplane, in its one slot: the letter leaves it with a sheet for the spear in both, nothing says to take an airplane to an edge, and an airplane folded on level 4 by mistake is answered by a new sheet falling, for the spear again. | `proof/03-*.png`, `.json`, `.txt` |

`play.mjs` holds the moves the three share. Script 03 goes from level 3 to level 4 by loading a level 4 snapshot with level 3's carried slices (`loadSnapshot`), since flying level 3 for real always leaves the airplane behind (that arrival is script 01). The headless tests in `packages/sim/src/content/levels/level4.test.ts` hold the same three arrivals through `startLevel`, and the windows of jumps and waits that get past the enemy without the spear.
