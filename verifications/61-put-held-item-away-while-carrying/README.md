# 61: put what the stick man holds away while both hands are on the airplane

What is verified, in the real app (Playwright against `pnpm dev`), with the keys a player presses: while the stick man carries the airplane over its head or sits in it, nothing from a slot is in its hand, the keys for it do nothing and are not offered, the slots are drawn faint, and the selected item is back in its hand the moment its hands are free.

The rules themselves are proved headlessly, next to the code: `packages/sim/src/features/inventory/putAway.test.ts`, the thrust under way in `features/spear/spear.test.ts`, and the HUD's strokes in `packages/client/src/hud/itemSlots.test.ts`.

## Run

```bash
bash verifications/61-put-held-item-away-while-carrying/run.sh
```

`run.sh` makes a checkout of the commit this branch was cut from in a temporary folder for the "before" script, and takes it away when it ends.

## How the stick man gets the spear and the airplane together

With one slot it holds one or the other, so the scripts play the airplane yard with the keys up to the airplane set down on the floor (walk, K, K, J to fold, walk, J), then put the spear in the slot the airplane left by loading that snapshot with the slot changed (`window.__game.loadSnapshot`): what a stick man that read the spear's letter after its flight and walked back has. Everything after that is key presses.

## Scripts and proof

| Script | What it proves | Proof |
|---|---|---|
| `01-before-on-main.mjs` | The fault on `main`: carrying the airplane, the sim still gives the spear as in its hand (it is drawn there), the slot key is heard, and J is still offered for the paper. A PASS means the fault was seen | `proof/01-before-on-main.txt`, `.json`, `before-carrying-spear-still-in-hand.png`, `before-carrying-paper-fold-offered.png` |
| `02-put-away-while-carrying.mjs` | On this branch: lifted with K, no spear in its hand, the spear still in its selected slot, J and L not offered, the slot drawn faint (no pixel in it as dark as graphite); J, L and 1 do nothing; put down with K, the spear is back with no other press; J then K at once lifts with the spear out of its hand; seated in the airplane the same holds, and jumping out gives the spear back; the paper is neither folded nor switched while carrying | `proof/02-put-away-while-carrying.txt`, `.json`, `after-1` to `after-5` `.png` |

Before and after of carrying with the spear held: `proof/before-carrying-spear-still-in-hand.png` and `proof/after-2-carrying-spear-put-away.png`.
