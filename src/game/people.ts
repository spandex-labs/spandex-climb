/**
 * Who stands at the roadside: every age, shade, shape of hair and way of getting about.
 * Everything follows from a seed, so the same person looks the same from frame to frame.
 */
import type { Ctx } from './pixel';
import { disc, hash, rect } from './pixel';

export const SKINS = ['#fbd3b0', '#f4b78d', '#d99a6c', '#c68642', '#a0694a', '#7a4a2f', '#5a3625'];
const HAIR = ['#17131f', '#3b2a20', '#6b4426', '#a8542a', '#e8d070'];
const GREY = ['#c9c6cf', '#f4f1ea', '#8b8890'];
const SHIRTS = ['#ff4fa3', '#14d9c4', '#ffe14d', '#9a6bff', '#ff8a3d', '#5fa8ff', '#6fd66f', '#e8e4da'];
const LEGS = ['#2a2f52', '#44414f', '#6a4a34', '#2b6fb3', '#8b2f38'];

export type HairStyle = 'short' | 'long' | 'bun' | 'curly' | 'bald' | 'scarf';
const STYLES: HairStyle[] = ['short', 'long', 'bun', 'curly', 'bald', 'scarf'];

export interface Person {
  age: 'child' | 'adult' | 'older';
  skin: string;
  hair: string;
  style: HairStyle;
  shirt: string;
  legs: string;
  skirt: boolean;
  beard: boolean;
  /** Never at random: the scenery places them, so that there are neither none nor too many. */
  wheelchair: boolean;
}

export function personOf(seed: number): Person {
  const roll = (k: number) => hash(seed * 31 + k * 977 + 7);
  const pick = <T>(list: T[], k: number) => list[Math.floor(roll(k) * list.length) % list.length];
  const years = roll(1);
  const age = years < 0.16 ? 'child' : years < 0.34 ? 'older' : 'adult';
  const style = age === 'child' ? pick<HairStyle>(['short', 'long', 'curly', 'bun'], 2) : pick(STYLES, 2);
  return {
    age,
    style,
    skin: pick(SKINS, 3),
    hair: style === 'scarf' ? pick(SHIRTS, 4) : pick(age === 'older' ? GREY : HAIR, 4),
    shirt: pick(SHIRTS, 5),
    legs: pick(LEGS, 6),
    skirt: (style === 'long' || style === 'bun' || style === 'scarf') && roll(7) < 0.5,
    beard: age !== 'child' && (style === 'short' || style === 'bald') && roll(8) < 0.35,
    wheelchair: false,
  };
}

/** Hair or headscarf around a head centred on (x, y) with radius r. */
export function drawHair(ctx: Ctx, p: Person, x: number, y: number, r: number): void {
  const box = (dx: number, dy: number, w: number, h: number, color = p.hair) =>
    rect(ctx, x + dx * r, y + dy * r, Math.max(1, w * r), Math.max(1, h * r), color);
  if (p.style !== 'bald') box(-1, -1.15, 2, 0.75);
  if (p.style === 'long' || p.style === 'scarf') for (const dx of [-1.35, 0.75]) box(dx, -0.6, 0.6, p.style === 'long' ? 2.3 : 1.9);
  if (p.style === 'bun') disc(ctx, x, y - 1.3 * r, 0.55 * r, 0.5 * r, p.hair);
  if (p.style === 'curly') for (const [dx, dy] of [[-1, -0.7], [-0.45, -1.15], [0.45, -1.15], [1, -0.7]]) disc(ctx, x + dx * r, y + dy * r, 0.5 * r, 0.5 * r, p.hair);
  if (p.beard) box(-0.7, 0.35, 1.4, 0.7);
}

/** A wheel of a chair, spokes turning. */
export function drawChairWheel(ctx: Ctx, x: number, y: number, r: number, turn: number): void {
  disc(ctx, x, y, r, r, '#17131f');
  disc(ctx, x, y, r * 0.78, r * 0.78, '#6b7383');
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 4;
    for (const s of [-1, 1]) rect(ctx, x + Math.cos(a) * r * 0.5 * s, y + Math.sin(a) * r * 0.5 * s, 1, 1, '#cfe0ff');
  }
  disc(ctx, x, y, Math.max(1, r * 0.2), Math.max(1, r * 0.2), '#cfd8e8');
}

/** In a wheelchair, side on: upright above the wheel, knees forward, feet on the rest. */
function drawSeated(ctx: Ctx, p: Person, x: number, floor: number): void {
  const head = floor - 24;
  // The back of the chair, then the rider of it, clear of the wheel.
  rect(ctx, x - 2, floor - 17, 2, 11, '#cfd8e8');
  disc(ctx, x + 3, head + 2, 3, 3, p.skin);
  drawHair(ctx, p, x + 3, head + 2, 3);
  rect(ctx, x, head + 6, 7, 8, p.shirt);
  drawChairWheel(ctx, x + 2, floor - 6, 6, 0);
  rect(ctx, x + 1, floor - 11, 11, 3, p.legs);
  rect(ctx, x + 10, floor - 9, 2, 7, p.legs);
  rect(ctx, x + 9, floor - 2, 5, 2, '#ff6a3d');
  // An arm down to the push rim.
  rect(ctx, x + 2, head + 8, 2, 7, p.skin);
  disc(ctx, x + 12, floor - 1, 1, 1, '#17131f');
}

/** A spectator standing, or sitting in a wheelchair, with feet or wheels on `floor`. */
export function drawSpectator(ctx: Ctx, p: Person, x: number, floor: number): void {
  if (p.wheelchair) return drawSeated(ctx, p, x, floor);
  const small = p.age === 'child';
  const head = floor - (small ? 18 : 26);
  disc(ctx, x + 3, head + 2, 3, 3, p.skin);
  drawHair(ctx, p, x + 3, head + 2, 3);
  const body = small ? 7 : 11;
  rect(ctx, x, head + 6, 7, body, p.shirt);
  const hips = head + 6 + body;
  if (p.skirt) rect(ctx, x - 1, hips, 9, 4, p.legs);
  for (const leg of [x + 1, x + 4]) rect(ctx, leg, hips + (p.skirt ? 4 : 0), 2, Math.max(0, floor - hips - (p.skirt ? 4 : 0)), p.skirt ? p.skin : p.legs);
  // Some of the older ones brought a stick.
  if (p.age === 'older' && p.style !== 'long') rect(ctx, x + 8, hips - 4, 1, floor - hips + 4, '#8d6344');
}
