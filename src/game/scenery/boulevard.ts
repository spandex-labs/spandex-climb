/** Up and down a grand city boulevard at dusk. */
import type { Ctx } from '../pixel';
import { W, disc, hash, makeSprite, poly, rect } from '../pixel';
import { bandedSky, cloudSprite, drawClouds, wrapX } from './common';
import * as art from './sprites';
import { paintShouts } from '../roadPaint';
import type { Prop, Row, Scenery } from './types';

const ROAD_HALF = 4.6;
const SPACING = 8;
/** Metres from one end of the avenue to the other. */
const HALF_LAP = 1900;

function townhouse(shade: string): HTMLCanvasElement {
  return makeSprite(96, 104, (ctx) => {
    rect(ctx, 0, 20, 96, 84, shade);
    // Zinc mansard roof with dormers and chimneys
    poly(ctx, [[0, 22], [6, 6], [90, 6], [96, 22]], '#5d6a86');
    for (let x = 10; x < 90; x += 16) {
      rect(ctx, x, 10, 8, 10, shade);
      rect(ctx, x + 2, 13, 4, 6, '#ffe39a');
    }
    for (const x of [16, 50, 78]) rect(ctx, x, 0, 6, 8, '#a8605a');
    for (let floor = 0; floor < 4; floor++) {
      const y = 26 + floor * 15;
      for (let x = 5; x < 92; x += 11) {
        rect(ctx, x, y, 6, 10, hash(x * 7 + floor) > 0.55 ? '#ffd98a' : '#39456e');
        rect(ctx, x - 1, y - 2, 8, 1, '#fff4dc');
      }
      // Wrought iron balconies on two of the floors
      if (floor === 1 || floor === 3) {
        rect(ctx, 0, y + 11, 96, 1, '#2a2438');
        for (let x = 1; x < 96; x += 3) rect(ctx, x, y + 8, 1, 3, '#2a2438');
      }
    }
    rect(ctx, 0, 88, 96, 16, '#7a3f4e');
    for (let x = 4; x < 92; x += 22) {
      rect(ctx, x, 92, 16, 12, '#ffe39a');
      rect(ctx, x - 1, 89, 18, 3, x % 44 === 4 ? '#e63946' : '#2447b8');
    }
  });
}

function lamp(): HTMLCanvasElement {
  return makeSprite(16, 64, (ctx) => {
    rect(ctx, 7, 10, 2, 54, '#2a3a38');
    rect(ctx, 5, 56, 6, 8, '#2a3a38');
    disc(ctx, 8, 7, 5, 6, '#ffe9a8');
    rect(ctx, 4, 0, 8, 2, '#2a3a38');
  });
}

function barrier(): HTMLCanvasElement {
  return makeSprite(48, 16, (ctx) => {
    rect(ctx, 0, 1, 48, 2, '#d8dcea');
    rect(ctx, 0, 11, 48, 2, '#d8dcea');
    for (let x = 1; x < 48; x += 4) rect(ctx, x, 2, 1, 10, '#aab0c4');
    rect(ctx, 3, 13, 2, 3, '#8a8fa8');
    rect(ctx, 43, 13, 2, 3, '#8a8fa8');
  });
}

/** A neon gateway at the far end of the avenue, `s` times a base size of 44 by 38 pixels. */
function gateway(ctx: Ctx, x: number, base: number, s: number): void {
  for (const side of [-18, 12]) {
    rect(ctx, x + side * s, base - 34 * s, 6 * s, 34 * s, '#4a3a78');
    rect(ctx, x + (side + 2) * s, base - 32 * s, 2 * s, 30 * s, '#ff4fa3');
  }
  disc(ctx, x, base - 34 * s, 18 * s, 10 * s, '#4a3a78');
  disc(ctx, x, base - 34 * s, 13 * s, 6 * s, '#ffd23c');
  rect(ctx, x - 22 * s, base - 34 * s, 44 * s, 5 * s, '#14d9c4');
}

/** A mast strung with pennants. */
function mast(ctx: Ctx, x: number, base: number, s: number): void {
  rect(ctx, x - s, base - 44 * s, 2 * s, 44 * s, '#d8d4e4');
  art.drawPennant(ctx, x + s, base - 44 * s, 14 * s, 8 * s, 0, 1);
  art.drawPennant(ctx, x + s, base - 32 * s, 11 * s, 6 * s, 0, 3);
  rect(ctx, x - 6 * s, base - 4 * s, 12 * s, 4 * s, '#a8785a');
}

/** A radio tower of our own: a thin needle with two lit decks. */
function needle(ctx: Ctx, x: number, base: number, time: number): void {
  rect(ctx, x - 3, base - 62, 6, 62, '#5a3a5e');
  rect(ctx, x - 1, base - 86, 2, 24, '#6e4a70');
  for (const [h, half] of [[62, 13], [44, 8]]) {
    disc(ctx, x, base - h, half, 5, '#7a5478');
    for (let i = -half + 3; i < half - 1; i += 4) rect(ctx, x + i, base - h - 1, 2, 2, '#ffe39a');
  }
  if (Math.sin(time * 4) > 0) rect(ctx, x - 1, base - 89, 2, 3, '#ff4fa3');
}

export function createBoulevard(): Scenery {
  const planes = [art.broadleaf('#4a7a3a', '#6fa04a'), art.broadleaf('#5a8040', '#84a850')];
  const blocks = [townhouse('#e8d0ac'), townhouse('#dcc2a0'), townhouse('#f0dcbc')];
  const light = lamp();
  const fence = barrier();
  const crowd = [art.fans(undefined, 2, true), art.fans(undefined, 11), art.fans(undefined, 23)];
  const cloud = cloudSprite('#ffd8c0', '#e0909c');
  const finish = art.arch('FINISH', 'SPRINT', '#c83a8a');

  const lap = (d: number) => {
    const n = Math.floor(d / HALF_LAP);
    return { uphill: n % 2 === 0, done: (d - n * HALF_LAP) / HALF_LAP };
  };

  const sky = (ctx: Ctx, horizon: number, shift: number, time: number, distance: number) => {
    bandedSky(ctx, horizon, ['#33307a', '#574090', '#8a50a0', '#c0649c', '#ee8488', '#ffac78', '#ffd490']);
    drawClouds(ctx, cloud, shift, time, [
      { y: 6, speed: 2, parallax: 0.1, count: 3, scale: 1.1 },
      { y: 38, speed: 3, parallax: 0.2, count: 4, scale: 0.55 },
    ]);
    // Rooftops all round
    for (let i = 0; i < 40; i++) {
      const x = wrapX(i * 14 - shift * 0.3, 30);
      const h = 7 + Math.floor(hash(i + 4) * 9);
      rect(ctx, x, horizon - h, 14, h, i % 2 ? '#7a5684' : '#8a6290');
      if (hash(i + 40) > 0.5) rect(ctx, x + 4, horizon - h - 3, 3, 3, '#7a5684');
    }
    const { uphill, done } = lap(distance);
    needle(ctx, wrapX((uphill ? 92 : 372) - shift * 0.15, 40), horizon - 4, time);
    // The monument at the end of the avenue grows as you ride towards it.
    const s = 0.5 + done * done * 1.5;
    const x = wrapX(W / 2 - shift * 0.15, 60);
    if (uphill) gateway(ctx, x, horizon + 1, s);
    else mast(ctx, x, horizon + 1, s);
  };

  const bend = (distance: number) => {
    const ahead = HALF_LAP - (distance % HALF_LAP);
    // Straight as a ruler until the turn at the end.
    return ahead < 70 ? -240 * Math.sin((Math.PI * ahead) / 70) : 0;
  };

  const row = (ctx: Ctx, r: Row) => {
    const { y, scale, cx, worldZ, z } = r;
    const at = (m: number) => Math.round(cx + m * scale);
    const span = (a: number, b: number, color: string) => {
      const x0 = Math.max(0, a);
      const x1 = Math.min(W, b);
      if (x1 > x0) rect(ctx, x0, y, x1 - x0, 1, color);
    };
    span(0, W, Math.floor(worldZ / 2) % 2 ? '#c8b4a4' : '#bca898'); // pavement
    span(at(-ROAD_HALF - 0.4), at(ROAD_HALF + 0.4), '#efe4d0'); // kerb
    // Small smooth setts, easy on the wrists compared with the north
    const course = Math.floor(worldZ / 0.4);
    span(at(-ROAD_HALF), at(ROAD_HALF), z > 20 ? (Math.floor(worldZ / 1.6) % 2 ? '#7a6c80' : '#74667a') : '#6c5e74');
    if (z <= 20) {
      const off = course % 2 ? 0.2 : 0;
      for (let m = -ROAD_HALF - off; m < ROAD_HALF; m += 0.4) {
        const tone = hash((course % 503) * 7 + Math.round(m * 5));
        if (tone > 0.45) span(Math.max(at(-ROAD_HALF), at(m)), Math.min(at(ROAD_HALF), at(m + 0.34)), tone > 0.75 ? '#8a7a8e' : '#7c6c82');
      }
    }
    span(at(-0.06), at(0.06) + 1, '#f4ecd8');
    if (z < 60) paintShouts(ctx, Math.floor(worldZ / 180), worldZ % 180, 10, y, ROAD_HALF, scale, at);
  };

  const props = (slot: number): Prop[] => {
    const out: Prop[] = [];
    const add = (sprite: HTMLCanvasElement, lateral: number, width: number, animate?: Prop['animate']) =>
      out.push({ sprite, lateral, width, height: (width * sprite.height) / sprite.width, animate });
    for (const s of [-1, 1]) {
      add(blocks[Math.floor(hash(slot * 2 + s) * 3)], s * 17, 9.5);
      add(planes[slot % 2], s * 10.5, 5);
      add(crowd[(slot + (s > 0 ? 1 : 0)) % 3], s * 6.9, 2.4, art.cheer);
      add(fence, s * 5.5, 2.6);
    }
    if (slot % 4 === 0) {
      add(light, -5.9, 0.9);
      add(light, 5.9, 0.9);
    }
    if (slot % 3 === 1) out.push(art.pennant((slot % 2 ? 1 : -1) * 6.2, slot));
    // The line is half way along.
    if (slot % Math.round(HALF_LAP / SPACING) === Math.round(HALF_LAP / SPACING / 2)) add(finish, 0, 12);
    return out;
  };

  return { id: 'boulevard', name: 'Grand Boulevard', crr: 0.007, shake: 0.4, spacing: SPACING, previewAt: 1500, bend, drawSky: sky, drawRow: row, props };
}
