import {
  canSwitchItemUse,
  getCrafting,
  getFlag,
  getFlyingHint,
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
  isArrivalShown,
  type ShownArrival,
} from '../hud/itemSlots';
import { getDrawingStage } from '../hud/letterDrawing';
import { PUT_AWAY, buildLetterPutAwayStrokes, isLetterLeaving } from '../hud/letterPutAway';
import { buildPageEdgeStrokes } from '../hud/pageEdge';
import { buildLetterDrawingStrokes, buildLetterSheetStrokes } from '../hud/panels';
import { getPromptsFor, buildPromptStrokes } from '../hud/prompts';
import { getEndScreenProgress, isEndScreenShown, buildEndScreenStrokes } from '../hud/theEnd';
import { keepUntilChanged } from '../hud/unchanged';
import { ACTION_KEY_NAMES } from '../input/actionKeys';
import { GAME_KEY_NAMES } from '../input/gameKeys';
import { FLIGHT_KEY_NAMES } from '../input/playerKeys';
import type { GameLoop } from '../loop/GameLoop';
import { getWorldSeenBy } from '../render/cameraView';
import { getZoomAtRest } from '../render/levelCamera';
import type { PageTurn } from '../render/pageTurn';
import { createStrokeLayer, type Stroke, type StrokeLayer } from '../render/strokes';
import { runEveryFrameAfterLevel } from './afterTheLevel';

/**
 * What is shown over the sheet of paper and does not move with it: the item
 * slots, the letter the stick man reads and the one it has just put away, on its way to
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
  private heldUp!: StrokeLayer;
  private letterDrawing!: StrokeLayer;
  private prompts!: StrokeLayer;
  private endScreen!: StrokeLayer;
  private pageEdge!: StrokeLayer;
  private readonly getItemSlotStrokes = keepUntilChanged<Stroke[]>();
  private readonly getHeldUpStrokes = keepUntilChanged<Stroke[]>();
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
    this.heldUp = createStrokeLayer(this);
    this.letterDrawing = createStrokeLayer(this);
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
    const putAway = getLetterPutAway(sim);
    const isPutAwayShown = putAway !== undefined && isLetterLeaving(putAway.putAwayFor);
    const leavingLetter = isPutAwayShown ? putAway : null;
    // What a letter became flies to its slot and lands there later than the sim gave it; anything
    // else is in its slot the moment the sim has it there.
    const arrivals: ShownArrival[] = getItemArrivals(sim)
      .map((arrival) => {
        const isLetterArrival =
          putAway?.gave?.slot === arrival.slot &&
          Math.abs(putAway.putAwayFor - arrival.arrivedFor) < sim.dt / 2;
        return {
          slot: arrival.slot,
          landedFor: arrival.arrivedFor - (isLetterArrival ? PUT_AWAY.seconds : 0),
        };
      })
      .filter((arrival) => isArrivalShown(arrival.landedFor));
    this.itemSlots.show(
      this.getItemSlotStrokes(JSON.stringify([slots, arrivals, seen]), () =>
        buildItemSlotStrokes(slots, seen, arrivals),
      ),
    );

    const letter = getLetters(sim).find((candidate) => candidate.isBeingRead);
    const reading = letter ? { words: letter.words, recipeDefId: letter.recipeDefId } : null;
    const leaving = leavingLetter
      ? {
          letter: { words: leavingLetter.words, recipeDefId: leavingLetter.recipeDefId },
          putAwayFor: leavingLetter.putAwayFor,
          gave: leavingLetter.gave
            ? {
                itemDefId: leavingLetter.gave.itemDefId,
                slotBox: getItemSlotBox(leavingLetter.gave.slot, seen),
              }
            : null,
        }
      : null;
    this.heldUp.show(
      this.getHeldUpStrokes(JSON.stringify([reading, leaving, seen]), () => {
        if (reading !== null) {
          return buildLetterSheetStrokes(reading, seen);
        }
        return leaving === null ? [] : buildLetterPutAwayStrokes(leaving, seen);
      }),
    );
    // A layer of its own: the drawing moves, and the writing beside it is not drawn again for it.
    const readFor = letter?.readFor ?? 0;
    this.letterDrawing.show(
      this.getLetterDrawingStrokes(
        JSON.stringify([reading, reading && getDrawingStage(readFor), seen]),
        () => (reading === null ? [] : buildLetterDrawingStrokes(reading, readFor, seen)),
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
