import type {
  AirplaneView,
  Command,
  CraftingView,
  Def,
  EnemyView,
  SpareItemView,
  SpearView,
  FlagView,
  FlyingHint,
  GameView,
  HeldItemView,
  InteractionMeaning,
  ItemSlot,
  LetterPutAwayView,
  ItemUseMeaning,
  LetterView,
  Level,
  MovementTuning,
  NoteView,
  SimHandle,
  SimSnapshot,
  StickManView,
} from '@stickworld/sim';
import {
  canSelectItemSlot,
  canSwitchItemUse,
  getAirplane,
  getCrafting,
  defs,
  getEnemies,
  getFlag,
  getFlyingHint,
  getGame,
  hashSnapshot,
  getInteraction,
  getHeldItem,
  getItemArrivals,
  getItemSlots,
  getItemUse,
  getLetterPutAway,
  getLetters,
  getLevel,
  getMovementTuning,
  getNotes,
  getSpareItems,
  getSpear,
  STICK_MAN_HEIGHT,
  STICK_MAN_WIDTH,
  getStickMan,
} from '@stickworld/sim';
import type Phaser from 'phaser';
import type { FrameRateReading } from './frameRate';
import { getItemSlotBox, type Rectangle } from './hud/itemSlots';
import { MAX_FRAME_SECONDS } from './loop/frameSeconds';
import type { GameLoop } from './loop/GameLoop';
import { getWorldSeenBy } from './render/cameraView';
import type { PageTurn } from './render/pageTurn';
import { PIXELS_PER_METRE } from './render/units';
import { HUD_SCENE } from './scenes/HudScene';
import { LEVEL_SCENE } from './scenes/LevelScene';

/**
 * What dev tooling and end-to-end checks can reach from the page. Dev builds only; listed in
 * AGENTS.md.
 */
export interface GameDebugApi {
  /** The sim being played. A new object after `loadLevel`. */
  readonly sim: SimHandle;
  readonly game: Phaser.Game;
  /** The level being played, as its data file has it. */
  readonly level: Level;
  readonly defs: readonly Def[];
  readonly pixelsPerMetre: number;
  /** The stick man's height in metres, as the sim's tuning has it. */
  readonly stickManHeight: number;
  /**
   * The stick man's width in metres, as the sim's tuning has it: how far the end of a floor line
   * the stick man drops past is kept from the middle of it, half to each side.
   */
  readonly stickManWidth: number;
  /**
   * The most real time one frame may give the sim, in seconds: what a longer frame took beyond it
   * is dropped, not played.
   */
  readonly maxFrameSeconds: number;
  /**
   * The frames a second the game drew over the last window measured (half a second, or more when
   * frames are slow), as the reading in the movement panel's title bar has them before rounding,
   * or null until the first window was measured.
   */
  getFramesPerSecond(): number | null;
  takeSnapshot(): SimSnapshot;
  hash(): string;
  /** The level camera right now, or undefined until the level scene runs. */
  getCamera(): CameraView | undefined;
  /**
   * The part of the level the level camera shows right now, in metres, or undefined until the level
   * scene runs.
   */
  getLevelInView(): MetresInView | undefined;
  /**
   * The HUD camera right now, or undefined until the HUD scene runs: its zoom does not follow the
   * level camera's.
   */
  getHudCamera(): CameraView | undefined;
  /**
   * Where the right edge of the sheet being turned away is, as a share of the view's width from its
   * left side, or null when no page is being turned.
   */
  getPageTurn(): { edgeAt: number } | null;
  /** The notes on the level's sheet as the sim has them right now. */
  getNotes(): NoteView[];
  /**
   * How the game ends, as the sim has it right now: whether it is over, and whether playing again
   * is offered.
   */
  getEnding(): GameView;
  /**
   * The stick man as the sim has it right now: where the stick man's feet are (metres) and what it
   * is doing.
   */
  getStickMan(): StickManView;
  /** The level's flag as the sim has it right now, or undefined when the level has none. */
  getFlag(): FlagView | undefined;
  /**
   * Every item slot as the sim has it, with where the HUD draws its box on the page, in CSS pixels,
   * and how long ago the item it holds was given into it (`getItemArrivals`), or null. Empty until
   * the HUD scene runs.
   */
  getItemSlots(): ShownItemSlot[];
  /**
   * The item in the stick man's hand and the slot it is from, and whether the slots are put away,
   * as the sim has it.
   */
  getHeldItem(): HeldItemView;
  /** The level's letters that are there as the sim has them right now, from left to right. */
  getLetters(): LetterView[];
  /**
   * The letter the stick man last put away since the level started, as the sim has it: how long
   * ago, and what it became in which slot. Undefined when it has put none away.
   */
  getLetterPutAway(): LetterPutAwayView | undefined;
  /**
   * The items a letter gave that are there again for the stick man who has read it, as the sim has
   * them right now: lying where the letter was, or fallen from the sky.
   */
  getSpareItems(): SpareItemView[];
  /**
   * What the stick man knows how to make as the sim has it right now: the recipes the stick man
   * knows, and the one using the held item would make.
   */
  getCrafting(): CraftingView;
  /** The airplane in the world as the sim has it right now, or undefined while there is none. */
  getAirplane(): AirplaneView | undefined;
  /**
   * Every enemy of the level as the sim has it right now: where it is, what it is doing and how far
   * along, and where its club is.
   */
  getEnemies(): EnemyView[];
  /**
   * The spear in the stick man's hand as the sim has it right now: whether it is ready, thrusting
   * or being drawn back, how far along, and where its point is. Undefined while the stick man
   * holds something else or nothing.
   */
  getSpear(): SpearView | undefined;
  /**
   * What the stick man has still to be told about flying the airplane the stick man has, as the sim
   * has it right now, or null.
   */
  getFlyingHint(): FlyingHint | null;
  /**
   * How the stick man walks, jumps and falls right now, as the sim has it: what the movement panel
   * shows and changes.
   */
  getMovementTuning(): MovementTuning;
  /** What using the held item would do right now, or null. */
  getItemUse(): ItemUseMeaning | null;
  /** True while switching the use of the held item would do something right now. */
  canSwitchItemUse(): boolean;
  /** What interacting with the world would do right now, or null. */
  getInteraction(): InteractionMeaning | null;
  /** Queues a command for the next earned tick, through the same path as keyboard input. */
  queueCommand(command: Command): void;
  /** Plays level `level` from its start. */
  loadLevel(level: number): void;
  /**
   * Plays on from `snapshot` (one `takeSnapshot()` gave, as it was or changed): how a check starts
   * with what a stick man that came through earlier levels knows and holds.
   */
  loadSnapshot(snapshot: SimSnapshot): void;
}

/**
 * The camera as a check needs it: zoom, where it looks, and how big the view is in screen pixels.
 */
export interface CameraView {
  readonly zoom: number;
  readonly scrollX: number;
  readonly scrollY: number;
  readonly width: number;
  readonly height: number;
}

/** A part of the level, in metres: y points down, as in the sim. */
export interface MetresInView {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/**
 * An item slot with the rectangle of the page its box is drawn in, in CSS pixels, and whether its
 * key would do something right now (`canSelectItemSlot`), which is when the HUD shows that key.
 */
export interface ShownItemSlot extends ItemSlot {
  readonly onPage: Rectangle;
  readonly isKeyShown: boolean;
  /** Seconds since the item it holds was given into it, or null for a slot given nothing. */
  readonly arrivedFor: number | null;
}

declare global {
  interface Window {
    __game?: GameDebugApi;
  }
}

export function exposeDebugApi(sources: {
  loop: GameLoop;
  game: Phaser.Game;
  pageTurn: PageTurn;
  frameRate: FrameRateReading;
}): void {
  const getCameraOf = (scene: string): CameraView | undefined => {
    if (!sources.game.scene.isActive(scene)) {
      return undefined;
    }
    const { zoom, scrollX, scrollY, width, height } =
      sources.game.scene.getScene(scene).cameras.main;
    return { zoom, scrollX, scrollY, width, height };
  };
  window.__game = {
    get sim() {
      return sources.loop.sim;
    },
    game: sources.game,
    get level() {
      return getLevel(sources.loop.sim);
    },
    defs,
    pixelsPerMetre: PIXELS_PER_METRE,
    stickManHeight: STICK_MAN_HEIGHT,
    stickManWidth: STICK_MAN_WIDTH,
    maxFrameSeconds: MAX_FRAME_SECONDS,
    getFramesPerSecond: () => sources.frameRate.getFramesPerSecond(),
    takeSnapshot: () => sources.loop.sim.takeSnapshot(),
    hash: () => hashSnapshot(sources.loop.sim.takeSnapshot()),
    getCamera: () => getCameraOf(LEVEL_SCENE),
    getLevelInView: () => {
      if (!sources.game.scene.isActive(LEVEL_SCENE)) {
        return undefined;
      }
      const seen = getWorldSeenBy(sources.game.scene.getScene(LEVEL_SCENE).cameras.main);
      return {
        left: seen.x / PIXELS_PER_METRE,
        right: (seen.x + seen.width) / PIXELS_PER_METRE,
        top: seen.y / PIXELS_PER_METRE,
        bottom: (seen.y + seen.height) / PIXELS_PER_METRE,
      };
    },
    getHudCamera: () => getCameraOf(HUD_SCENE),
    getPageTurn: () => {
      const turning = sources.pageTurn.getTurningPage();
      return turning ? { edgeAt: turning.edgeAt } : null;
    },
    getNotes: () => getNotes(sources.loop.sim),
    getEnding: () => getGame(sources.loop.sim),
    getStickMan: () => getStickMan(sources.loop.sim),
    getFlag: () => getFlag(sources.loop.sim),
    getItemSlots: () => {
      if (!sources.game.scene.isActive(HUD_SCENE)) {
        return [];
      }
      const seen = getWorldSeenBy(sources.game.scene.getScene(HUD_SCENE).cameras.main);
      // World pixels to canvas pixels by the camera's zoom, canvas pixels to CSS pixels by the
      // game's.
      const cssPixelsPerWorldPixel = seen.zoom * sources.game.scale.zoom;
      const itemSlots = getItemSlots(sources.loop.sim);
      const arrivals = getItemArrivals(sources.loop.sim);
      return itemSlots.map((itemSlot) => {
        const box = getItemSlotBox(itemSlot.slot, itemSlots.length, seen);
        return {
          ...itemSlot,
          isKeyShown: canSelectItemSlot(sources.loop.sim, itemSlot.slot),
          arrivedFor:
            arrivals.find((arrival) => arrival.slot === itemSlot.slot)?.arrivedFor ?? null,
          onPage: {
            x: (box.x - seen.x) * cssPixelsPerWorldPixel,
            y: (box.y - seen.y) * cssPixelsPerWorldPixel,
            width: box.width * cssPixelsPerWorldPixel,
            height: box.height * cssPixelsPerWorldPixel,
          },
        };
      });
    },
    getHeldItem: () => getHeldItem(sources.loop.sim),
    getLetters: () => getLetters(sources.loop.sim),
    getLetterPutAway: () => getLetterPutAway(sources.loop.sim),
    getSpareItems: () => getSpareItems(sources.loop.sim),
    getCrafting: () => getCrafting(sources.loop.sim),
    getAirplane: () => getAirplane(sources.loop.sim),
    getEnemies: () => getEnemies(sources.loop.sim),
    getSpear: () => getSpear(sources.loop.sim),
    getFlyingHint: () => getFlyingHint(sources.loop.sim),
    getMovementTuning: () => getMovementTuning(sources.loop.sim),
    getItemUse: () => getItemUse(sources.loop.sim),
    canSwitchItemUse: () => canSwitchItemUse(sources.loop.sim),
    getInteraction: () => getInteraction(sources.loop.sim),
    queueCommand: (command) => sources.loop.queueCommand(command),
    loadLevel: (level) => sources.loop.playLevel(level),
    loadSnapshot: (snapshot) => sources.loop.playSnapshot(snapshot),
  };
}
