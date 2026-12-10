/** The velodrome where the Cobble Classic ends: seen from the road, then banked concrete and the line. */
import type { Project } from '../antics';
import { drawText } from '../font';
import { banking } from '../finale';
import type { Ctx, Pt } from '../pixel';
import { H, W, disc, hash, line, makeSprite, poly, rect } from '../pixel';
import { bandedSky, wrapX } from './common';
import { drawPennant } from './sprites';
import type { Prop, Scenery } from './types';

/** Metres from the camera to the rider. */
const RIDER_Z = 5;
import { SKINS } from '../people';

/** Spring crowd: mostly dark coats with some colour. */
const CROWD = ['#2f3446', '#44414f', '#23222b', '#8b2f38', '#2b6fb3', '#e8e4da', '#e0b93a', '#3f6b4a', '#2f3446', '#c8385a'];
const CONCRETE = [
  ['#b7a794', '#bfb09d', '#c6b8a5', '#cdc0ae', '#d3c7b6', '#d9cebe'],
  ['#b2a290', '#baab99', '#c1b3a1', '#c8bbaa', '#cec2b2', '#d4c9ba'],
];
const WET_CONCRETE = [
  ['#837a72', '#8a827a', '#918a82', '#98928a', '#9f9a93', '#a6a29c'],
  ['#7f766f', '#867e77', '#8d867f', '#948e87', '#9b9690', '#a29e99'],
];

function drawVelodromeSky(ctx: Ctx, horizon: number, wet: number): void {
  bandedSky(ctx, horizon, wet > 0.5
    ? ['#6f7580', '#7d838d', '#8c9199', '#9b9fa5', '#aaadb1', '#b7b9bb']
    : ['#3f6f9e', '#5b86ad', '#7da0b9', '#a2bac5', '#c8cfc9', '#e6dcc4']);
}

function bareTree(ctx: Ctx, x: number, base: number, height: number): void {
  rect(ctx, x, base - height * 0.5, 2, height * 0.5, '#4a4038');
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.26;
    const reach = height * (0.45 + hash(i + x) * 0.2);
    line(ctx, [x + 1, base - height * 0.45], [x + 1 + Math.cos(a) * reach, base - height * 0.45 + Math.sin(a) * reach], 1, '#5a5048');
  }
}

function floodlight(ctx: Ctx, x: number, base: number, height: number): void {
  rect(ctx, x, base - height, 2, height, '#2b2a33');
  rect(ctx, x - 7, base - height - 7, 16, 8, '#2b2a33');
  for (let row = 0; row < 2; row++) {
    for (let k = 0; k < 5; k++) rect(ctx, x - 6 + k * 3, base - height - 6 + row * 3, 2, 2, '#f2eed6');
  }
}

/** Height of the banking at its top, when fully steep, metres. */
const RISE = 4.5;
const CAM_HEIGHT = 2.2;
const FOCAL = 240;

export interface Velodrome extends Scenery {
  /** Metres from the rider to the finish line. */
  toLine: number;
  /** Metres right of the track's middle where the rider is. */
  riderAt: number;
  /** Height of the surface above where the rider is, for a point this far ahead and to the side. */
  lift(ahead: number, lateral: number): number;
  drawGround(ctx: Ctx, horizon: number, travelled: number, centre: (y: number) => number): void;
}

/**
 * A four-cornered fill for the track: hard pixel edges like `poly`, but clipped
 * to the screen and painted in one call, since a frame has hundreds of them.
 */
function quad(ctx: Ctx, pts: Pt[], color: string): void {
  const top = Math.max(0, Math.floor(Math.min(pts[0][1], pts[1][1], pts[2][1], pts[3][1])));
  const bottom = Math.min(H + 4, Math.ceil(Math.max(pts[0][1], pts[1][1], pts[2][1], pts[3][1])));
  ctx.beginPath();
  for (let y = top; y <= bottom; y++) {
    const sy = y + 0.5;
    let left = Infinity;
    let right = -Infinity;
    for (let i = 0; i < 4; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % 4];
      if ((y1 <= sy && y2 > sy) || (y2 <= sy && y1 > sy)) {
        const x = x1 + ((sy - y1) / (y2 - y1)) * (x2 - x1);
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
    const x0 = Math.max(0, Math.round(left));
    const x1 = Math.min(W, Math.max(x0 + 1, Math.round(right)));
    if (right >= 0 && x0 < W) ctx.rect(x0, y, x1 - x0, 1);
  }
  ctx.fillStyle = color;
  ctx.fill();
}

/** A bay of the covered grandstand: crowd on the terrace, white pillar, flat roof. */
function standSprite(seed: number): HTMLCanvasElement {
  return makeSprite(64, 56, (ctx) => {
    rect(ctx, 0, 8, 64, 40, '#2b2732');
    for (let row = 0; row < 5; row++) {
      const y = 16 + row * 7;
      for (let x = 1; x < 62; x += 5) {
        const h = hash(seed * 97 + row * 13 + x);
        if (h < 0.08) continue;
        const up = h > 0.75 ? 1 : 0;
        rect(ctx, x, y + 2 - up, 4, 5 + up, CROWD[Math.floor(h * 100) % CROWD.length]);
        const skin = SKINS[Math.floor(h * 977) % SKINS.length];
        rect(ctx, x + 1, y - 1 - up, 2, 3, skin);
        if (h > 0.88) {
          rect(ctx, x - 1, y - 3, 1, 4, skin);
          rect(ctx, x + 4, y - 3, 1, 4, skin);
        }
      }
    }
    // The terrace's front wall and rail.
    rect(ctx, 0, 48, 64, 8, '#d9d5cc');
    rect(ctx, 0, 48, 64, 2, '#8b8890');
    // Roof and the pillar that carries it.
    rect(ctx, 2, 6, 3, 42, '#e9e6df');
    rect(ctx, 0, 0, 64, 5, '#7e8089');
    rect(ctx, 0, 5, 64, 4, '#3d3d48');
  });
}

/** An advertising hoarding of our own making: no real sponsors. */
function boardSprite(text: string, back: string, ink: string): HTMLCanvasElement {
  return makeSprite(48, 13, (ctx) => {
    rect(ctx, 0, 0, 48, 13, back);
    rect(ctx, 0, 0, 48, 1, '#f4f1ea');
    drawText(ctx, text, 24, 3, { align: 'center', color: ink, shadow: back });
    // The cobblestone trim along the foot.
    for (let x = 0; x < 48; x += 4) rect(ctx, x, 11, 3, 2, '#8f8a8a');
  });
}

/** People and barriers on the grass in the middle. */
function infieldSprite(seed: number): HTMLCanvasElement {
  return makeSprite(64, 24, (ctx) => {
    for (let x = 2; x < 60; x += 6) {
      const h = hash(seed * 31 + x);
      if (h < 0.35) continue;
      rect(ctx, x, 7 + (h > 0.7 ? 0 : 2), 4, 12, CROWD[Math.floor(h * 100) % CROWD.length]);
      rect(ctx, x + 1, 3 + (h > 0.7 ? 0 : 2), 2, 4, SKINS[Math.floor(h * 977) % SKINS.length]);
    }
    rect(ctx, 0, 14, 64, 8, '#23222b');
    rect(ctx, 0, 14, 64, 1, '#c9c6cf');
    drawText(ctx, 'COBBLES', 32, 15, { align: 'center', color: '#f4f1ea', shadow: '#23222b' });
    for (let x = 3; x < 64; x += 20) rect(ctx, x, 21, 2, 3, '#8b8890');
  });
}

function tentSprite(): HTMLCanvasElement {
  return makeSprite(40, 32, (ctx) => {
    poly(ctx, [[0, 14], [20, 0], [40, 14]], '#1f1d26');
    rect(ctx, 2, 14, 36, 3, '#34313d');
    rect(ctx, 3, 17, 2, 15, '#6f6a7c');
    rect(ctx, 35, 17, 2, 15, '#6f6a7c');
    rect(ctx, 10, 21, 20, 11, '#4a4756');
  });
}

export function createVelodrome(): Velodrome {
  const stands = [standSprite(1), standSprite(2), standSprite(3)];
  const boards = [
    boardSprite('SPRINT', '#2b6fb3', '#f4f1ea'),
    boardSprite('WATTS', '#1f1d26', '#f4f1ea'),
    boardSprite('ALLEZ!', '#f4f1ea', '#1f1d26'),
    boardSprite('KM 0', '#2f9e68', '#f4f1ea'),
    boardSprite('TURBO', '#c8385a', '#f4f1ea'),
  ];
  const infield = [infieldSprite(1), infieldSprite(2)];
  const tent = tentSprite();

  const sky = (ctx: Ctx, horizon: number, shift: number, time: number) => {
    drawVelodromeSky(ctx, horizon, velodrome.wet ?? 0);
    const at = (x: number) => wrapX(x - shift * 0.5, 120);
    // Blocks of flats beyond the far side, one with a neon sunset painted on it.
    for (const [x, w, h] of [[10, 80, 30], [150, 64, 24], [330, 90, 34]]) {
      rect(ctx, at(x), horizon - 22 - h, w, h, '#b9b3ab');
      for (let wy = 4; wy < h - 4; wy += 7) {
        for (let wx = 4; wx < w - 4; wx += 8) rect(ctx, at(x) + wx, horizon - 22 - h + wy, 4, 3, '#5c6072');
      }
    }
    const wall = at(236);
    rect(ctx, wall, horizon - 76, 66, 54, '#3a2a6a');
    disc(ctx, wall + 33, horizon - 46, 20, 20, '#ffd23c');
    for (let k = 0; k < 5; k++) rect(ctx, wall + 12, horizon - 44 + k * 5, 42, 1 + (k >> 1), '#3a2a6a');
    rect(ctx, wall, horizon - 28, 66, 6, '#ff4fa3');
    // Bare spring trees.
    for (const x of [100, 124, 306, 440]) bareTree(ctx, at(x), horizon - 18, 30);
    // The bank of spectators round the far bend.
    rect(ctx, 0, horizon - 24, W, 24, '#4d6b47');
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 110; i++) {
        const x = wrapX(i * 4.5 - shift * 0.5 + (row % 2) * 2, 12);
        const h = hash(row * 131 + i);
        const bob = h > 0.6 && Math.sin(time * 9 + h * 40) > 0.4 ? 1 : 0;
        rect(ctx, x, horizon - 19 + row * 6 - bob, 3, 4, CROWD[Math.floor(h * 100) % CROWD.length]);
        rect(ctx, x + 1, horizon - 21 + row * 6 - bob, 1, 2, SKINS[Math.floor(h * 977) % SKINS.length]);
      }
    }
    rect(ctx, 0, horizon - 4, W, 4, '#2b6fb3');
    for (const x of [60, 280]) floodlight(ctx, at(x), horizon - 20, 74);
    for (const x of [130, 400]) drawPennant(ctx, at(x), horizon - 40, 18, 11, time, x);
  };

  /** The cross-section: flat infield, then curving up to the top of the track. */
  const profile = (lateral: number, steep: number) => Math.max(0, Math.min(1, (lateral + 5) / 11)) ** 1.4 * RISE * steep;

  const velodrome: Velodrome = {
    id: 'cobbles',
    name: 'Velodrome',
    crr: 0.004,
    shake: 0,
    spacing: 4,
    toLine: 100,
    riderAt: 0,
    drawSky: sky,
    drawRow() {},
    lift(ahead, lateral) {
      return profile(lateral, banking(velodrome.toLine - ahead)) - profile(velodrome.riderAt, banking(velodrome.toLine));
    },
    drawGround(ctx, horizon, travelled, centre) {
      const wet = velodrome.wet ?? 0;
      rect(ctx, 0, horizon, W, 160, '#4f7a3a');
      const corner = (z: number, lateral: number, extra = 0): [number, number] => {
        const scale = FOCAL / z;
        const y = horizon + CAM_HEIGHT * scale;
        return [centre(y) + lateral * scale, y - (velodrome.lift(z - RIDER_Z, lateral) + extra) * scale];
      };
      const band = (near: number, far: number, from: number, to: number, color: string) => {
        quad(ctx, [corner(far, from), corner(far, to), corner(near, to), corner(near, from)], color);
      };
      // Slices from far to near, thinner close to the camera.
      for (let far = 140; far > 2.5; ) {
        const near = Math.max(2.5, far / 1.14 - 0.05);
        const stripe = Math.floor((travelled + (near + far) / 2) / 3) % 2;
        const concrete = wet > 0.5 ? WET_CONCRETE : CONCRETE;
        band(near, far, -16, -8.4, stripe ? '#57843f' : '#4f7a3a');
        // The old cinder path inside, then the pale blue band at the foot of the track.
        band(near, far, -8.4, -6.5, stripe ? '#8a5a48' : '#845444');
        band(near, far, -6.5, -4.9, '#7cc0e8');
        // Concrete, lighter towards the top of the banking.
        concrete[stripe].forEach((tone, i) => band(near, far, -5 + i * 1.84, -5 + (i + 1) * 1.84 + 0.06, tone));
        band(near, far, -4.5, -4.38, '#2b2732'); // measurement line
        band(near, far, -3.5, -3.34, '#b8483f'); // sprinters' line
        // The pale panels painted along the finishing straight.
        const short = velodrome.toLine + RIDER_Z - (near + far) / 2;
        if (short > 4 && short < 66 && Math.floor(short / 7) % 2 === 0) band(near, far, -2.6, 2.6, stripe ? '#d9d8d4' : '#d4d3cf');
        // Behind the top of the track: the foot of the stand, not grass.
        band(near, far, 5.9, 40, '#55505c');
        // The rail and the wall along the top.
        quad(ctx, [corner(far, 6, 0.9), corner(near, 6, 0.9), corner(near, 6), corner(far, 6)], stripe ? '#e4e0d6' : '#d8d4ca');
        quad(ctx, [corner(far, 6, 1.1), corner(near, 6, 1.1), corner(near, 6, 0.9), corner(far, 6, 0.9)], '#77757f');
        // The finish line, in whichever slice it falls.
        const line = RIDER_Z + velodrome.toLine;
        if (line >= near && line < far) {
          band(line - 0.5, line + 0.5, -5, 6, '#f7f5ef');
          band(line - 0.1, line + 0.1, -5, 6, '#1f1d26');
        }
        far = near;
      }
      // Banked up, the nearest slice ends above the bottom of the screen: carry the track on down.
      const skirt = (from: number, to: number, color: string) => {
        const a = corner(2.5, from);
        const b = corner(2.5, to);
        quad(ctx, [a, b, [b[0] + (to + 1) * 20, 300], [a[0] + (from + 1) * 20, 300]], color);
      };
      (wet > 0.5 ? WET_CONCRETE : CONCRETE)[0].forEach((tone, i) => skirt(-5 + i * 1.84, -5 + (i + 1) * 1.84 + 0.06, tone));
      skirt(-6.5, -4.9, '#7cc0e8');
      skirt(-8.4, -6.5, '#845444');
      skirt(5.9, 40, '#55505c');
    },
    props(slot: number): Prop[] {
      const out: Prop[] = [
        { sprite: stands[slot % 3], lateral: 10.8, width: 7.2, height: 6.4 },
        { sprite: boards[slot % boards.length], lateral: 6.4, width: 4, height: 1.1 },
      ];
      if (slot % 2 === 0) out.push({ sprite: infield[(slot / 2) % 2], lateral: -10.5, width: 5, height: 1.9 });
      if (slot % 9 === 4) out.push({ sprite: tent, lateral: -14, width: 5, height: 4 });
      return out;
    },
  };
  return velodrome;
}

/** The finish gantry over the line. Drawn only while it is still ahead. */
export function drawArch(ctx: Ctx, project: Project, metres: number, label: string): void {
  const z = RIDER_Z + metres;
  if (z < 6 || z > 140) return;
  const scale = FOCAL / z;
  const left = project(z, -5.4);
  const right = project(z, 6);
  const top = Math.min(left.y, right.y) - 4.4 * scale;
  const post = Math.max(1, Math.round(scale * 0.3));
  rect(ctx, left.x - post / 2, top, post, left.y - top, '#2b2a33');
  rect(ctx, right.x - post / 2, top, post, right.y - top, '#2b2a33');
  const width = right.x - left.x;
  const height = Math.max(3, 1.3 * scale);
  rect(ctx, left.x, top, width, height, '#1f1d26');
  rect(ctx, left.x + width * 0.3, top + 1, width * 0.4, height - 2, '#f4f1ea');
  const size = Math.min(3, Math.floor((width * 0.4) / (label.length * 6.5)));
  if (size >= 1 && height >= 9) {
    const y = top + (height - 7 * size) / 2;
    drawText(ctx, label, left.x + width / 2, y, { scale: size, align: 'center', color: '#1f1d26', shadow: '#f4f1ea' });
  }
  if (width > 150 && height >= 9) {
    drawText(ctx, 'SPRINT', left.x + width * 0.15, top + height / 2 - 3, { align: 'center', color: '#f4f1ea' });
    drawText(ctx, 'KM 0', left.x + width * 0.85, top + height / 2 - 3, { align: 'center', color: '#f4f1ea' });
  }
}

/** The boards counting down the last metres, on the inside of the track. */
export function drawMarkers(ctx: Ctx, project: Project, toLine: number): void {
  for (const metres of [75, 50, 25]) {
    const z = RIDER_Z + toLine - metres;
    if (z < 6 || z > 90) continue;
    const scale = FOCAL / z;
    const foot = project(z, -5.6);
    rect(ctx, foot.x, foot.y - 2 * scale, Math.max(1, scale * 0.12), 2 * scale, '#2b2a33');
    const w = Math.max(3, 1.6 * scale);
    const h = Math.max(3, 1 * scale);
    rect(ctx, foot.x - w / 2, foot.y - 2 * scale - h, w, h, '#2b4f8f');
    if (h >= 9) drawText(ctx, `${metres}`, foot.x, foot.y - 2 * scale - h / 2 - 3, { align: 'center', color: '#ffffff' });
  }
}

/**
 * The velodrome as seen from the road: low concrete walls either side of the way
 * in, the grass beyond, the long grandstand across it and the floodlights.
 */
export function drawStadium(ctx: Ctx, x: number, base: number, scale: number): void {
  const m = (value: number) => value * scale;
  const box = (left: number, bottom: number, width: number, height: number, color: string) =>
    rect(ctx, x + m(left), base - m(bottom + height), Math.max(1, m(width)), Math.max(1, m(height)), color);
  // Flats behind, with rows of windows
  for (const [left, width, height] of [[-44, 24, 11], [-14, 20, 9], [16, 30, 13]]) {
    box(left, 3, width, height, '#6f6a70');
    for (let i = 1; i < width - 1; i += 2.4) {
      for (let j = 6; j < height + 1; j += 2.2) box(left + i, j, 1, 0.9, '#b9b6a8');
    }
  }
  for (const side of [-1, 1]) {
    box(side * 24 - 0.25, 0, 0.5, 24, '#2b2a33');
    box(side * 24 - 2.4, 23, 4.8, 2.4, '#2b2a33');
    for (let k = 0; k < 5; k++) box(side * 24 - 2 + k * 0.9, 23.8, 0.55, 0.9, '#f2eed6');
  }
  // A big tree at the left end
  for (const [dx, dy, r] of [[-31, 9, 5], [-28, 12, 4], [-34, 7, 4]]) {
    disc(ctx, x + m(dx), base - m(dy), m(r), m(r * 1.1), '#2f4033');
  }
  // The long grandstand under its flat roof
  box(-23, 2.2, 46, 5, '#35333d');
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 52; i++) {
      box(-22.4 + i * 0.86 + (row % 2) * 0.3, 2.8 + row * 1.2, 0.42, 0.6, CROWD[Math.floor(hash(row * 57 + i) * CROWD.length)]);
    }
  }
  for (let k = -22; k <= 22; k += 5.5) box(k, 2.2, 0.35, 5.6, '#d9d5cc');
  box(-24, 7.8, 48, 1.3, '#23222b');
  box(-23, 1.4, 46, 0.9, '#d9d5cc');
  box(-8, 9.1, 16, 2, '#f4f1ea');
  const size = Math.floor(m(16) / 58);
  if (size >= 1) {
    drawText(ctx, 'VELODROME', x, base - m(10.1) - 3.5 * Math.min(size, 3), {
      scale: Math.min(size, 3),
      align: 'center',
      color: '#1f1d26',
      shadow: '#f4f1ea',
    });
  }
  // The grass in the middle, then the near wall of the track and the opening in it
  box(-40, 0, 80, 1.5, '#4f7a3a');
  box(-0.1, 0, 0.2, 1.5, '#e9e6df');
  for (const side of [-1, 1]) {
    const from = side < 0 ? -22 : 4;
    box(from, 0, 18, 1.1, '#a9a39a');
    box(from, 1.1, 18, 0.18, '#3a4a6b');
    for (let k = 1; k < 18; k += 3) box(from + k, 0, 0.12, 1.1, '#87827a');
  }
}

/** The last stretch of road before the way in: dark asphalt between low concrete walls. */
export function drawEntry(ctx: Ctx, project: Project, from: number, to: number): void {
  let far = to;
  while (far > from + 0.2) {
    const near = Math.max(from, far / 1.18);
    for (const side of [-1, 1]) {
      const a = project(far, side * 4.2);
      const b = project(near, side * 4.2);
      const tall = (z: number) => (1.1 * FOCAL) / z;
      quad(ctx, [[a.x, a.y - tall(far)], [b.x, b.y - tall(near)], [b.x, b.y], [a.x, a.y]], Math.floor(far / 3) % 2 ? '#a9a39a' : '#98928a');
      quad(ctx, [[a.x, a.y - tall(far) * 1.14], [b.x, b.y - tall(near) * 1.14], [b.x, b.y - tall(near)], [a.x, a.y - tall(far)]], '#3a4a6b');
    }
    far = near;
  }
}
