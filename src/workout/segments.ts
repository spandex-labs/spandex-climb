/** Flattens workout blocks into a timeline of segments. */
import type { Block, BlockType, Workout } from './types';

export interface Segment {
  start: number;
  duration: number;
  /** Fraction of FTP at the start and end; null for free ride. */
  from: number | null;
  to: number | null;
  type: BlockType;
  label: string;
  cadence?: number;
}

export interface TimedMessage {
  time: number;
  text: string;
  duration: number;
}

export interface Timeline {
  segments: Segment[];
  messages: TimedMessage[];
  total: number;
}

const LABELS: Record<BlockType, string> = {
  warmup: 'Warm up',
  cooldown: 'Cool down',
  ramp: 'Ramp',
  steady: 'Steady',
  intervals: 'Interval',
  freeride: 'Free ride',
};

export function blockDuration(b: Block): number {
  return b.type === 'intervals' ? b.repeat * (b.onDuration + b.offDuration) : b.duration;
}

export function buildTimeline(workout: Pick<Workout, 'blocks'>): Timeline {
  const segments: Segment[] = [];
  const messages: TimedMessage[] = [];
  let t = 0;
  const push = (s: Omit<Segment, 'start'>) => {
    if (s.duration <= 0) return;
    segments.push({ ...s, start: t });
    t += s.duration;
  };

  for (const b of workout.blocks) {
    for (const e of b.textEvents ?? []) {
      messages.push({ time: t + e.offset, text: e.message, duration: e.duration ?? 10 });
    }
    const base = { type: b.type, label: LABELS[b.type], cadence: b.cadence };
    switch (b.type) {
      case 'steady':
        push({ ...base, duration: b.duration, from: b.power, to: b.power });
        break;
      case 'freeride':
        push({ ...base, duration: b.duration, from: null, to: null });
        break;
      case 'intervals':
        for (let i = 1; i <= b.repeat; i++) {
          push({ ...base, label: `Interval ${i}/${b.repeat}`, duration: b.onDuration, from: b.onPower, to: b.onPower });
          push({
            ...base,
            label: `Rest ${i}/${b.repeat}`,
            cadence: b.cadenceResting,
            duration: b.offDuration,
            from: b.offPower,
            to: b.offPower,
          });
        }
        break;
      default:
        push({ ...base, duration: b.duration, from: b.from, to: b.to });
    }
  }
  messages.sort((a, b) => a.time - b.time);
  return { segments, messages, total: t };
}

/** Target fraction of FTP `elapsed` seconds into a segment. */
export function segmentFraction(s: Segment, elapsed: number): number | null {
  if (s.from === null || s.to === null) return null;
  const k = Math.min(1, Math.max(0, elapsed / s.duration));
  return s.from + (s.to - s.from) * k;
}
