# 56 — The letter is the paper

What is verified, from the player's side, in the real app (`PORT=<n> pnpm dev`, Chromium, the keys):

- A letter held up gives and teaches nothing: the slot is as it was. It says its two lines between the greeting and the sign-off every letter has, and the sim counts how long it has been read, which is what its drawing loops by.
- Put away with K, the letter is the paper in the selected slot on that tick, its recipe is known, and J answers before the folded sheet has landed. The slot knows the paper has just arrived.
- A press of J while the sheet is still folding makes the airplane then and there.
- Reading holds the stick man where it stands: with the right arrow held, the jump key and J pressed, it does not move and the letter stays up. Only K puts it away, and the arrow still held then walks it on.
- A letter that gives nothing (the stick man already holds the paper) reports no gift and no arrival in the slot.
- The slot is told of any arrival, not only a letter's: the airplane a level gives back when it starts again after a death arrives in the slot on the tick the level starts, with no letter put away.
- How it looks: before and after screenshots of both letters, stills of each step of the drawing's loop, stills of the putting away (each fold as a flap of paper turning over, the flight, the landing), and a screen recording of each letter read and put away. The letter is paper: in the after stills nothing of the level shows through it.

Being struck down while reading is the third way a letter is put away. No enemy reaches a letter in any level, so the app cannot be played into it; the sim test `is the paper once it is put away by being struck down` (`packages/sim/src/features/letter/letter.test.ts`) holds it.

## Run it

```bash
bash verifications/56-the-letter-is-the-paper/run.sh
```

The `before-*.png` screenshots were taken once, by `node capture-letters.mjs before` in a checkout of `origin/main` at `4aebce5`, before any change of this ticket; `run.sh` does not take them again.

## Scripts and proof

| Script | What it proves | Proof |
|---|---|---|
| `01-letter-is-the-paper.mjs` | The rules above, read from `window.__game` while the game is played with the keys (23 checks) | `proof/01-letter-is-the-paper.txt`, `.json`, `use-during-put-away.png` |
| `02-stills-and-recording.mjs` | How it looks. The stills are taken with the page's clock held and stepped a frame at a time, and each is checked to be of the moment of the sim its name says. The last four are of the letter that gives nothing: folded the same, and rubbed out where it is (15 checks) | `proof/airplane-drawing-{1..6}-*.png` (the sheet, creased, corners folded in, edges folded in, turning on its side, made), `proof/spear-drawing-{1..3}-*.png`, `proof/<letter>-put-away-{1..9}-*.png` (the flap coming up, going over, folded once, the second flap, folded twice, flying, almost there, landed with the ticks, after), `proof/gives-nothing-{1-first-fold,2-folded-twice,3-rubbed-out,4-after}.png`, `proof/<letter>-letter-put-away.webm` |
| `capture-letters.mjs` | Both letters held up, before the change | `proof/before-airplane-letter.png`, `proof/before-spear-letter.png`, `proof/capture-letters-before.txt` |

`game.mjs` is what the scripts share: opening the app and playing it with the keys.

Where a letter lies, what a slot holds and the ids of things are read from `window.__game`. The moments the stills are taken at (0.13 s to 2.5 s after the letter is put away, 0.3 s to 3.2 s into the drawing's loop) and the 1.5 s a press of J has to beat are the view's own timings (`PUT_AWAY` in `client/src/hud/letterPutAway.ts`, `ARRIVAL_TICKS` in `hud/itemSlots.ts`, `LOOP` in `hud/letterDrawing.ts`), which `window.__game` does not expose: they are typed into the scripts, and a change to those timings would need them changed here.
