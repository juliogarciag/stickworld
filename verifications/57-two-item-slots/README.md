# 57 - Two item slots

What is verified: the stick man has two item slots, an item it is given goes into an empty one, and nothing it holds is replaced. The owner's case is played with the real keys in the real app: the airplane held, the spear's letter read, both kept.

Run it (the first run installs Playwright in the folder):

```bash
bash verifications/57-two-item-slots/run.sh
```

The "before" script serves the game from the main checkout this worktree hangs under (`../..` from the repo root), as `main` was when the ticket was worked on (4aebce5).

| Script | What it proves | Proof |
|---|---|---|
| `01-before-on-main.mjs` | On `main` the stick man has one slot, and reading the spear's letter with the airplane in it takes the airplane (run against the main checkout, which was still the `main` before "the letter is the paper", #56): 2 checks | `proof/01-before-on-main.json`, `.txt`, `before-1-airplane-held.png`, `before-2-spear-letter-read-airplane-gone.png` |
| `02-both-are-held.mjs` | On this branch: two slots in the corner in the order of their keys; while the stick man reads the spear's letter nothing is given, and put away its paper goes into the empty slot and the airplane is kept; the paper is rolled there and both are held; 1 and 2 choose between them, the selected slot's key and an empty slot's key change nothing; a slot's key is shown only while it would do something, and not while the stick man is struck down; a death at the enemy starts the level again with both held and the airplane in its hand, no letter and no sheet lying about; setting the airplane down leaves the spear in its hand: 23 checks | `proof/02-both-are-held.json`, `.txt`, `after-1` to `after-7` `.png` |

How the stick man gets to the spear's letter with the airplane in a slot: no flight ends that way, so the script puts it there through `window.__game.loadSnapshot` with only its x changed, which is what the owner did with the movement panel's speed. Every item it holds it got with the real keys (K, K, J).

Not in the browser, because no state the game can reach shows them: a letter read with both slots full of something else, and K refusing a sheet with both slots full. `packages/sim/src/features/letter/letter.test.ts` and `features/inventory/inventory.test.ts` hold both on states built by hand, and `content/levels/starter.test.ts` plays the Starter level to its flag with the new rules, the retries after a death at each stage included.

The key shown under a slot is in the screenshots: `after-2` (the 1 under the airplane while the paper is in its hand), `after-4` (the 2 under the spear while the airplane is in its hand), `after-7` (no key: one item held).
