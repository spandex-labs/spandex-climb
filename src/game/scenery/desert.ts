import type { Ctx } from '../pixel';
import { W, disc, hash, makeSprite, poly, rect } from '../pixel';
import { bandedSky, cloudSprite, drawClouds, wrapX } from './common';
import * as art from './sprites';
import type { Prop, Row, Scenery } from './types';

const ROAD_HALF = 3.2;

function cactusSprite(arms: number): HTMLCanvasElement {
  return makeSprite(32, 56, (ctx) => {
    rect(ctx, 13, 4, 7, 52, '#2f6b45');
    rect(ctx, 14, 5, 2, 50, '#4f9460');
    disc(ctx, 16, 5, 3, 3, '#2f6b45');
    if (arms > 0) {
      rect(ctx, 4, 22, 10, 5, '#2f6b45');
      rect(ctx, 4, 10, 5, 14, '#2f6b45');
    }
    if (arms > 1) {
      rect(ctx, 19, 32, 10, 5, '#2f6b45');
      rect(ctx, 24, 18, 5, 16, '#2f6b45');
    }
  });
}

function skullSprite(): HTMLCanvasElement {
  return makeSprite(32, 18, (ctx) => {
    disc(ctx, 16, 9, 6, 6, '#f4ead0');
    poly(ctx, [[10, 6], [1, 1], [8, 10]], '#d8c8a0');
    poly(ctx, [[22, 6], [31, 1], [24, 10]], '#d8c8a0');
    rect(ctx, 13, 7, 2, 3, '#3a2418');
    rect(ctx, 18, 7, 2, 3, '#3a2418');
    rect(ctx, 14, 13, 5, 5, '#f4ead0');
  });
}

export function createDesert(): Scenery {
  const cacti = [cactusSprite(0), cactusSprite(1), cactusSprite(2)];
  const rocks = art.rockFace('#b8643c', '#d9844f', '#8a4428', '');
  const stones = art.boulder('#a8603c', '#d09060');
  const skull = skullSprite();
  const boards = [
    art.board(['LAST WATER', '40 KM'], '#f4e0b0', '#5a2a18', '#a8452c'),
    art.board(['NOWHERE', 'POP. 3'], '#f4e0b0', '#5a2a18', '#a8452c'),
  ];
  const cloud = cloudSprite('#fff0d8', '#f0c090');

  const sky = (ctx: Ctx, horizon: number, shift: number, time: number) => {
    bandedSky(ctx, horizon, ['#2f7fc4', '#4f9ad0', '#78b4d8', '#a8cccc', '#d8d8a8', '#f4d488', '#f8b868']);
    disc(ctx, wrapX(104 - shift * 0.05, 30), 34, 17, 17, '#fff4b0');
    drawClouds(ctx, cloud, shift, time, [{ y: 12, speed: 1.4, parallax: 0.08, count: 2, scale: 0.8 }]);
    // Flat-topped mesas, far and near
    for (const [parallax, color, shade, base, seed] of [[0.14, '#c8806a', '#a8665e', 20, 5], [0.34, '#a8503a', '#823c30', 12, 33]] as const) {
      for (let i = 0; i < 7; i++) {
        const x = wrapX(i * 83 + hash(seed + i) * 30 - shift * parallax, 60);
        const h = base + hash(seed + i + 9) * 22;
        const half = 14 + hash(seed + i + 19) * 20;
        poly(ctx, [[x - half - 12, horizon], [x - half, horizon - h], [x + half, horizon - h], [x + half + 12, horizon]], color);
        poly(ctx, [[x + half * 0.4, horizon - h], [x + half, horizon - h], [x + half + 12, horizon], [x + half * 0.7, horizon]], shade);
        rect(ctx, x - half, horizon - h + 4, half * 2, 1, shade);
      }
    }
  };

  const row = (ctx: Ctx, r: Row, time: number) => {
    const { y, scale, cx, worldZ, z } = r;
    const at = (m: number) => Math.round(cx + m * scale);
    const span = (a: number, b: number, color: string) => {
      const x0 = Math.max(0, a);
      const x1 = Math.min(W, b);
      if (x1 > x0) rect(ctx, x0, y, x1 - x0, 1, color);
    };
    const stripe = Math.floor(worldZ / 4) % 2 === 0;
    span(0, W, stripe ? '#e8b068' : '#e0a660');
    span(at(-ROAD_HALF - 1), at(ROAD_HALF + 1), stripe ? '#c8905c' : '#c08856');
    span(at(-ROAD_HALF), at(ROAD_HALF), stripe ? '#5c5058' : '#574b54');
    span(at(-ROAD_HALF + 0.15), at(-ROAD_HALF + 0.3), '#f0e4d0');
    span(at(ROAD_HALF - 0.3), at(ROAD_HALF - 0.15), '#f0e4d0');
    span(at(-0.18), at(-0.08), '#ffc830');
    span(at(0.08), at(0.18) + 1, '#ffc830');
    // Heat shimmering far up the road
    if (z > 50 && Math.sin(worldZ + time * 6) > 0.6) span(at(-ROAD_HALF), at(ROAD_HALF), 'rgba(190,220,240,0.35)');
  };

  const props = (slot: number): Prop[] => {
    const h = hash(slot);
    const h2 = hash(slot + 71);
    const out: Prop[] = [];
    const add = (sprite: HTMLCanvasElement, lateral: number, width: number) =>
      out.push({ sprite, lateral, width, height: (width * sprite.height) / sprite.width });
    if (h > 0.35) add(cacti[Math.floor(h2 * 3)], (h2 > 0.5 ? 1 : -1) * (5.5 + h * 7), 2.2);
    if (h2 > 0.55) add(stones, (h > 0.5 ? 1 : -1) * (4.8 + h2 * 5), 0.8 + h);
    if (slot % 7 === 3) add(rocks, (h > 0.5 ? 1 : -1) * (14 + h2 * 8), 8 + h * 5);
    if (slot % 31 === 11) add(skull, h > 0.5 ? 4.8 : -4.8, 1.4);
    if (slot % 23 === 6) add(boards[Math.floor(h * boards.length)], slot % 2 ? 5.4 : -5.4, 3.2);
    return out;
  };

  return { id: 'desert', name: 'Desert Highway', crr: 0.005, shake: 0, spacing: 8, drawSky: sky, drawRow: row, props };
}
