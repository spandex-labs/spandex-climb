import { segmentFraction, type Segment, type TimedMessage, type Timeline } from './segments';

/** Tracks the position inside a workout timeline. */
export class WorkoutEngine {
  /** Seconds into the workout. Differs from ride time once intervals are skipped. */
  position = 0;
  index = 0;
  readonly timeline: Timeline;

  constructor(timeline: Timeline) {
    this.timeline = timeline;
  }

  get done(): boolean {
    return this.position >= this.timeline.total - 1e-6;
  }

  get current(): Segment {
    return this.timeline.segments[this.index];
  }

  get next(): Segment | null {
    return this.timeline.segments[this.index + 1] ?? null;
  }

  /** Seconds left in the current segment. */
  get remaining(): number {
    return Math.max(0, this.current.start + this.current.duration - this.position);
  }

  advance(dt: number): void {
    this.position = Math.min(this.timeline.total, this.position + dt);
    this.sync();
  }

  skip(): void {
    this.position = this.current.start + this.current.duration;
    this.sync();
  }

  targetFraction(): number | null {
    return segmentFraction(this.current, this.position - this.current.start);
  }

  message(): TimedMessage | null {
    let active: TimedMessage | null = null;
    for (const m of this.timeline.messages) {
      if (m.time <= this.position && this.position < m.time + m.duration) active = m;
    }
    return active;
  }

  private sync(): void {
    const { segments } = this.timeline;
    while (this.index < segments.length - 1 && this.position >= segments[this.index + 1].start - 1e-6) {
      this.index++;
    }
  }
}
