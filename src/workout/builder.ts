/** Editing helpers for the workout builder, kept free of DOM code. */
import type { Block, BlockType, Workout } from './types';
import { newId } from './zwo';

export function defaultBlock(type: BlockType): Block {
  switch (type) {
    case 'warmup':
      return { type, duration: 600, from: 0.4, to: 0.7 };
    case 'cooldown':
      return { type, duration: 300, from: 0.6, to: 0.35 };
    case 'ramp':
      return { type, duration: 300, from: 0.6, to: 1 };
    case 'steady':
      return { type, duration: 600, power: 0.75 };
    case 'intervals':
      return { type, repeat: 4, onDuration: 120, offDuration: 120, onPower: 1.1, offPower: 0.5 };
    case 'freeride':
      return { type, duration: 600 };
  }
}

export function emptyWorkout(): Workout {
  return {
    id: newId(),
    name: 'My workout',
    description: '',
    blocks: [defaultBlock('warmup'), defaultBlock('steady'), defaultBlock('cooldown')],
  };
}

/** Nothing in it yet. */
export const blankWorkout = (): Workout => ({ id: newId(), name: 'My workout', description: '', blocks: [] });

type Intervals = Extract<Block, { type: 'intervals' }>;

/** Sets one hill ('on') or valley ('off') of an interval block, or all of them alike. */
export function setRepeatPower(b: Intervals, part: 'on' | 'off', k: number | 'all', power: number): void {
  const key = part === 'on' ? 'onPowers' : 'offPowers';
  if (k === 'all') {
    if (part === 'on') b.onPower = power;
    else b.offPower = power;
    delete b[key];
    return;
  }
  const list = Array.from({ length: Math.max(b.repeat, b[key]?.length ?? 0) }, (_, i) => b[key]?.[i] ?? null);
  list[k] = power === (part === 'on' ? b.onPower : b.offPower) ? null : power;
  if (list.some((p) => p !== null)) b[key] = list;
  else delete b[key];
}

export function moveBlock(blocks: Block[], index: number, delta: -1 | 1): void {
  const to = index + delta;
  if (to < 0 || to >= blocks.length) return;
  [blocks[index], blocks[to]] = [blocks[to], blocks[index]];
}

/** Accepts "m:ss", "h:mm:ss" or a plain number of minutes. Returns seconds. */
export function parseDuration(text: string): number | null {
  const parts = text.trim().split(':');
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p))) return null;
  const n = parts.map(Number);
  const seconds =
    n.length === 1 ? n[0] * 60 : n.length === 2 ? n[0] * 60 + n[1] : n[0] * 3600 + n[1] * 60 + n[2];
  const rounded = Math.round(seconds);
  return rounded >= 1 && rounded <= 24 * 3600 ? rounded : null;
}

/** Moves a block so that it ends up at index `to`. */
export function moveTo<T>(items: T[], from: number, to: number): void {
  if (from < 0 || from >= items.length) return;
  const [item] = items.splice(from, 1);
  items.splice(Math.max(0, Math.min(items.length, to)), 0, item);
}

/** Step used when a duration is dragged or nudged: finer for short efforts. */
export const durationStep = (seconds: number) => (seconds < 120 ? 5 : seconds < 600 ? 15 : 60);

export function snapDuration(seconds: number): number {
  const step = durationStep(Math.max(0, seconds));
  return Math.max(5, Math.min(24 * 3600, Math.round(seconds / step) * step));
}

/** Power as a fraction of FTP, on whole percents. */
export const snapPower = (fraction: number) => Math.max(0, Math.min(300, Math.round(fraction * 100))) / 100;

/** Raises or lowers a block by some percent of FTP; intervals move their work part. */
export function nudgePower(block: Block, percent: number): void {
  const by = percent / 100;
  if (block.type === 'steady') block.power = snapPower(block.power + by);
  else if (block.type === 'intervals') {
    block.onPower = snapPower(block.onPower + by);
    if (block.onPowers) block.onPowers = block.onPowers.map((p) => (p === null ? null : snapPower(p + by)));
  }
  else if (block.type !== 'freeride') {
    block.from = snapPower(block.from + by);
    block.to = snapPower(block.to + by);
  }
}

/** One step longer or shorter; for intervals, one repeat more or less. */
export function nudgeLength(block: Block, direction: -1 | 1): void {
  if (block.type === 'intervals') block.repeat = Math.max(1, Math.min(100, block.repeat + direction));
  else {
    const step = durationStep(direction < 0 ? block.duration - 1 : block.duration);
    block.duration = Math.max(5, block.duration + direction * step);
  }
}
