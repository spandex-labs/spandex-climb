/** A simulated trainer so the whole app works without hardware. */
import type { CommandOutcome, LinkState, Reading, StatusEvent, Trainer } from './types';

export class MockTrainer implements Trainer {
  readonly kind = 'mock';
  readonly name = 'Mock trainer';
  readonly canControl = true;
  state: LinkState = 'disconnected';
  onStatus: ((e: StatusEvent) => void) | null = null;

  /** In ERG mode the rider delivers this fraction of the target. */
  effort = 1;
  /** Power produced in slope mode, watts. */
  freeWatts = 150;
  cadenceSetting = 88;
  pedalling = true;
  heartRateOn = true;

  private mode: 'erg' | 'sim' = 'sim';
  private target = 150;
  private grade = 0;
  private expected: number | null = null;
  private power = 0;
  private cadence = 0;
  private heartRate = 70;
  private noise = 0;
  private noiseTimer = 0;
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  async connect(): Promise<void> {
    this.state = 'connected';
    this.onStatus?.({ state: this.state, message: 'Mock trainer ready' });
  }

  disconnect(): void {
    this.state = 'disconnected';
    this.onStatus?.({ state: this.state, message: 'Mock trainer disconnected' });
  }

  async setTargetPower(watts: number): Promise<CommandOutcome> {
    this.mode = 'erg';
    this.target = watts;
    return 'applied';
  }

  async setSimulation(gradePercent: number, _crr?: number, _massKg?: number, expectedWatts?: number): Promise<CommandOutcome> {
    this.mode = 'sim';
    this.grade = gradePercent;
    this.expected = expectedWatts ?? null;
    return 'applied';
  }

  update(dt: number): void {
    this.noiseTimer -= dt;
    if (this.noiseTimer <= 0) {
      this.noiseTimer = 0.5;
      this.noise = this.random() - 0.5;
    }
    const goal = !this.pedalling
      ? 0
      : this.mode === 'erg'
        ? this.target * this.effort
        : this.expected !== null
          // Hard mode: the simulated rider aims for the target, W/S push over or under it.
          ? this.expected * this.effort
          : Math.max(0, this.freeWatts + this.grade * 8);
    this.power += (goal - this.power) * Math.min(1, dt * 1.5);
    const cadenceGoal = this.pedalling ? this.cadenceSetting : 0;
    this.cadence += (cadenceGoal - this.cadence) * Math.min(1, dt * 2.5);
    const hrGoal = 65 + Math.min(1.4, this.power / 260) * 100;
    this.heartRate += (hrGoal - this.heartRate) * Math.min(1, dt / 20);
  }

  read(): Reading {
    if (this.state !== 'connected') return { power: null, cadence: null, heartRate: null };
    const live = this.power > 3;
    return {
      power: live ? Math.max(0, Math.round(this.power * (1 + this.noise * 0.05))) : 0,
      cadence: this.cadence > 3 ? Math.round(this.cadence + this.noise * 3) : 0,
      heartRate: this.heartRateOn ? Math.round(this.heartRate) : null,
    };
  }

  /** Keyboard control. Returns true when the key was used. */
  handleKey(code: string): boolean {
    switch (code) {
      case 'KeyW': this.effort = Math.min(2, this.effort + 0.05); this.freeWatts += 10; break;
      case 'KeyS': this.effort = Math.max(0, this.effort - 0.05); this.freeWatts = Math.max(0, this.freeWatts - 10); break;
      case 'KeyD': this.cadenceSetting = Math.min(140, this.cadenceSetting + 5); break;
      case 'KeyA': this.cadenceSetting = Math.max(30, this.cadenceSetting - 5); break;
      case 'KeyX': this.pedalling = !this.pedalling; break;
      case 'KeyH': this.heartRateOn = !this.heartRateOn; break;
      default: return false;
    }
    return true;
  }
}
