# 50 - The Starter level

What is verified: the Starter level, the one level the game has now, is played in the real app (Chromium against `pnpm dev`) with the keyboard, as a player plays it, from its start to its flag; and a retry after being struck down by the enemy, with both letters read, reaches the flag again. The scripts watch the sim through `window.__game` to know when to press, and take every place and distance from the level's data as the page has it.

What the sim's own tests hold, and these scripts do not repeat: the shortcuts that must not work, the windows of skill, and a retry after a death at each stage (`packages/sim/src/content/levels/starter.test.ts`).

## Run it

```bash
bash verifications/50-the-starter-level/run.sh
```

The first run installs Playwright in the folder. Each script starts its own dev server (ports 5951 and 5952), prints `PASS`/`FAIL` lines, exits non-zero on failure and writes into `proof/`.

## What each script proves

| Script | What it proves | Proof |
|---|---|---|
| `01-plays-from-start-to-flag.mjs` | The game opens on the Starter level. Walking rubs out the note about walking; a jump clears the small gap and rubs out the note about jumping; a jump with the key held clears the larger gap. K reads the first letter, which teaches the airplane, says it gives a sheet of paper and puts it in the hand; J folds it, with no switch offered. Set down at the long gap the airplane sits on the edge; K boards it, a short climb crosses, and the stick man lands short of the spear's letter and out of the enemy's sight. K reads the second letter, which teaches the spear, says it gives a sheet of paper and puts it in the hand; J rolls it without L. One thrust tears the enemy that comes; the flag is reached on the same level and ends the game. Nothing fell from the sky on the way. | `proof/01-plays-from-start-to-flag.json`, `.txt`, `01-a-start.png` to `01-k-the-end.png` |
| `02-retries-after-being-struck.mjs` | Played as far as the spear, the stick man walks into the club and is struck down short of the enemy's post. The level starts again from its beginning (no checkpoint) with the airplane in the hand in place of the spear, no letter to read twice, a sheet of paper lying where the spear's letter was, the enemy back at its post and the notes there again. The retry is walk, jump, jump, set down, board; it lands with an empty hand and nothing falls from the sky. K picks the paper up where the letter was and J rolls it into the spear with no switch. The enemy is torn and the flag reached. | `proof/02-retries-after-being-struck.json`, `.txt`, `02-a-struck-down.png` to `02-f-flag-after-the-retry.png` |

`play.mjs` is how both scripts play: walking to a place, jumping a gap, setting the airplane on an edge, boarding and climbing, thrusting when the enemy is within the spear's reach as the sim shows it.
