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

type Intervals = Extract<Block, { type: 'intervals' }>;

/** Power of one hill or valley of an interval block, counted from 0. */
export const repeatPower = (b: Intervals, part: 'on' | 'off', k: number): number =>
  (part === 'on' ? (b.onPowers?.[k] ?? b.onPower) : (b.offPowers?.[k] ?? b.offPower));

/** The repeats of an interval block as steady blocks of their own. */
export function splitIntervals(b: Intervals): Block[] {
  const out = Array.from({ length: b.repeat }, (_, k): Block[] => [
    { type: 'steady', duration: b.onDuration, power: repeatPower(b, 'on', k), ...(b.cadence ? { cadence: b.cadence } : {}) },
    { type: 'steady', duration: b.offDuration, power: repeatPower(b, 'off', k), ...(b.cadenceResting ? { cadence: b.cadenceResting } : {}) },
  ]).flat().filter((s) => s.type !== 'steady' || s.duration > 0);
  if (b.textEvents && out[0]) out[0].textEvents = b.textEvents;
  return out;
}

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
          push({ ...base, label: `Interval ${i}/${b.repeat}`, duration: b.onDuration, from: repeatPower(b, 'on', i - 1), to: repeatPower(b, 'on', i - 1) });
          push({
            ...base,
            label: `Rest ${i}/${b.repeat}`,
            cadence: b.cadenceResting,
            duration: b.offDuration,
            from: repeatPower(b, 'off', i - 1),
            to: repeatPower(b, 'off', i - 1),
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
