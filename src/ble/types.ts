export interface Reading {
  power: number | null;
  cadence: number | null;
  heartRate: number | null;
  /** Speed of the trainer's wheel in m/s, when it reports one. */
  wheelSpeed?: number;
}

export type LinkState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface StatusEvent {
  state: LinkState;
  message: string;
}

/**
 * What became of a resistance command. 'superseded': a newer one took its place
 * before the trainer had answered.
 */
export type CommandOutcome = 'applied' | 'superseded' | 'failed' | 'unsupported';

export interface Trainer {
  readonly kind: 'mock' | 'ftms' | 'cps';
  readonly name: string;
  /** True when ERG target power and slope simulation can be written. */
  readonly canControl: boolean;
  readonly state: LinkState;
  onStatus: ((e: StatusEvent) => void) | null;
  connect(): Promise<void>;
  disconnect(): void;
  setTargetPower(watts: number): Promise<CommandOutcome>;
  /**
   * Slope simulation: gradient in percent plus rolling resistance. `expectedWatts`
   * is what Hard mode hopes that slope asks for; only the mock trainer uses it.
   */
  setSimulation(gradePercent: number, crr: number, massKg?: number, expectedWatts?: number): Promise<CommandOutcome>;
  read(): Reading;
  /** Raw data counters for troubleshooting, one line each. */
  diagnostics?(): string;
  /** Advances simulated devices; real hardware ignores it. */
  update(dt: number): void;
}
