/** One ride in progress: countdown, workout position, physics and recording. */
import type { Reading } from './ble/types';
import { DEFAULT_WHEEL_SPEED, gradeForPower } from './game/resistance';
import { DEFAULT_PHYSICS, stepSpeed, type PhysicsParams } from './game/physics';
import { CadenceSmoother } from './workout/cadence';
import { Cheerleader } from './workout/cheers';
import { HrGuard } from './workout/heart';
import { WorkoutEngine } from './workout/engine';
import { climbAltitude, climbGrade, type Climb } from './workout/climbs';
import { summarize } from './workout/metrics';
import { FailureDetector, isTestKind, rampFtp, TESTS, type FtpResult, type TestKind } from './workout/rampTest';
import { Scorer, type Control } from './workout/scoring';
import { buildTimeline } from './workout/segments';
import type { Ride, Sample, Workout } from './workout/types';

export type RideMode = 'workout' | 'free' | 'climb' | TestKind;
export type RidePhase = 'countdown' | 'riding' | 'paused' | 'finished';
export type EndReason = 'complete' | 'stopped' | 'failed';

export type TrainerCommand =
  | { type: 'erg'; watts: number }
  | { type: 'sim'; grade: number; expected?: number };

export interface RideConfig {
  workout: Workout;
  mode: RideMode;
  ftp: number;
  mass: number;
  crr: number;
  /** Real climb to ride: its gradients drive the trainer and it ends at the summit. */
  climb?: Climb;
  /** Share of the climb's gradient sent to the trainer, 0..1. Speed always uses the real one. */
  difficulty?: number;
  /** Who holds the power in a workout: the trainer (ERG) or the rider. */
  control?: Control;
  /** Seconds over which ERG eases into a new target. */
  smoothing?: number;
  /** Hard mode resistance, percent. */
  calibration?: number;
  /** Default cadence window for ERG scoring. */
  cadenceWindow?: [number, number];
  now?: () => number;
  /** The road in the picture, for rides where the trainer holds the watts: percent at a distance. */
  scenicGrade?: (distance: number) => number;
  /** Height of that road where it starts, metres. */
  scenicStart?: number;
  /** Heart rate at which the protection steps in; absent when it is off. */
  hrLimit?: number;
}

/** Percent per press of the flex buttons. There is no upper end: that is the rider's call. */
export const FLEX_STEP = 5;
const FLEX_FLOOR = -90;
export const NO_SIGNAL = 'NO POWER SIGNAL';
export const SIGNAL_BACK = 'SIGNAL BACK: PRESS SPACE';
/** A change of target bigger than this share of FTP is a new effort, not a ramp. */
const JUMP = 0.03;

export class RideSession {
  phase: RidePhase = 'countdown';
  countdown = 3;
  readonly engine: WorkoutEngine;
  readonly config: RideConfig;
  /** Moving time, seconds. */
  elapsed = 0;
  distance = 0;
  speed = 0;
  /** Manual adjustment of every target, percent. */
  flex = 0;
  /** Time on target; null for tests, free rides and climbs. */
  readonly scorer: Scorer | null;
  /** Free-ride gradient, percent. */
  slope = 0;
  pauseReason = '';
  endReason: EndReason | null = null;
  readonly samples: Sample[] = [];
  readonly failure = new FailureDetector();
  /** Power over the last 3 seconds, for the HUD and rider posture. */
  smoothPower = 0;
  reading: Reading = { power: null, cadence: null, heartRate: null };
  readonly cheers = new Cheerleader();
  readonly guard: HrGuard | null;
  private readonly cadenceSmoother = new CadenceSmoother();
  /** Height reached by following the road shown, metres. */
  private height: number;

  private readonly physics: PhysicsParams;
  private startTime: number;
  private pausedFor = 0;
  /** Paused because the power readings stopped. */
  private lostSignal = false;
  private bucket = { power: 0, cadence: 0, n: 0 };
  /** The last target seen, to spot jumps; what ERG is easing from; and for how long. */
  private lastTarget: number | null = null;
  private easeFrom = 0;
  private sinceJump = 1e9;
  private wheel = DEFAULT_WHEEL_SPEED;
  private hard: { watts: number; grade: number } | null = null;

  constructor(config: RideConfig) {
    this.config = config;
    this.engine = new WorkoutEngine(buildTimeline(config.workout));
    this.physics = { ...DEFAULT_PHYSICS, mass: config.mass, crr: config.crr };
    this.startTime = (config.now ?? Date.now)();
    this.scorer =
      config.mode === 'workout'
        ? new Scorer({ control: config.control ?? 'erg', window: config.cadenceWindow ?? [85, 95] })
        : null;
    this.height = config.scenicStart ?? 0;
    this.guard = config.hrLimit ? new HrGuard(config.hrLimit) : null;
    this.lastTarget = this.targetWatts();
  }

  /** Cadence as shown: the last ten seconds, evened out. */
  get cadence(): number | null {
    return this.cadenceSmoother.value;
  }

  /** Share of the effort left by the heart-rate protection. Tests are warned, never eased. */
  get easing(): number {
    return this.guard && !this.isTest ? this.guard.factor : 1;
  }

  /** True when the rider, not the trainer, has to hold the watts. */
  get holdsPower(): boolean {
    return this.config.control === 'hard' && !this.isTest && !this.config.climb;
  }

  /** The target has just changed. */
  get settling(): boolean {
    return this.sinceJump < Math.max(this.config.smoothing ?? 0, this.holdsPower ? 6 : 3);
  }

  get isTest(): boolean {
    return isTestKind(this.config.mode);
  }

  /** ERG target in watts, or null when riding on slope. */
  targetWatts(): number | null {
    const fraction = this.engine.targetFraction();
    if (fraction === null) return null;
    return this.flexed(fraction);
  }

  /** A share of FTP in watts, flex included. */
  flexed(fraction: number): number {
    return Math.max(0, Math.round(fraction * this.config.ftp * (1 + this.flex / 100) * this.easing));
  }

  /** Gradient of the road under the wheels, percent: what is shown, and what speed is worked out from. */
  roadGrade(): number {
    if (this.config.climb) return climbGrade(this.config.climb, this.distance);
    if (this.engine.targetFraction() === null) return this.slope;
    return this.config.scenicGrade?.(this.distance) ?? 0;
  }

  /** What ERG asks for right now: the target, eased in after a jump. */
  private ergWatts(target: number): number {
    const seconds = this.config.mode === 'ramp' ? 0 : (this.config.smoothing ?? 0);
    if (!seconds || this.sinceJump >= seconds) return target;
    return Math.round(this.easeFrom + (target - this.easeFrom) * (this.sinceJump / seconds));
  }

  command(): TrainerCommand {
    const watts = this.targetWatts();
    if (watts !== null && this.holdsPower) {
      // The slope is set once per target, then the rider is on their own.
      if (!this.hard || Math.abs(this.hard.watts - watts) >= 4) {
        const { mass, crr, calibration } = this.config;
        this.hard = { watts, grade: gradeForPower(watts, this.wheel, mass, crr, calibration) };
      }
      return { type: 'sim', grade: this.hard.grade, expected: this.hard.watts };
    }
    if (watts !== null) return { type: 'erg', watts: this.ergWatts(watts) };
    const ease = (grade: number) => (grade > 0 ? grade * this.easing : grade);
    if (!this.config.climb) return { type: 'sim', grade: ease(this.slope) };
    // Steps of 0.2 % keep the number of Bluetooth writes sensible.
    const grade = Math.round(ease(this.roadGrade() * (this.config.difficulty ?? 1)) * 5) / 5;
    return { type: 'sim', grade };
  }

  update(dt: number, reading: Reading): void {
    this.reading = reading;
    const power = reading.power ?? 0;
    this.smoothPower += (power - this.smoothPower) * Math.min(1, dt / 1.2);
    // The wheel speed the rider tends to use, for Hard mode.
    if ((reading.wheelSpeed ?? 0) > 3) this.wheel += (reading.wheelSpeed! - this.wheel) * Math.min(1, dt / 15);
    this.cadenceSmoother.update(dt, reading.cadence);
    if (this.phase !== 'paused') this.guard?.update(dt, reading.heartRate);

    if (this.phase === 'countdown') {
      this.countdown -= dt;
      if (this.countdown <= 1e-6) {
        this.countdown = 0;
        this.phase = 'riding';
        this.startTime = (this.config.now ?? Date.now)();
      }
      return;
    }
    if (this.phase === 'paused') {
      this.pausedFor += dt;
      if (this.lostSignal) this.pauseReason = reading.power === null ? NO_SIGNAL : SIGNAL_BACK;
      return;
    }
    if (this.phase !== 'riding') return;
    // No reading is not the same as not pedalling: stop rather than record zeros.
    if (reading.power === null) {
      this.pause(NO_SIGNAL);
      this.lostSignal = true;
      return;
    }

    this.physics.grade = this.roadGrade() / 100;
    this.speed = stepSpeed(this.speed, power, this.physics, dt);
    this.distance += this.speed * dt;
    this.height += this.physics.grade * this.speed * dt;
    const summit = this.config.climb?.length;
    if (summit !== undefined && this.distance > summit) this.distance = summit;

    this.bucket.power += power;
    this.bucket.cadence += reading.cadence ?? 0;
    this.bucket.n++;

    const segment = this.engine.index;
    const before = Math.floor(this.elapsed + 1e-6);
    this.elapsed += dt;
    this.engine.advance(dt);
    if (Math.floor(this.elapsed + 1e-6) > before) this.record(segment);
    this.follow(dt);
    this.encourage(dt);

    if (this.config.mode === 'ramp' && this.failure.update(power, this.targetWatts() ?? 0, dt)) {
      this.finish('failed');
    } else if (this.engine.done || (summit !== undefined && this.distance >= summit)) {
      // The last, partial second still belongs in the recording.
      if (this.bucket.n) this.record(segment);
      this.finish('complete');
    }
  }

  private encourage(dt: number): void {
    // Nobody is urged on while their heart is at its limit.
    if (this.guard?.state === 'over') {
      this.cheers.cheer = null;
      return;
    }
    const openEnded = this.config.mode === 'free' || !!this.config.climb;
    this.cheers.update(dt, {
      target: this.engine.targetFraction(),
      power: this.smoothPower / this.config.ftp,
      segment: this.engine.index,
      remaining: openEnded || this.config.mode === 'ramp' ? null : this.engine.remaining,
    });
  }

  /** Notices when the target jumps, so ERG can ease into it. */
  private follow(dt: number): void {
    const target = this.targetWatts();
    if (target !== null && this.lastTarget !== null && Math.abs(target - this.lastTarget) > this.config.ftp * JUMP) {
      this.easeFrom = this.ergWatts(this.lastTarget);
      this.sinceJump = 0;
    } else this.sinceJump += dt;
    this.lastTarget = target;
  }

  private record(segment: number): void {
    const { power, cadence, n } = this.bucket;
    this.bucket = { power: 0, cadence: 0, n: 0 };
    const t = Math.floor(this.elapsed + 1e-6);
    this.scorer?.second({
      power: Math.round(power / n),
      // Judged on the same evened-out figure the rider sees.
      cadence: this.cadence ?? 0,
      target: this.engine.timeline.segments[segment].from === null ? null : this.targetWatts(),
      segment: this.engine.timeline.segments[segment],
      segmentIndex: segment,
      settling: this.settling,
    });
    this.samples.push({
      t,
      time: Math.round(this.startTime + (t + this.pausedFor) * 1000),
      power: Math.round(power / n),
      cadence: Math.round(cadence / n),
      heartRate: this.reading.heartRate,
      speed: this.speed,
      distance: this.distance,
      target: this.targetWatts(),
      segment,
      // Height goes with the road wherever there is one to climb, whoever holds the watts.
      ...(this.config.climb ? { altitude: climbAltitude(this.config.climb, this.distance) }
        : this.config.scenicGrade || this.config.mode === 'free' ? { altitude: this.height } : {}),
    });
  }

  pause(reason = ''): void {
    if (this.phase === 'riding' || this.phase === 'countdown') {
      this.pauseReason = reason;
      this.phase = 'paused';
      this.speed = 0;
    }
  }

  resume(): void {
    if (this.phase !== 'paused') return;
    this.pauseReason = '';
    this.lostSignal = false;
    if (this.countdown > 0) {
      this.countdown = 3;
      this.phase = 'countdown';
    } else this.phase = 'riding';
  }

  togglePause(): void {
    if (this.phase === 'paused') this.resume();
    else this.pause();
  }

  get canSkip(): boolean {
    if (this.config.mode === 'ramp' || this.config.mode === 'free' || this.config.mode === 'climb') return false;
    return !(isTestKind(this.config.mode) && TESTS[this.config.mode].efforts.includes(this.engine.index));
  }

  skip(): void {
    if (this.phase !== 'riding' || !this.canSkip) return;
    this.engine.skip();
    this.scorer?.close();
    this.follow(0);
    if (this.engine.done) this.finish('complete');
  }

  adjustFlex(steps: number): void {
    // Tests need the prescribed power, so no manual change there.
    if (this.isTest || this.targetWatts() === null) return;
    this.flex = Math.max(FLEX_FLOOR, this.flex + steps * FLEX_STEP);
    // The rider asked for this change, so it needs no easing in.
    this.lastTarget = this.targetWatts();
  }

  setSlope(percent: number): void {
    if (this.config.climb) return;
    this.slope = Math.max(-10, Math.min(15, percent));
  }

  finish(reason: EndReason): void {
    if (this.phase === 'finished') return;
    this.phase = 'finished';
    this.endReason = reason;
    this.scorer?.close();
  }

  ftpResult(): FtpResult | null {
    if (this.config.mode === 'ramp') return rampFtp(this.samples.map((s) => s.power));
    return isTestKind(this.config.mode) ? TESTS[this.config.mode].result(this.samples) : null;
  }

  toRide(): Ride {
    return {
      id: `ride-${this.startTime}`,
      startTime: this.startTime,
      name: this.config.workout.name,
      ftp: this.config.ftp,
      samples: this.samples,
      summary: summarize(this.samples, this.config.ftp),
      workoutId: this.config.workout.id,
      ...(this.scorer?.scoredSeconds ? { score: this.scorer.result() } : {}),
    };
  }
}
