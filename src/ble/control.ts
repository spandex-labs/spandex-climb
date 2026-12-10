/**
 * Keeps track of whether the trainer has actually taken what it was asked for.
 * A command counts only once the trainer accepts it; until then it is tried again.
 */
import type { TrainerCommand } from '../ride';
import type { CommandOutcome } from './types';

/** Wait before asking again for something the trainer turned down. */
const RETRY_SECONDS = 3;
/** What END falls back to on a trainer that will not take a flat road. */
export const RELEASE_WATTS = 50;

export const FAILED = 'The trainer is not taking commands. Resistance may differ from the target. Trying again.';
export const NO_ERG = 'This trainer does not support ERG: the target is yours to hold.';
export const NO_SIM = 'This trainer does not support slope: the resistance will not follow the road.';

export class TrainerControl {
  /** What to tell the rider while the trainer is not doing as asked; empty when all is well. */
  fault = '';
  /** True from the first command until a release has been accepted. */
  held = false;

  private asked = '';
  private retryIn = 0;
  /** Answers to commands from before the last reset are ignored. */
  private generation = 0;
  private readonly send: (command: TrainerCommand) => Promise<CommandOutcome>;

  constructor(send: (command: TrainerCommand) => Promise<CommandOutcome>) {
    this.send = send;
  }

  /** For a new ride, a new trainer or a restored connection: everything is sent again. */
  reset(): void {
    this.generation++;
    this.asked = '';
    this.retryIn = 0;
    this.fault = '';
  }

  /** Called on every step of a ride with what the trainer should be doing now. */
  want(command: TrainerCommand, dt: number): void {
    if (this.retryIn > 0 && (this.retryIn -= dt) <= 0) this.asked = '';
    const key = JSON.stringify(command);
    if (key === this.asked) return;
    this.asked = key;
    this.held = true;
    const generation = this.generation;
    void this.attempt(command).then((outcome) => {
      if (generation !== this.generation || outcome === 'superseded') return;
      if (outcome === 'applied') {
        this.fault = '';
        this.retryIn = 0;
      } else if (outcome === 'unsupported') {
        this.fault = command.type === 'erg' ? NO_ERG : NO_SIM;
      } else {
        this.fault = FAILED;
        this.retryIn = RETRY_SECONDS;
      }
    });
  }

  /**
   * Lets go of the resistance: a flat road, or failing that a very light target.
   * True when the trainer accepted one, false when it accepted neither, and null
   * when a new ride or trainer took over in the meantime.
   */
  async release(): Promise<boolean | null> {
    this.reset();
    const generation = this.generation;
    const easy: TrainerCommand[] = [{ type: 'sim', grade: 0 }, { type: 'erg', watts: RELEASE_WATTS }];
    for (const command of easy) {
      const outcome = await this.attempt(command);
      if (generation !== this.generation) return null;
      if (outcome === 'applied') {
        this.held = false;
        return true;
      }
    }
    return false;
  }

  private async attempt(command: TrainerCommand): Promise<CommandOutcome> {
    try {
      return await this.send(command);
    } catch {
      return 'failed';
    }
  }
}
