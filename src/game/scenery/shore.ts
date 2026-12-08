import type { Ctx } from '../pixel';
import { W, disc, hash, line, makeSprite, poly, rect } from '../pixel';
import { bandedSky, cloudSprite, drawClouds, wrapX } from './common';
import type { Prop, Row, Scenery } from './types';

const ROAD_HALF = 3;

function palmSprite(lean: number): HTMLCanvasElement {
  return makeSprite(56, 96, (ctx) => {
    const top: [number, number] = [28 + lean * 8, 22];
    for (let i = 0; i <= 74; i++) {
      const t = i / 74;
      const x = 28 + lean * 8 * t * t;
      const w = 6 - t * 2.5;
      rect(ctx, x - w / 2, 95 - i, w, 1, i % 6 < 2 ? '#7a3f4e' : '#a8605a');
    }
    const fronds: [number, number][] = [[-26, 6], [-21, -9], [-8, -18], [10, -17], [23, -7], [26, 9]];
    for (const [dx, dy] of fronds) {
      const mid: [number, number] = [top[0] + dx * 0.55, top[1] + dy * 0.8 - 5];
      const end: [number, number] = [top[0] + dx, top[1] + dy + 4];
      poly(ctx, [top, mid, end, [mid[0], mid[1] + 8]], '#128a6e');
      line(ctx, top, mid, 2, '#3ddc97');
      line(ctx, mid, end, 2, '#3ddc97');
    }
    disc(ctx, top[0] - 3, top[1] + 3, 3, 3, '#6b3a2a');
    disc(ctx, top[0] + 3, top[1] + 4, 3, 3, '#8a4d33');
  });
}

function buildingSprite(wall: string, trim: string, floors: number): HTMLCanvasElement {
  const h = 18 + floors * 14;
  return makeSprite(72, h, (ctx) => {
    rect(ctx, 24, 0, 24, 8, trim);
    rect(ctx, 14, 5, 44, 8, wall);
    rect(ctx, 0, 12, 72, h - 12, wall);
    rect(ctx, 0, 12, 72, 3, trim);
    rect(ctx, 33, 2, 6, h - 2, trim);
    for (let f = 0; f < floors; f++) {
      const y = 20 + f * 14;
      for (const x of [5, 18, 43, 57]) {
        rect(ctx, x, y, 10, 8, '#2b3a78');
        rect(ctx, x + 1, y + 1, 3, 2, '#8ef0ff');
      }
      rect(ctx, 0, y + 10, 30, 1, '#ffffff');
      rect(ctx, 42, y + 10, 30, 1, '#ffffff');
    }
    rect(ctx, 28, h - 12, 16, 12, '#3a1d55');
    rect(ctx, 24, h - 14, 24, 2, '#ff3fa4');
  });
}

function umbrellaSprite(a: string, b: string): HTMLCanvasElement {
  return makeSprite(32, 30, (ctx) => {
    rect(ctx, 15, 8, 2, 22, '#e8e8f0');
    for (let y = 0; y < 10; y++) {
      const half = 4 + y * 1.3;
      for (let x = -half; x < half; x++) {
        rect(ctx, 16 + x, 2 + y, 1, 1, Math.floor((x + 32) / 6) % 2 ? a : b);
      }
    }
  });
}

export function createShore(): Scenery {
  const palms = [palmSprite(-1), palmSprite(0.4), palmSprite(1.2)];
  const buildings = [
    buildingSprite('#ffb3d1', '#7ff0e0', 3),
    buildingSprite('#a8f0e6', '#ff8fb8', 4),
    buildingSprite('#ffe3a3', '#ff7f6b', 2),
    buildingSprite('#cdb8ff', '#fff1a8', 5),
  ];
  const umbrellas = [umbrellaSprite('#ff3fa4', '#ffffff'), umbrellaSprite('#ffe14d', '#14d9c4')];
  const cloud = cloudSprite('#ffd3ec', '#e58fd0');

  const sky = (ctx: Ctx, horizon: number, shift: number, time: number) => {
    bandedSky(ctx, horizon, ['#2a1a6e', '#4a2290', '#7d2fa8', '#b9439f', '#ee5f93', '#ff8b7d', '#ffb86e']);
    // Sun with scan-line gaps near the bottom
    const sx = 132 - shift * 0.05;
    for (let dy = -30; dy <= 30; dy++) {
      const y = horizon - 24 + dy;
      if (y >= horizon || (dy > 4 && (dy - 4) % 6 < 1 + (dy - 4) / 12)) continue;
      const half = Math.sqrt(900 - dy * dy);
      rect(ctx, sx - half, y, half * 2, 1, dy < -10 ? '#fff27a' : dy < 10 ? '#ffc94d' : '#ff8a5c');
    }
    drawClouds(ctx, cloud, shift, time, [
      { y: 8, speed: 2.2, parallax: 0.1, count: 3, scale: 1 },
      { y: 42, speed: 4.5, parallax: 0.2, count: 4, scale: 0.6 },
    ]);
    // Distant hotel skyline on the landward side
    for (let i = 0; i < 16; i++) {
      const x = wrapX(262 + i * 24 - shift * 0.3, 40);
      if (x < 215) continue;
      const h = 8 + Math.floor(hash(i) * 22);
      rect(ctx, x, horizon - h, 17, h, i % 2 ? '#8c4bb0' : '#a95aa8');
      for (let y = horizon - h + 3; y < horizon - 2; y += 4) rect(ctx, x + 3, y, 11, 1, '#ffd08a');
    }
    // A sail boat out at sea
    const bx = wrapX(60 + time * 0.8 - shift * 0.2, 20);
    if (bx < 200) {
      poly(ctx, [[bx, horizon - 11], [bx + 7, horizon - 3], [bx, horizon - 3]], '#ffffff');
      rect(ctx, bx - 5, horizon - 3, 14, 3, '#3a1d55');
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
    const wave = Math.sin(worldZ * 0.7 + time * 2) * 0.5;
    const shore = -9 + wave;

    span(0, at(shore), Math.floor(worldZ / 5 + time) % 2 ? '#1fb4d8' : '#1aa3cc');
    if (r.z < 60) {
      for (let i = 0; i < 3; i++) {
        const gx = at(shore - 2 - hash(Math.floor(worldZ * 2) + i * 57) * 22);
        if (hash(Math.floor(worldZ * 2 + time * 3) + i) > 0.7) span(gx, gx + 3, '#bff6ff');
      }
    }
    span(at(shore), at(shore + 0.5), '#ffffff');
    span(at(shore + 0.5), at(-ROAD_HALF - 0.5), stripe ? '#ffd9a0' : '#fbd095');
    span(at(-ROAD_HALF - 0.5), at(ROAD_HALF + 0.5), stripe ? '#ff4f9a' : '#fff4fb');
    span(at(-ROAD_HALF), at(ROAD_HALF), stripe ? '#4b4470' : '#453e68');
    span(at(ROAD_HALF + 0.5), at(6.5), stripe ? '#f2a7c3' : '#e996b6');
    span(at(6.5), W, stripe ? '#34c08a' : '#2fb07f');
    if (stripe) span(at(-0.08), at(0.08) + 1, '#ffe14d');
  };

  const props = (slot: number): Prop[] => {
    const h = hash(slot);
    const out: Prop[] = [
      { sprite: palms[Math.floor(h * 3)], lateral: 4.8, width: 3.2, height: 5.5 },
    ];
    if (slot % 2 === 0) out.push({ sprite: palms[Math.floor(hash(slot + 9) * 3)], lateral: -4.6, width: 3, height: 5.1 });
    if (slot % 3 === 1) out.push({ sprite: umbrellas[slot % 2], lateral: -6.5 - h, width: 2, height: 1.9 });
    if (slot % 2 === 1) {
      const b = buildings[Math.floor(hash(slot + 3) * buildings.length)];
      out.push({ sprite: b, lateral: 11 + h * 3, width: 8, height: (8 * b.height) / b.width });
    }
    return out;
  };

  return { id: 'shore', name: 'Neon Shore', crr: 0.004, shake: 0, spacing: 8, drawSky: sky, drawRow: row, props };
}
