# 0012 - Two item slots: a new item goes to an empty slot, and nothing held is replaced

Status: accepted. Date: 2026-11-28. Supersedes, in 0009 and 0011, the one item slot and everything they built on it: `giveItemInHand` putting what a letter gives "in place of what its slot held", the airplane given at a restart taking the place of the spear the stick man died with, a sheet lying where a read letter was whether or not the stick man still holds what it is for, and K next to a sheet trading what is held for paper. What 0009 and 0011 decided otherwise stands: one recipe is chosen and L switches, a letter is for a part of the level, a retry costs no chores, and a sheet falls from the sky for the stick man that has nothing of what the letter of its part was for.

## Context

The stick man had one item slot. Whatever was given to it with the slot full (a letter's sheet, a sheet picked up, what a level gives back when it starts again) took the place of the item it held, which was gone without a word. The owner found it by carrying the airplane to the spear's letter with the movement panel's speed: the airplane vanished. In normal play the same rule took the spear when another letter was read. The owner called it strange and asked for two slots that behave the way an inventory usually does in a game of this kind (issue #57). The details below are this ticket's choices, made where the issue left them open.

## Decision

**Two slots, and an item only ever goes into an empty one.**

- `ITEM_SLOT_COUNT` is 2. The selected slot's item is the one in the stick man's hand: J uses it, as before.
- `giveItem(sim, itemDefId)` is the one way an item is given (`features/inventory/give.ts`): into the first empty slot, which becomes the selected one, so what was just given is in its hand and the next prompt is still the fold or the roll. With no slot empty it gives nothing and says so. `giveItemInHand`, which replaced, is gone.
- `replaceSelectedItem` is the one way an item leaves a slot (`held.ts`): using it up. A recipe turns it into another in the same slot; setting the airplane down empties the slot. Nothing else takes an item out: not a letter, not a pick-up, not a death, not a level starting. Only the game played again does, which starts with nothing kept (0005).
- **What is given with both slots full stays in the world.** A letter put away with full slots still teaches its recipe, and its sheet lies where the letter was (a spare sheet, as 0011 has them); the view folds it and rubs it out where it is, as it does a letter that gives nothing. What a level gives back when it starts again goes into an empty slot, and lies where the letter was when there is none. K does not offer to pick a sheet up while the stick man has no empty slot, nor while it holds what that sheet's letter's recipe makes.
- **No two slots hold the same item.** An item the stick man holds is not given again (its slot is selected instead), K does not offer a sheet to the stick man that holds one, and a recipe whose result it already holds is not made: with the spear in its other slot the paper is for the airplane, with nothing to switch. Without this the second slot would fill with a second spear the first time a spare sheet was picked up, and "full" would mean nothing.
- **The slot keys choose between the items held.** 1 and 2 are `'inventory/select'` for slot 1 and slot 2. A slot that holds nothing is not selected, and the selected slot's key no longer unselects it: an empty hand has no use in this game (K lifts and boards with any item in the hand), so there is no way into one. The selected slot holds an item whenever any slot does: when the item in the hand is used up and its slot left empty, the other item is in the hand at once.
- **How the player learns the keys.** A slot still has no bare number under it, which read as a count. The key is drawn the way every key is, in a box (`keysAndWords.ts`), under the slot, and only while it would do something, which the sim says (`canSelectItemSlot`) as it says what J, K and L would do: under the slot that holds an item and is not the selected one. Nothing is drawn until the stick man holds two things, which is the first moment there is something to choose. The slots are laid out left to right in the order of their keys, the row ending in the top right corner.

**The rules written around one slot, revisited.**

- *The airplane taking the place of the spear on a retry* is gone. The stick man that dies with the spear keeps it, and the airplane it needs first is given into its other slot, in its hand. And whatever the stick man chose before it died, a level starts with what the letter of the part it starts in was for in its hand, when it holds that: a retry begins with no slot to choose.
- *The sheet lying where another read letter was when the level starts again* now lies there only when the stick man does not hold what that letter's recipe makes. With one slot it could never hold it there (0011 says so); with two it usually does, and a sheet for a second spear would be noise. Paper in a slot does not count for this: at the start it is for the part the level starts in.
- *The sheet that falls from the sky* is kept unchanged. It is still what guarantees a way on, and now it can only add: it is picked up into the empty slot, beside what is held.
- *`chosenRecipe` following the part of the level* is kept. Paper is one item whatever it is for, so where the stick man stands is still what says what J makes of it. It matters less often now, since a recipe for what is already held is not offered.
- *A thrust continuing when the spear is put out of the hand* is kept, and is now something a player can do: the other slot's key in the middle of a thrust takes the point away, strikes nothing, and the time the thrust costs runs on, so that switching away and back gets no thrust sooner. A spear that is back in the hand while the point is still on its way out strikes for what is left of the way.

**A slot cannot be emptied on purpose.** There is no putting the spear or the paper down. It would only be needed if full slots could leave the stick man stuck, and with the three items the game has they cannot: two full slots hold two of the paper, the airplane and the spear, and the paper is made into whichever of the other two is missing, so the stick man always holds, or can make, everything a part asks for. A third thing to make changes that sum: a stick man holding two made things could need a third, its sheet would wait on the floor, and nothing would free a slot. The ticket that adds a third made item adds putting an item down with it.

## What was considered and not done

- Replacing the held item but dropping it on the floor (a swap). It needs every item to be able to lie on the floor and be picked up, with a drawing and words for each; only the paper and the airplane have them. And it still changes what is in the hand without being asked.
- Selecting an empty slot, as a hotbar does. It is the least code. It gives an empty hand that does nothing, a key that seems to break J, and a state the HUD would have to explain.
- The selected slot's key unselecting it, as it did. Same empty hand, and with two slots a second press is more likely a slip than a wish.
- One key that swaps the hand (a single "other item" key) instead of 1 and 2. The slot keys existed, name a slot directly, and extend to a third slot.
- Counting paper as "holding what the letter was for" when deciding whether a sheet lies where another read letter was. One sheet would then stand for two letters at the start, and the sheet for the second would have to fall from the sky later, late and behind the player (0011 says why that is worse).
- Words that say why K does not pick a sheet up ("hands full"). No state the game can reach today shows a sheet to a stick man with full slots; it goes with putting an item down, when a third made item makes that state reachable.

## Consequences

- The Starter level's retry after a death at the enemy is shorter: walk, jump, jump, set down, board, thrust. Nothing is picked up and nothing is rolled again.
- The stick man can hold a second airplane only as an item, as before: one folded on the far side while the first lies in the world cannot be set down until that one is gone.
- An old snapshot with one slot still loads with one slot (the slice is what the snapshot says), and nothing pads it: a stick man restored with a spear in its only slot gets no airplane at a restart, since nothing is replaced, and is stuck. Nothing in the game makes or keeps such a snapshot; a ticket that saves games has to bring old ones up to the slot count.
- `'inventory/select'` for the selected slot or an empty slot changes nothing; a script or a test that used a second press to empty the hand has no way to.
- `getItemSlotBox` takes how many slots there are, since the row is laid out from its last slot. The letter the stick man holds up is narrower on a narrow view, to stay clear of two slots (`measureItemSlotsRoom`).
- A feature that gives an item checks what `giveItem` says, and leaves the item in the world when it says false. A feature that takes an item out of a slot can only use it up.
