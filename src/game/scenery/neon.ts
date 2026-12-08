import type { Ctx } from '../pixel';
import { W, disc, hash, makeSprite, rect } from '../pixel';
import { bandedSky, wrapX } from './common';
import * as art from './sprites';
import type { Prop, Row, Scenery } from './types';

const ROAD_HALF = 3.5;
const GLOW = ['#ff3fa4', '#14d9c4', '#ffe14d', '#9a6bff'];

function towerSprite(glow: string, floors: number, seed: number): HTMLCanvasElement {
  const h = 20 + floors * 8;
  return makeSprite(48, h, (ctx) => {
    rect(ctx, 22, 0, 2, 10, '#6a6480');
    rect(ctx, 22, 0, 2, 2, '#ff4d5e');
    rect(ctx, 0, 10, 48, h - 10, '#17123a');
    rect(ctx, 0, 10, 48, 2, glow);
    rect(ctx, 0, 10, 2, h - 10, glow);
    for (let f = 0; f < floors; f++) {
      for (let x = 0; x < 5; x++) {
        const lit = hash(seed + f * 7 + x) > 0.45;
        rect(ctx, 6 + x * 8, 16 + f * 8, 5, 4, lit ? (hash(seed + x + f) > 0.8 ? '#ff9ad0' : '#ffe9a0') : '#2a2360');
      }
    }
  });
}

/** Invented shop signs: none of these places exist. */
function signSprite(word: string, glow: string): HTMLCanvasElement {
  return art.board([word], '#17123a', glow, glow);
}

function lampSprite(): HTMLCanvasElement {
  return makeSprite(16, 64, (ctx) => {
    rect(ctx, 7, 8, 2, 56, '#6a6480');
    disc(ctx, 8, 7, 7, 5, 'rgba(255,233,160,0.35)');
    rect(ctx, 4, 5, 8, 4, '#ffe9a0');
  });
}

export function createNeon(): Scenery {
  const towers = [towerSprite(GLOW[0], 9, 1), towerSprite(GLOW[1], 6, 40), towerSprite(GLOW[3], 12, 90), towerSprite(GLOW[2], 7, 130)];
  const signs = ['NOODLES', 'ARCADE', 'SPIN BAR', '24H GELS'].map((w, i) => signSprite(w, GLOW[i % GLOW.length]));
  const lamp = lampSprite();

  const sky = (ctx: Ctx, horizon: number, shift: number, time: number) => {
    bandedSky(ctx, horizon, ['#07041c', '#0d0730', '#180c48', '#2a1260', '#431a72', '#621f7c', '#85277e']);
    for (let i = 0; i < 60; i++) {
      const on = Math.floor(time * 2 + i) % 9;
      rect(ctx, hash(i) * W, hash(i + 200) * horizon * 0.6, 1, 1, on ? '#cfe0ff' : '#ffffff');
    }
    disc(ctx, wrapX(380 - shift * 0.05, 30), 26, 13, 13, '#f4e8ff');
    // Two skylines, the nearer one moving faster.
    for (const [parallax, color, base, seed] of [[0.18, '#2b1860', 26, 3], [0.42, '#150c3c', 14, 61]] as const) {
      for (let i = 0; i < 24; i++) {
        const x = wrapX(i * 23 - shift * parallax, 40);
        const h = base + Math.floor(hash(seed + i) * 30);
        rect(ctx, x, horizon - h, 20, h, color);
        for (let y = horizon - h + 3; y < horizon - 3; y += 5) {
          for (let k = 0; k < 3; k++) {
            if (hash(seed + i * 11 + y + k) > 0.72) rect(ctx, x + 3 + k * 6, y, 2, 2, GLOW[(i + k) % GLOW.length]);
          }
        }
      }
    }
  };

  const row = (ctx: Ctx, r: Row, time: number) => {
    const { y, scale, cx, worldZ } = r;
    const at = (m: number) => Math.round(cx + m * scale);
    const span = (a: number, b: number, color: string) => {
      const x0 = Math.max(0, a);
      const x1 = Math.min(W, b);
      if (x1 > x0) rect(ctx, x0, y, x1 - x0, 1, color);
    };
    const stripe = Math.floor(worldZ / 3) % 2 === 0;
    span(0, W, stripe ? '#140e34' : '#120c30');
    span(at(-7), at(7), stripe ? '#29214c' : '#251e46');
    span(at(-ROAD_HALF), at(ROAD_HALF), stripe ? '#1d1a36' : '#1a1732');
    // Glowing kerbs and a dashed centre line
    const pulse = Math.floor(worldZ / 8 - time * 3) % 3 === 0;
    span(at(-ROAD_HALF - 0.25), at(-ROAD_HALF), pulse ? '#ffffff' : '#ff3fa4');
    span(at(ROAD_HALF), at(ROAD_HALF + 0.25), pulse ? '#ffffff' : '#14d9c4');
    if (stripe) span(at(-0.07), at(0.07) + 1, '#ffe14d');
    // Reflections on the wet road
    if (r.z < 60 && hash(Math.floor(worldZ * 1.4)) > 0.72) {
      const side = hash(Math.floor(worldZ * 1.4) + 5) > 0.5 ? 1 : -1;
      const m = side * (1 + hash(Math.floor(worldZ * 1.4) + 9) * 2);
      span(at(m), at(m + 0.35), side < 0 ? 'rgba(255,63,164,0.45)' : 'rgba(20,217,196,0.45)');
    }
  };

  const props = (slot: number): Prop[] => {
    const h = hash(slot);
    const out: Prop[] = [];
    const add = (sprite: HTMLCanvasElement, lateral: number, width: number) =>
      out.push({ sprite, lateral, width, height: (width * sprite.height) / sprite.width });
    for (const side of [-1, 1]) {
      add(towers[Math.floor(hash(slot * 3 + side) * towers.length)], side * (11 + hash(slot + side) * 5), 7);
    }
    if (slot % 2 === 0) add(lamp, slot % 4 ? 4.6 : -4.6, 1.4);
    if (slot % 5 === 2) add(signs[Math.floor(h * signs.length)], h > 0.5 ? 6.4 : -6.4, 3.4);
    return out;
  };

  return { id: 'neon', name: 'Neon City', crr: 0.004, shake: 0, spacing: 9, drawSky: sky, drawRow: row, props };
}
