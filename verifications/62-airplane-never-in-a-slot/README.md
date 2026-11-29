# Ticket 62: the airplane is never in a slot

What is verified, in the real app (Playwright against `PORT=<n> pnpm dev`), with the keys a player has:

- J with the paper puts the airplane over the stick man's head at once, carried; no slot ever holds an airplane.
- The airplane is K's alone: K puts it down, lifts it and boards it; J does nothing to it, carried or on the floor.
- While it is carried J, L and the slot keys change nothing, and no slot's key is shown.
- One airplane at a time: with one in the world the paper is for the spear with nothing to switch, or, with the spear held, for nothing; once the airplane is lost the same sheet folds a new one.
- Tickets 61 and 62 together: lifting the airplane puts the spear away, putting it down gives it back.
- A level that starts again gives the airplane back lying where its letter was (the owner's choice), with the spear it died with kept and in its hand; the retry (walk, jump, jump, lift, put down, board, thrust) reaches the flag with nothing read, picked up, folded or rolled twice.
- Each letter is a sheet of its own: with the airplane's sheet still unfolded, the spear's letter put away leaves two sheets, one in each slot.
- Never without a way on: a sheet falls from the sky only for the stick man that has neither the paper nor an airplane anywhere in the level.

Run it from anywhere:

```bash
bash verifications/62-airplane-never-in-a-slot/run.sh
```

| Script | What it proves | Proof |
|---|---|---|
| `01-fold-carry-fly-retry.mjs` | The Starter level from its first step to a death at the enemy and the retry after it, to the flag | `proof/01-fold-carry-fly-retry.json`, `.txt`, pictures `01` to `08` (`07` and `07b` are the retry) |
| `02-one-airplane-at-a-time.mjs` | The airplane yard: no sheet falls while there is an airplane, a lost one is made again from a sheet that falls, and, from snapshots, the sheet that waits while an airplane is in the world | `proof/02-one-airplane-at-a-time.json`, `.txt`, pictures `09` to `11` |
| `03-two-letters-two-sheets.mjs` | What the owner found playing the branch: the long gap jumped with the walk speed turned up and the airplane's sheet never folded, the spear's letter put away is a second sheet in the other slot; one is rolled, the other folded | `proof/03-two-letters-two-sheets.json`, `.txt`, pictures `12` and `13` |
| `00-before.mjs` | Nothing of this ticket: the pictures of how it was, played on the commit the ticket started from (`BEFORE_ROOT=<a checkout of 6217973 with its dependencies installed> node 00-before.mjs`). Not part of `run.sh` | `proof/00-before.json`, `.txt`, `before-1-…`, `before-2-…` |

`play.mjs` is how the scripts play: the page, the sim read through `window.__game`, the keys pressed.

## Before and after

| Before | After |
|---|---|
| ![the fold left the airplane in a slot](proof/before-1-folded-airplane-in-a-slot.png) | ![the fold puts it over the stick man's head](proof/02-folded-airplane-over-head-slots-empty.png) |

## Numbers typed into the scripts

`window.__game` does not expose tuning, so a few numbers are a player's choices typed in, each named at the top of its script or beside its use: where a jump takes off before an edge, how long the nose is held up after boarding, how far from an edge the stick man stands to put the airplane down on it or past it (in airplane lengths), and the three seconds for which no sheet may fall. Each fails a check loudly if tuning moves under it. Everything else (where the gaps, the letters and the enemy are, which item is which) is read from the page.
