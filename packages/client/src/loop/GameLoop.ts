import {
  createSim,
  restoreSim,
  type Command,
  type SimHandle,
  type SimSnapshot,
} from '@stickworld/sim';
import { MAX_FRAME_SECONDS } from './frameSeconds';
import { takeWholeTicks } from './takeWholeTicks';

/**
 * Runs the sim in step with real time, and is the only code that steps it.
 *
 * Every frame the scene calls `advanceBy` with the real time that passed. The loop runs as many
 * ticks as that time adds up to and keeps the rest for the next frame. Commands queued between
 * frames are given to the next tick that runs.
 *
 * It also notices when a tick was the last one of a sheet, so that the view can turn the page:
 * see `takeFinishedLevel`.
 */
export class GameLoop {
  /** Real time, in seconds, that has not added up to a whole tick yet. */
  private leftover = 0;
  /** The commands queued since the last tick ran. */
  private pendingCommands: Command[] = [];
  /** What `takeFinishedLevel` gives next. */
  private finishedLevel: SimHandle | undefined;

  /**
   * `current` is the sim to play. `isGameOver` answers whether the game a sim plays has ended; the
   * app passes `getGame(sim).isOver`. The loop asks it before and after every tick to notice a
   * game that was started over (`runOneTick`). A test that does not end a game leaves it out.
   */
  constructor(
    private current: SimHandle,
    private readonly isGameOver: (sim: SimHandle) => boolean = () => false,
  ) {}

  /** The sim being played. `playLevel` and `playSnapshot` replace it with another object. */
  get sim(): SimHandle {
    return this.current;
  }

  /**
   * Runs the ticks that `deltaSeconds` of real time adds up to, with what was left of the frames
   * before, and returns how many ran. `MAX_FRAME_SECONDS` caps the time one call counts for.
   */
  advanceBy(deltaSeconds: number): number {
    const { ticks, leftover } = takeWholeTicks({
      leftover: this.leftover,
      deltaSeconds,
      dt: this.current.dt,
      maxFrameSeconds: MAX_FRAME_SECONDS,
    });
    this.leftover = leftover;
    for (let tick = 0; tick < ticks; tick += 1) {
      this.runOneTick();
    }
    return ticks;
  }

  /**
   * The sheet that play has just left, as it was on its last tick, or undefined when none was left
   * since the last call. Asking takes it: the next call gives undefined.
   *
   * A sheet is left when the sim moves on to another level, and when the game is started over.
   * It is not left when the stick man dies and the level starts again.
   *
   * What comes back is a separate sim, a copy that nothing steps. The view draws it sliding away
   * over the level now being played (`render/pageTurn.ts`).
   */
  takeFinishedLevel(): SimHandle | undefined {
    const finishedLevel = this.finishedLevel;
    this.finishedLevel = undefined;
    return finishedLevel;
  }

  /** Holds `command` for the next earned tick. */
  queueCommand(command: Command): void {
    this.pendingCommands.push(command);
  }

  /**
   * Throws the current sim away and plays level `level` from its start, with the same seed. Dev
   * tooling only: in play, the sim moves between levels itself.
   */
  playLevel(level: number): void {
    this.current = createSim({ level, seed: this.current.seed });
    this.pendingCommands = [];
    this.leftover = 0;
    this.finishedLevel = undefined;
  }

  /**
   * Throws the current sim away and plays on from `snapshot`, as the sim it was taken from would
   * have. Dev tooling only: how a check starts in the middle of a game, with what a stick man
   * that came through earlier levels knows and holds.
   */
  playSnapshot(snapshot: SimSnapshot): void {
    this.current = restoreSim(snapshot);
    this.pendingCommands = [];
    this.leftover = 0;
    this.finishedLevel = undefined;
  }

  /**
   * Steps the sim once with the queued commands, and keeps a copy of the sheet as it was before
   * the tick when the tick left that sheet.
   */
  private runOneTick(): void {
    // The sim changes level, or starts the game over, inside one `step`. Only after the step is it
    // known that the state before it was the last of a sheet, so that state is saved before every
    // tick. A snapshot is a few hundred bytes.
    const levelBefore = this.current.level;
    const wasGameOver = this.isGameOver(this.current);
    const snapshotBefore = this.current.takeSnapshot();

    this.current.step(this.pendingCommands);
    this.pendingCommands = [];

    const hasChangedLevel = this.current.level !== levelBefore;
    // A game started over may start on the level it ended on, so the level's id does not show it.
    // What shows it: the game was over before the tick and is not over after it.
    const hasStartedOver = wasGameOver && !this.isGameOver(this.current);
    // A death changes neither, so it leaves no sheet.
    const hasLeftSheet = hasChangedLevel || hasStartedOver;
    if (hasLeftSheet) {
      this.finishedLevel = restoreSim(snapshotBefore);
    }
  }
}
