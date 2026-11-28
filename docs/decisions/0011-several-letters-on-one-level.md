# 0011 - Several letters on one level: each is for a part of it, and what a read letter gave is given back by where the stick man is

Status: accepted. Date: 2026-11-28. Supersedes, in 0005 section 5, what a level that starts again gives the one who has read its letter and when the item a letter gave falls from the sky (a level had one letter then: both are now asked of the letter of a part of the level, and nothing falls where a sheet for that letter lies already), and in 0009 the default it names ("a level starting with its letter already read") and the consequence it left open ("a stick man holding the spear that reads another letter ... loses the spear, and nothing gives it back"). What 0005 and 0009 decided otherwise stands: a read letter is gone, what it taught is kept, a retry costs no chores, one slot, L switches.

## Context

Issue #50 puts the four levels on one sheet, the Starter level: the airplane's letter before a long gap, the spear's letter on the far side, the club enemy before the flag. Until then a level had one letter, and three rules of the `letter` feature leaned on that: the level's letter decides what the paper is for when the level starts, a restart gives what that letter's recipe makes, and a sheet falls from the sky whenever the stick man has nothing of what that letter was for.

With two letters and one item slot none of the three can be asked of "the level's letter". A stick man struck down by the enemy has read both, holds the spear, and starts again in front of two gaps and a flight: it needs the airplane first and the spear after it, and neither letter is there to be read. And "has nothing of what the letter was for" is true of one letter or the other at every moment: holding the spear it lacks the airplane, flying it lacks the spear.

The issue proposed: on a restart a sheet of paper lies where each read letter was, and paper picked up there is for that letter's recipe.

## Decision

**A letter is for a part of the level, and the three rules are asked of the letter of the part the stick man is in.**

- The part: the floor line the letter lies on and the lines after it, as far as the next letter's line. The lines before the first letter are the first letter's (`findLetterFor(level, x)` in `features/letter`). On the Starter level the three lines before the long gap are the airplane's and the far side is the spear's. Floor lines, and not the letters' own x, are where one part ends: a flight that comes down short of the spear's letter is already on the spear's part, so the airplane lying there does not count as what the airplane's letter was for, which would leave the stick man with no paper for the spear.
- A level that starts again: the letter of the part it starts in, when read, is what the paper is for (`selectRecipe`), and when the stick man has nothing of what it was for it is given what the recipe makes, in its hand, in place of what its slot held. This is 0005's rule unchanged, asked of one letter: a retry of the flight stays walk, jump, jump, set down, board, with no press that teaches nothing.
- Where any other read letter was, the item it gave (the sheet of paper) lies from the start of the level, and K picks it up. This is the issue's proposal, for every letter but the one of the part the level starts in.
- Without dying: when the stick man has nothing of what the letter of the part it stands in was for, that letter is read and put away, and no sheet for it lies there already, a sheet falls from the sky where it stands. This is 0005's rule asked of one letter, and it is what makes the others safe: whatever a later level does with letters and one slot, the stick man on a letter's part without its thing gets the paper for it.
- A sheet, lying from the start or fallen, belongs to a letter (`letterDefId` in its state): picking it up chooses that letter's recipe, so J makes what is needed there and L is never asked for.
- Coming on to the part of a letter it has read chooses that letter's recipe, as a level starting there does (`partLetter` in the `letters` slice remembers the part the stick man last stood on). Paper for the spear that is flown back across unrolled is for the airplane again on the near side, where an airplane is what is needed; without this J went on offering the spear there, and no sheet fell, since the paper in the hand counted as what the airplane's letter gave.
- The state is `letters` (the def ids of the letters that are there, and the one being read) and `spareItems` (the sheets that are there, and the count before one falls). Neither carries. Views get lists: `getLetters`, `getSpareItems`.
- A level places each letter kind once, and each on a floor line of its own; a test holds that for every level and yard.

## What was considered and not done

- The issue's rule for every letter, the first included: no item in the hand at the start, a sheet where the airplane's letter was. It is one rule instead of two, and it was not taken because of what it costs where deaths happen: the flight is the part of the level that is failed most, and every retry of it would add K and J at the place the letter was, which 0005 took out on purpose ("folding again is a press that teaches nothing"). The first letter's part is where the level starts, so there the old rule still fits in the hand.
- What the recipe makes lying where the other letters were (a spear on the floor), for a retry with no fold at all. It needs a drawing of every made thing lying on the floor and words for picking each up; the sheet of paper has both. One press (J) is what it would save, at a place the stick man is not hurried: the enemy does not see it there.
- Only the sheet from the sky, with no sheet lying where the letter was. It is the least code, since the rule exists. But the sheet starts to fall 0.6 s after the stick man is on the letter's part and takes over two seconds to come down, behind a player who is walking on towards the enemy: the way on would come late and out of view. Lying where the letter was, it is where the player looks for it.
- Giving back by what the stick man lacks, with no parts: a sheet for whatever recipe the stick man has nothing of. With two recipes it always lacks one.
- The parts as level data (a field that says where each letter's part ends). The floor lines already say it for every level there is; a level whose letters do not fall on lines of their own would need it.
- A second item slot. Kept at one by the owner (0009).

## Consequences

- One slot still means the airplane given at a restart takes the place of a spear the stick man died with. It gets the paper for a new one where the spear's letter was. Nothing is lost that is not given back before it is needed.
- A sheet lies where a read letter was whether or not the stick man still holds what it is for (it cannot on the Starter level: the airplane has taken the slot). On a later level where it could, the sheet is a second way to the same thing and K next to it would trade what is held for paper; that level decides whether to lay it.
- What the paper is for goes by where the stick man is: the letter read or the sheet picked up there chooses it, and so does crossing to another letter's part. L still switches it within a part; the choice lasts until the stick man changes parts.
- A feature that asks whether the stick man has what a letter gave asks the `letter` feature for the letter of a place; there is no "the level's letter" any more.
- `window.__game.getLetter()` and `getFallenItem()` are `getLetters()` and `getSpareItems()`.
