# 66: remove the level's name from the sheet

A Small ticket: the proof is the change run once.

Both screenshots are the Starter level in the dev build (`PORT=5266 pnpm dev`, 1280x720, headless Chromium), taken about three seconds after the sheet arrived, when the name used to be fully written (it was written from 0.55 s to 1.25 s and rubbed out at 4.6 s).

| Proof | What it shows |
|---|---|
| `proof/before.png` | `origin/main`: "1. STARTER" between the game's name and the note about walking; the page number 1 in the bottom right corner |
| `proof/after.png` | This branch: no name; the game's name, the note and the page number are as before |

`pnpm check` passed on the branch: 57 test files, 743 tests, typecheck, lint, format.
