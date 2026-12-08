/** Builds a workout of a chosen length and kind. The result is an ordinary workout, ready to edit. */
import type { Block, Workout } from './types';
import { newId } from './zwo';

export const KINDS = [
  { id: 'endurance', name: 'Endurance', blurb: 'Steady aerobic riding around 65-72 %' },
  { id: 'sweetspot', name: 'Sweet spot', blurb: 'Long blocks at 90 %' },
  { id: 'threshold', name: 'Threshold', blurb: 'Blocks at 100 % of FTP' },
  { id: 'vo2', name: 'VO2 max', blurb: '3 minute efforts at 115 %' },
  { id: 'overunder', name: 'Over/unders', blurb: 'Swinging between 95 and 105 %' },
  { id: 'sprints', name: 'Sprints', blurb: '15 second bursts at 160 %' },
] as const;

export type Kind = (typeof KINDS)[number]['id'];

export const MIN_MINUTES = 30;
export const MAX_MINUTES = 120;

const steady = (duration: number, power: number): Block => ({ type: 'steady', duration, power });
const minutes = (seconds: number) => Math.round(seconds / 60) * 60;

/** Fills spare time with easy-to-moderate riding in pieces of about ten minutes. */
function cruise(seconds: number): Block[] {
  if (seconds <= 0) return [];
  const pieces = Math.max(1, Math.round(seconds / 600));
  const each = Math.floor(seconds / pieces);
  return Array.from({ length: pieces }, (_, i) => steady(i === pieces - 1 ? seconds - each * (pieces - 1) : each, i % 2 ? 0.72 : 0.65));
}

/** Repeats of work and rest that fit into `room` seconds, and the time left over. */
function repeats(room: number, on: number, off: number, onPower: number, offPower: number, most: number): [Block[], number] {
  const repeat = Math.max(1, Math.min(most, Math.floor(room / (on + off))));
  return [[{ type: 'intervals', repeat, onDuration: on, offDuration: off, onPower, offPower }], room - repeat * (on + off)];
}

function mainSet(kind: Kind, room: number): Block[] {
  switch (kind) {
    case 'endurance':
      return cruise(room);
    case 'sweetspot': {
      const on = room >= 3600 ? 1200 : room >= 2100 ? 720 : 480;
      const [blocks, left] = repeats(room, on, 300, 0.9, 0.55, 4);
      return [...blocks, ...cruise(left)];
    }
    case 'threshold': {
      const on = room >= 3000 ? 720 : room >= 1500 ? 480 : 360;
      const [blocks, left] = repeats(room, on, on / 2, 1, 0.55, 4);
      return [...blocks, ...cruise(left)];
    }
    case 'vo2': {
      const [blocks, left] = repeats(room, 180, 180, 1.15, 0.5, 8);
      return [...blocks, ...cruise(left)];
    }
    case 'overunder': {
      // One set is three times two minutes under and one minute over.
      const set = 540;
      const rest = 240;
      const sets = Math.max(1, Math.min(5, Math.floor((room + rest) / (set + rest))));
      const blocks: Block[] = [];
      for (let i = 0; i < sets; i++) {
        blocks.push({ type: 'intervals', repeat: 3, onDuration: 120, offDuration: 60, onPower: 0.95, offPower: 1.05 });
        if (i < sets - 1) blocks.push(steady(rest, 0.5));
      }
      return [...blocks, ...cruise(room - sets * set - (sets - 1) * rest)];
    }
    case 'sprints': {
      const [blocks, left] = repeats(room, 15, 165, 1.6, 0.55, 12);
      return [...blocks, ...cruise(left)];
    }
  }
}

export function generateWorkout(kind: Kind, length: number, id = newId()): Workout {
  const total = Math.round(Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, length))) * 60;
  const warmup = Math.min(600, Math.max(360, minutes(total * 0.18)));
  const cooldown = Math.min(600, Math.max(300, minutes(total * 0.12)));
  const info = KINDS.find((k) => k.id === kind)!;
  return {
    id,
    name: `${info.name} ${total / 60}`,
    description: `${info.blurb}. Generated for ${total / 60} minutes.`,
    blocks: [
      { type: 'warmup', duration: warmup, from: 0.45, to: 0.7 },
      ...mainSet(kind, total - warmup - cooldown),
      { type: 'cooldown', duration: cooldown, from: 0.6, to: 0.4 },
    ],
  };
}
