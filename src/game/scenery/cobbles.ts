import type { Ctx } from '../pixel';
import { W, disc, hash, line, makeSprite, poly, rect } from '../pixel';
import { bandedSky, cloudSprite, drawClouds, wrapX } from './common';
import type { Prop, Row, Scenery } from './types';

const ROAD_HALF = 3;
const COBBLE_W = 0.5;
const COBBLE_D = 0.45;
const STONES = ['#8f8a99', '#7d7889', '#a29ba6', '#6f6a7c', '#968a8e'];
const FIELDS = [
  ['#c9b24a', '#bda640'],
  ['#7ea84a', '#729b43'],
  ['#8a6a46', '#7d5f3e'],
  ['#a8c063', '#9cb358'],
];

function poplarSprite(): HTMLCanvasElement {
  return makeSprite(24, 96, (ctx) => {
    rect(ctx, 11, 74, 3, 22, '#5b4033');
    disc(ctx, 12, 44, 9, 40, '#3f6b4a');
    disc(ctx, 10, 40, 6, 32, '#4f8257');
    for (let i = 0; i < 70; i++) {
      rect(ctx, 6 + hash(i) * 11, 12 + hash(i + 90) * 62, 2, 1, i % 2 ? '#6a9c63' : '#2f5540');
    }
  });
}

function farmSprite(roof: string, wall: string): HTMLCanvasElement {
  return makeSprite(96, 52, (ctx) => {
    rect(ctx, 6, 24, 84, 28, wall);
    for (let y = 26; y < 52; y += 4) {
      for (let x = 6 + ((y / 4) % 2) * 4; x < 90; x += 8) rect(ctx, x, y, 1, 3, 'rgba(60,20,20,0.25)');
    }
    poly(ctx, [[0, 26], [16, 6], [80, 6], [96, 26]], roof);
    for (let y = 10; y < 26; y += 4) rect(ctx, 10, y, 76, 1, 'rgba(30,10,20,0.3)');
    rect(ctx, 66, 0, 8, 12, wall);
    rect(ctx, 38, 34, 18, 18, '#4a2f2a');
    rect(ctx, 46, 34, 1, 18, '#2a1a18');
    for (const x of [14, 66]) {
      rect(ctx, x, 32, 14, 10, '#2f3b5c');
      rect(ctx, x + 6, 32, 1, 10, '#f0e6d2');
      rect(ctx, x, 37, 14, 1, '#f0e6d2');
    }
  });
}

function millSprite(): HTMLCanvasElement {
  return makeSprite(48, 80, (ctx) => {
    poly(ctx, [[12, 80], [17, 24], [31, 24], [36, 80]], '#e9dcc3');
    poly(ctx, [[24, 80], [24, 24], [31, 24], [36, 80]], '#c9b79c');
    poly(ctx, [[14, 26], [24, 10], [34, 26]], '#8b3f3a');
    rect(ctx, 20, 66, 8, 14, '#4a2f2a');
    rect(ctx, 21, 44, 6, 7, '#2f3b5c');
  });
}

function sails(ctx: Ctx, x: number, y: number, scale: number, time: number): void {
  // The hub sits 8.2 m up on a mill that is 10 m tall.
  const hubY = y - 8.2 * scale;
  const length = 4.6 * scale;
  for (let i = 0; i < 4; i++) {
    const a = time * 0.9 + (i * Math.PI) / 2;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const tip: [number, number] = [x + dx * length, hubY + dy * length];
    const w = 0.9 * scale;
    poly(
      ctx,
      [
        [x + dx * length * 0.2, hubY + dy * length * 0.2],
        tip,
        [tip[0] - dy * w, tip[1] + dx * w],
        [x + dx * length * 0.2 - dy * w, hubY + dy * length * 0.2 + dx * w],
      ],
      '#f4ead7',
    );
    line(ctx, [x, hubY], tip, Math.max(1, Math.round(scale * 0.18)), '#5b4033');
  }
  rect(ctx, x - scale * 0.3, hubY - scale * 0.3, scale * 0.6, scale * 0.6, '#3a2420');
}

function baleSprite(): HTMLCanvasElement {
  return makeSprite(32, 24, (ctx) => {
    disc(ctx, 16, 12, 15, 11, '#b8902f');
    disc(ctx, 16, 12, 11, 8, '#dcb64a');
    disc(ctx, 16, 12, 7, 5, '#b8902f');
    disc(ctx, 16, 12, 4, 3, '#dcb64a');
  });
}

function postSprite(): HTMLCanvasElement {
  return makeSprite(8, 24, (ctx) => {
    rect(ctx, 2, 0, 4, 24, '#6b4c38');
    rect(ctx, 2, 0, 2, 24, '#8a6448');
    rect(ctx, 0, 6, 8, 2, '#4a4452');
  });
}

/** The same colour on a rainy day: darker, and pulled towards mud. */
const soaked = new Map<string, string>();
function mix(color: string, to: string, amount: number): string {
  const key = `${color}${to}${amount}`;
  let out = soaked.get(key);
  if (!out) {
    const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    out = `#${[0, 1, 2].map((i) => Math.round(part(color, i) + (part(to, i) - part(color, i)) * amount).toString(16).padStart(2, '0')).join('')}`;
    soaked.set(key, out);
  }
  return out;
}

export function createCobbles(): Scenery {
  const poplar = poplarSprite();
  const farms = [farmSprite('#a8453c', '#c98a68'), farmSprite('#4d5570', '#e3cfae')];
  const mill = millSprite();
  const bale = baleSprite();
  const post = postSprite();
  const cloud = cloudSprite('#f3eef2', '#b9aec4');

  const sunny = ['#4f86c6', '#699bd0', '#86b0da', '#a8c6df', '#c9d9dc', '#e6e0c6', '#f5dfa8'];
  const grey = ['#626874', '#707682', '#7f848f', '#8e929b', '#9da0a7', '#aaacb0', '#b4b5b6'];
  /** Wetness in a few steps, so the colours can be worked out once. */
  const wetness = () => Math.round((scenery.wet ?? 0) * 8) / 8;
  const sky = (ctx: Ctx, horizon: number, shift: number, time: number) => {
    const wet = wetness();
    bandedSky(ctx, horizon, sunny.map((c, i) => mix(c, grey[i], wet)));
    drawClouds(ctx, cloud, shift, time, [
      { y: 2, speed: 3, parallax: 0.1, count: 5, scale: 1.4 },
      { y: 36, speed: 6, parallax: 0.2, count: 6, scale: 0.9 },
      { y: 66, speed: 2, parallax: 0.25, count: 5, scale: 0.5 },
    ]);
    // Rain clouds: the white ones go dull.
    if (wet > 0) rect(ctx, 0, 0, W, horizon, `rgba(96,101,112,${wet * 0.55})`);
    // Far tree lines on a dead flat horizon
    for (let i = 0; i < 70; i++) {
      const x = wrapX(i * 7.6 - shift * 0.3, 20);
      const tall = hash(i) > 0.7;
      const h = tall ? 7 + hash(i + 5) * 7 : 3 + hash(i + 5) * 3;
      rect(ctx, x, horizon - h, tall ? 3 : 8, h, '#6d7a86');
    }
    // A village church
    const cx = wrapX(344 - shift * 0.3, 20);
    rect(ctx, cx, horizon - 18, 7, 18, '#5d6275');
    poly(ctx, [[cx - 1, horizon - 18], [cx + 3.5, horizon - 30], [cx + 8, horizon - 18]], '#4a4a62');
    rect(ctx, cx + 7, horizon - 9, 16, 9, '#5d6275');
    // Murk along the horizon when it rains.
    if (wet > 0) rect(ctx, 0, horizon - 16, W, 16, `rgba(170,172,178,${wet * 0.55})`);
  };

  const row = (ctx: Ctx, r: Row) => {
    const { y, scale, cx, worldZ, z } = r;
    const at = (m: number) => Math.round(cx + m * scale);
    const wet = wetness();
    const damp = (color: string, to = '#4a4238', much = 0.45) => (wet ? mix(color, to, wet * much) : color);
    const span = (a: number, b: number, color: string) => {
      const x0 = Math.max(0, a);
      const x1 = Math.min(W, b);
      if (x1 > x0) rect(ctx, x0, y, x1 - x0, 1, color);
    };
    const furrow = Math.floor(worldZ / 2) % 2;
    // Each side of the road gets its own patchwork of fields.
    const left = FIELDS[Math.floor(hash(Math.floor(worldZ / 34)) * FIELDS.length)][furrow];
    const right = FIELDS[Math.floor(hash(Math.floor((worldZ + 17) / 47) + 31) * FIELDS.length)][furrow];
    span(0, at(-ROAD_HALF - 1), damp(left));
    span(at(ROAD_HALF + 1), W, damp(right));
    // Dirt verges
    const verge = damp(furrow ? '#9c7d58' : '#8f7250', '#4f3d2a', 0.7);
    span(at(-ROAD_HALF - 1), at(-ROAD_HALF), verge);
    span(at(ROAD_HALF), at(ROAD_HALF + 1), verge);

    const roadLeft = at(-ROAD_HALF);
    const roadRight = at(ROAD_HALF);
    if (z > 22) {
      // Too far to resolve single stones.
      span(roadLeft, roadRight, damp(Math.floor(worldZ / 1.4) % 2 ? '#88828f' : '#7e7886', '#6b5438', 0.7));
      return;
    }
    // Mud fills the joints.
    span(roadLeft, roadRight, damp('#47404f', '#5e4526', 0.95));
    const course = Math.floor(worldZ / COBBLE_D);
    if (worldZ / COBBLE_D - course < 0.14) return;
    const offset = course % 2 ? COBBLE_W / 2 : 0;
    for (let m = -ROAD_HALF - offset; m < ROAD_HALF; m += COBBLE_W) {
      const column = Math.round((m + offset) / COBBLE_W);
      const a = Math.max(roadLeft, at(m));
      const b = Math.min(roadRight, at(m + COBBLE_W) - Math.max(1, Math.round(scale * 0.04)));
      const stone = Math.floor(hash((course % 997) * 13 + column) * STONES.length);
      // The crown of the road is worn lighter.
      const color = Math.abs(m) < 0.6 && stone === 3 ? STONES[2] : STONES[stone];
      // Smeared over towards the sides, where the mud washes in.
      span(a, b, damp(color, '#6b5033', Math.abs(m) > 1.5 && hash(course * 7 + column) > 0.4 ? 0.9 : 0.4));
    }
    if (wet > 0.4) {
      // Puddles in the ruts, holding a bit of the grey sky.
      const patch = Math.floor(worldZ / 2.6);
      const into = worldZ / 2.6 - patch;
      for (const side of [-1, 1]) {
        const h = hash(patch * 3 + side);
        if (h < 0.55) continue;
        const half = (0.35 + h * 0.5) * Math.sin(into * Math.PI) * wet;
        const middle = side * (1.5 + h);
        span(at(middle - half), at(middle + half), '#6e5a40');
        span(at(middle - half * 0.6), at(middle + half * 0.6), '#9a9ba0');
      }
    }
  };

  const props = (slot: number): Prop[] => {
    const h = hash(slot + 100);
    const out: Prop[] = [{ sprite: post, lateral: slot % 2 ? 4.4 : -4.4, width: 0.28, height: 0.85 }];
    const stretch = Math.floor(slot / 12) % 4;
    // Avenues of poplars come and go.
    if (stretch === 1) {
      out.push({ sprite: poplar, lateral: -5.5, width: 2, height: 8 }, { sprite: poplar, lateral: 5.5, width: 2, height: 8 });
    } else if (h > 0.82) {
      out.push({ sprite: poplar, lateral: h > 0.91 ? 7 : -8, width: 2.1, height: 8.4 });
    }
    if (slot % 11 === 4) {
      out.push({ sprite: farms[slot % 2], lateral: slot % 22 === 4 ? -16 : 15, width: 11, height: 6 });
    }
    if (slot % 17 === 9) {
      out.push({ sprite: mill, lateral: slot % 34 === 9 ? 13 : -14, width: 6, height: 10, animate: sails });
    }
    if (slot % 5 === 2 && stretch !== 1) out.push({ sprite: bale, lateral: (h > 0.5 ? 1 : -1) * (7 + h * 6), width: 1.8, height: 1.35 });
    return out;
  };

  const scenery: Scenery = { id: 'cobbles', name: 'Cobble Classic', crr: 0.012, shake: 1, spacing: 9, wet: 0, drawSky: sky, drawRow: row, props };
  return scenery;
}
