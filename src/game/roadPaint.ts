/**
 * What fans paint on the road, stacked in the direction of travel. Short shouts sit on each side;
 * long ones, and the rider's name, use the full width.
 */
import { toPrintable } from './font';
import type { Ctx } from './pixel';
import { paint } from './scenery/sprites';

/** One stack carries one shout. ALLEZ comes up most. */
const SHOUTS: Shout[] = [
  { text: 'ALLEZ', both: true },
  { text: 'GOGOGOGO', both: false },
  { text: 'ALLEZ', both: true },
  { text: 'VENGA', both: true },
  { text: 'ALLEZ', both: true },
  { text: 'HOP HOP HOP', both: false },
];
/** From the start of one stacked word to the start of the next, and its length, in metres. */
const PITCH = 8;
const LETTERS = 4;
const LONGEST_NAME = 14;

export interface Shout {
  text: string;
  /** Painted once on each side, rather than once across the road. */
  both: boolean;
}

let riderName = '';

/** The name as fans would paint it, or '' for a rider who has not given one. */
export function roadName(name: string): string {
  if (/^rider( \d+)?$/i.test(name.trim())) return '';
  const full = toPrintable(name.trim()).replace(/ +/g, ' ');
  const fits = full.length <= LONGEST_NAME ? full : full.split(' ')[0].slice(0, LONGEST_NAME);
  return fits.includes('?') ? '' : fits;
}

export function setRoadName(name: string): void {
  riderName = roadName(name);
}

/** The word in row `row` of stack number `stack`. A named rider's name takes every other row. */
export function shoutFor(stack: number, row: number, name: string): Shout {
  if (name && row % 2) return { text: name, both: false };
  return SHOUTS[((stack % SHOUTS.length) + SHOUTS.length) % SHOUTS.length];
}

/** Which line of the lettering lies `into` metres along a stack of `count` words, or -1 for bare road. */
export function stackLine(into: number, count: number): number {
  const part = into % PITCH;
  if (into < 0 || into >= count * PITCH || part >= LETTERS) return -1;
  return Math.min(6, Math.floor((1 - part / LETTERS) * 7));
}

const sprites = new Map<string, HTMLCanvasElement>();

/** Draws one screen row of a stack. */
export function paintShouts(
  ctx: Ctx,
  stack: number,
  into: number,
  count: number,
  y: number,
  roadHalf: number,
  scale: number,
  at: (metres: number) => number,
): void {
  const line = stackLine(into, count);
  if (line < 0) return;
  const { text, both } = shoutFor(stack, Math.floor(into / PITCH), riderName);
  const named = text === riderName;
  const key = `${named} ${text}`;
  let word = sprites.get(key);
  if (!word) {
    word = paint(text, named ? '#ffe14d' : '#f4f4ff');
    sprites.set(key, word);
  }
  // Metres per font pixel, held back so that it stays on the tarmac.
  const wide = both ? Math.min(word.width * 0.09, roadHalf * 0.8) : Math.min(word.width * 0.18, roadHalf * 1.8);
  ctx.globalAlpha = 0.85;
  for (const centre of both ? [-roadHalf / 2, roadHalf / 2] : [0]) {
    ctx.drawImage(word, 0, line, word.width, 1, at(centre - wide / 2), y, Math.round(wide * scale), 1);
  }
  ctx.globalAlpha = 1;
}
