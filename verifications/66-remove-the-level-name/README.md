# 66: the Starter level's name is not written on its sheet

A Small ticket: the proof is the change run once.

The screenshots are the dev build (`PORT=5266 pnpm dev`, 1280x720, headless Chromium), taken about three seconds after the sheet arrived, when a level's name is fully written (it is written from 0.55 s to 1.25 s and rubbed out at 4.6 s).

| Proof | What it shows |
|---|---|
| `proof/before.png` | `origin/main`, the Starter level: "1. STARTER" between the game's name and the note about walking; the page number 1 in the bottom right corner |
| `proof/after.png` | This branch, the Starter level: no name; the game's name, the note and the page number are as before |
| `proof/after-gap-yard-keeps-its-name.png` | This branch, the gap yard (`loadLevel(2)`): a level that has a name still has it written, "2. A GAP" |

`pnpm check` passed on the branch: 57 test files, 747 tests, typecheck, lint, format.
