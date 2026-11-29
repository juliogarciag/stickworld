/**
 * Takes the item in slot `slot` in the stick man's hand: selects that slot. Slots are counted from
 * 1, as the player counts them. A slot that holds nothing is not selected, and asking for the
 * selected one again changes nothing.
 */
export interface InventorySelectCommand {
  readonly type: 'inventory/select';
  readonly slot: number;
}

export type InventoryCommand = InventorySelectCommand;
