import {
  canSelectItemSlot,
  canSwitchItemUse,
  getCrafting,
  getFlag,
  getFlyingHint,
  getHeldItem,
  getGame,
  getInteraction,
  getItemArrivals,
  getItemSlots,
  getItemUse,
  getLetterPutAway,
  getLetters,
  getStickMan,
} from '@stickworld/sim';
import Phaser from 'phaser';
import {
  buildItemSlotStrokes,
  getItemSlotBox,
  measureItemSlotsRoom,
  type Rectangle,
} from '../hud/itemSlots';
import { buildRecipeDrawingStrokes, getDrawingStage } from '../hud/letterDrawing';
import {
  buildLetterPutAway,
  buildShownArrivals,
  findLeavingLetter,
  type LetterPutAwayDrawing,
} from '../hud/letterPutAway';
import { buildPageEdgeStrokes } from '../hud/pageEdge';
import { buildLetterSheetLayout, buildLetterSheetStrokes } from '../hud/panels';
import { getPromptsFor, buildPromptStrokes } from '../hud/prompts';
import { getEndScreenProgress, isEndScreenShown, buildEndScreenStrokes } from '../hud/theEnd';
import { keepUntilChanged } from '../hud/unchanged';
import { ACTION_KEY_NAMES } from '../input/actionKeys';
import { GAME_KEY_NAMES } from '../input/gameKeys';
import { ITEM_SLOT_KEY_NAMES } from '../input/itemSlotKeys';
import { FLIGHT_KEY_NAMES } from '../input/playerKeys';
import type { GameLoop } from '../loop/GameLoop';
import { getWorldSeenBy } from '../render/cameraView';
import { getZoomAtRest } from '../render/levelCamera';
import { layPaperPieces, type PaperPieces } from '../render/paper';
import type { PageTurn } from '../render/pageTurn';
import { createStrokeLayer, type Stroke, type StrokeLayer } from '../render/strokes';
import { runEveryFrameAfterLevel } from './afterTheLevel';

/**
 * What is shown over the sheet of paper and does not move with it: the item
 * slots with the key of the one that is not in the stick man's hand, the letter
 * the stick man reads and the one it has just put away, on its way to
 * a slot, what the keys would do right now, the words
 * that end the game with the key that plays it again, and the edge of a
 * sheet that is being turned away. It runs beside the level scene and is
 * drawn after it, above the paper's tooth, from the sim the level scene has
 * just advanced (`runEveryFrameAfterLevel`). Its camera never scrolls and keeps the zoom the
 * level has at rest, so a HUD line is as heavy as a line of the level and
 * the HUD stays the size it is when the level's camera pulls back.
 */
export class HudScene extends Phaser.Scene {
  private itemSlots!: StrokeLayer;
  private heldUpPaper!: PaperPieces;
  private heldUp!: StrokeLayer;
  private letterDrawing!: StrokeLayer;
  private flapPaper!: PaperPieces;
  private flap!: StrokeLayer;
  private prompts!: StrokeLayer;
  private endScreen!: StrokeLayer;
  private pageEdge!: StrokeLayer;
  private readonly getItemSlotStrokes = keepUntilChanged<Stroke[]>();
  private readonly getHeldUp = keepUntilChanged<HeldUp>();
  private readonly getLetterDrawingStrokes = keepUntilChanged<Stroke[]>();
  private readonly getPromptStrokes = keepUntilChanged<Stroke[]>();
  private readonly getEndScreenStrokes = keepUntilChanged<Stroke[]>();
  private readonly getPageEdgeStrokes = keepUntilChanged<Stroke[]>();

  constructor(
    private readonly loop: GameLoop,
    private readonly pageTurn: PageTurn,
  ) {
    super({ key: HUD_SCENE, active: true });
  }

  create(): void {
    this.itemSlots = createStrokeLayer(this);
    // In the order they lie: the sheet's paper, what is on it, and the flap folded over it.
    this.heldUpPaper = layPaperPieces(this);
    this.heldUp = createStrokeLayer(this);
    this.letterDrawing = createStrokeLayer(this);
    this.flapPaper = layPaperPieces(this);
    this.flap = createStrokeLayer(this);
    this.prompts = createStrokeLayer(this);
    this.endScreen = createStrokeLayer(this);
    this.pageEdge = createStrokeLayer(this);
    runEveryFrameAfterLevel(this, () => this.draw());
  }

  private draw(): void {
    const camera = this.cameras.main;
    camera.setZoom(getZoomAtRest(camera));
    const { sim } = this.loop;
    const seen = getWorldSeenBy(camera);
    const slots = getItemSlots(sim);
    // A key that would do nothing is not shown, and the sim says which would.
    const keyNames = slots.map((itemSlot) =>
      canSelectItemSlot(sim, itemSlot.slot) ? ITEM_SLOT_KEY_NAMES[itemSlot.slot - 1] : undefined,
    );
    const putAway = getLetterPutAway(sim);
    const leaving = findLeavingLetter(putAway, slots);
    const arrivals = buildShownArrivals(getItemArrivals(sim), putAway, leaving);
    const heldItem = getHeldItem(sim);
    this.itemSlots.show(
      this.getItemSlotStrokes(JSON.stringify([slots, heldItem, arrivals, keyNames, seen]), () =>
        buildItemSlotStrokes(slots, seen, { heldItem, arrivals, keyNames }),
      ),
    );
    const roomAtSide = measureItemSlotsRoom(slots.length);

    const letter = getLetters(sim).find((candidate) => candidate.isBeingRead);
    const reading = letter ? { words: letter.words, recipeDefId: letter.recipeDefId } : null;
    // The letter held up, or the one on its way from the stick man's hands: paper, so the level
    // does not show through it, with its lines, and over both the flap that is being folded.
    const heldUp = this.getHeldUp(JSON.stringify([reading, leaving, seen, roomAtSide]), () => {
      if (reading !== null) {
        const layout = buildLetterSheetLayout(reading, seen, roomAtSide);
        return {
          sheet: {
            paper: layout.sheet,
            strokes: buildLetterSheetStrokes(reading, seen, roomAtSide),
          },
          flap: { paper: null, strokes: [] },
          drawingBox: layout.drawingBox,
        };
      }
      if (leaving === null) {
        return NOTHING_HELD_UP;
      }
      const slotBox = leaving.gave ? getItemSlotBox(leaving.gave.slot, slots.length, seen) : null;
      return { ...buildLetterPutAway(leaving, { slotBox, seen, roomAtSide }), drawingBox: null };
    });
    this.heldUpPaper.cover(heldUp.sheet.paper ? [heldUp.sheet.paper] : [], camera);
    this.heldUp.show(heldUp.sheet.strokes);
    this.flapPaper.cover(heldUp.flap.paper ? [heldUp.flap.paper] : [], camera);
    this.flap.show(heldUp.flap.strokes);
    // A layer of its own: the drawing moves, and the writing beside it is not drawn again for it.
    const { drawingBox } = heldUp;
    const readFor = letter?.readFor ?? 0;
    this.letterDrawing.show(
      this.getLetterDrawingStrokes(
        JSON.stringify([
          reading,
          reading && getDrawingStage(reading.recipeDefId, readFor),
          seen,
          roomAtSide,
        ]),
        () => {
          const isDrawn = reading !== null && drawingBox !== null;
          return isDrawn ? buildRecipeDrawingStrokes(reading.recipeDefId, readFor, drawingBox) : [];
        },
      ),
    );

    const prompts = getPromptsFor({
      itemUse: getItemUse(sim),
      wouldMake: getCrafting(sim).canMake,
      useItemKey: ACTION_KEY_NAMES.useItem,
      canSwitchItemUse: canSwitchItemUse(sim),
      couldMakeInstead: getCrafting(sim).couldMakeInstead,
      switchItemUseKey: ACTION_KEY_NAMES.switchItemUse,
      interaction: getInteraction(sim),
      interactKey: ACTION_KEY_NAMES.interact,
      isSeated: getStickMan(sim).action === 'seated',
      flightKeys: FLIGHT_KEY_NAMES,
      flyingHint: getFlyingHint(sim),
    });
    this.prompts.show(
      this.getPromptStrokes(JSON.stringify([prompts, seen]), () =>
        buildPromptStrokes(prompts, seen),
      ),
    );

    const flag = getFlag(sim);
    const finalFlag = isEndScreenShown(flag) ? flag : undefined;
    const endScreen = finalFlag
      ? {
          shareWritten: getEndScreenProgress(finalFlag.upFor),
          playAgainKey: getGame(sim).isPlayAgainOffered ? GAME_KEY_NAMES.playAgain : null,
        }
      : null;
    this.endScreen.show(
      this.getEndScreenStrokes(JSON.stringify([endScreen, seen]), () =>
        endScreen ? buildEndScreenStrokes(endScreen, seen) : [],
      ),
    );

    const edgeAt = this.pageTurn.getTurningPage()?.edgeAt ?? null;
    this.pageEdge.show(
      this.getPageEdgeStrokes(JSON.stringify([edgeAt, seen]), () =>
        edgeAt === null ? [] : buildPageEdgeStrokes(edgeAt, seen),
      ),
    );
  }
}

export const HUD_SCENE = 'hud';

/** The letter in front of the level, held up or on its way, with where its drawing goes. */
interface HeldUp extends LetterPutAwayDrawing {
  /** The square the drawing on a letter that is read is drawn in, or null. */
  readonly drawingBox: Rectangle | null;
}

const NOTHING_HELD_UP: HeldUp = {
  sheet: { paper: null, strokes: [] },
  flap: { paper: null, strokes: [] },
  drawingBox: null,
};
