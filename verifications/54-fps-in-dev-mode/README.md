# 54: the FPS on screen in dev mode

Proof for ticket 54 only, frozen when its PR merged.

What is verified, from the point of view of someone playing a dev build and of someone shipping a production one: a small frame rate reading is on the page with `pnpm dev`, it says what the browser really draws (also when frames are made slow), it sits in the movement panel's title bar, clear of the item slots and of the letter the HUD holds up, it does not move or shrink with the level's camera, nothing of it is in the sim, and `pnpm build` has none of it.

```bash
bash verifications/54-fps-in-dev-mode/run.sh
```

| Script | What it proves | Proof |
|---|---|---|
| `01-reading-in-dev.mjs` | With `pnpm dev` the reading is on the page from the start, shows `window.__game.getFramesPerSecond()` rounded, agrees with a count of the browser's own frames at full speed, slowed down (every frame made 50 ms longer) and back; it is small, inside the movement panel's title bar with the panel shut and open, clear of the item slots in a wide and in a narrow window, and a click on it opens the panel under it; with a letter held up the game's own pixels under it are bare paper (and the same count finds the letter's pencil in the middle of the page); it stays where it is and as large as it is when the level's camera moves and pulls back at an edge; the sim's snapshot and `packages/sim` have nothing of it | `proof/01-reading-in-dev.txt`, `.json`, `01-at-full-speed.png`, `01-slowed-down.png`, `01-movement-panel-open.png`, `01-letter-held-up.png`, `01-camera-pulled-back.png` |
| `02-absent-from-production.mjs` | `pnpm build` writes a bundle in which none of the reading's marks is found (its element id, `getFramesPerSecond`, its words, its counter), by a search shown to find marks that are there; served with `vite preview`, the page has the game, no reading and no `window.__game` | `proof/02-absent-from-production.txt`, `.json`, `02-production-build.png` |

The numbers in the proof are those of headless Chromium on the machine that ran it (about 30 to 55 frames a second): the checks compare the reading with the browser's own count, not with 60.

Not covered: the words that end the game, which the HUD writes across the upper part of the page, were not reached by a script. The reading takes no room of its own (it is inside the dev panel's title bar), so it covers nothing that panel does not.
