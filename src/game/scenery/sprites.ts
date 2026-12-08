/** Roadside furniture shared by the mountain and city sceneries. */
import { drawText, textWidth } from '../font';
import type { Ctx } from '../pixel';
import { disc, hash, makeSprite, poly, rect } from '../pixel';
import type { Prop } from './types';

export function pine(dark: string, light: string): HTMLCanvasElement {
  return makeSprite(32, 64, (ctx) => {
    rect(ctx, 14, 52, 4, 12, '#5b4033');
    for (let i = 0; i < 5; i++) {
      const y = 4 + i * 10;
      const half = 5 + i * 2.4;
      poly(ctx, [[16, y - 4], [16 + half, y + 14], [16 - half, y + 14]], dark);
      poly(ctx, [[16, y - 4], [16, y + 12], [16 - half + 2, y + 12]], light);
    }
  });
}

/** Round-crowned tree, e.g. a plane tree or an orchard tree. */
export function broadleaf(dark: string, light: string, fruit = ''): HTMLCanvasElement {
  return makeSprite(40, 48, (ctx) => {
    rect(ctx, 18, 28, 4, 20, '#8a7a5c');
    disc(ctx, 20, 18, 18, 16, dark);
    disc(ctx, 16, 14, 12, 10, light);
    for (let i = 0; i < 40; i++) rect(ctx, 5 + hash(i) * 30, 5 + hash(i + 7) * 26, 2, 1, i % 2 ? light : '#2f5540');
    if (fruit) for (let i = 0; i < 14; i++) rect(ctx, 6 + hash(i + 30) * 28, 8 + hash(i + 60) * 22, 2, 2, fruit);
  });
}

export function vine(): HTMLCanvasElement {
  return makeSprite(32, 20, (ctx) => {
    rect(ctx, 4, 6, 2, 14, '#6b4c38');
    rect(ctx, 26, 6, 2, 14, '#6b4c38');
    for (let i = 0; i < 4; i++) disc(ctx, 5 + i * 7, 9, 5, 6, i % 2 ? '#5f8f3a' : '#78a844');
    for (let i = 0; i < 6; i++) rect(ctx, 5 + hash(i) * 22, 11 + hash(i + 4) * 4, 2, 3, '#5a2a68');
  });
}

export function rockFace(base: string, light: string, dark: string, cap: string): HTMLCanvasElement {
  return makeSprite(64, 56, (ctx) => {
    poly(ctx, [[0, 56], [2, 22], [14, 8], [26, 16], [38, 2], [52, 12], [62, 24], [64, 56]], base);
    poly(ctx, [[14, 8], [24, 56], [4, 56], [2, 22]], light);
    poly(ctx, [[38, 2], [52, 12], [46, 56], [34, 56]], dark);
    for (let i = 0; i < 26; i++) rect(ctx, 6 + hash(i) * 50, 18 + hash(i + 50) * 34, 3 + hash(i + 3) * 5, 1, dark);
    if (cap) {
      poly(ctx, [[2, 22], [14, 8], [26, 16], [38, 2], [52, 12], [62, 24], [50, 18], [38, 9], [27, 22], [14, 14]], cap);
    }
  });
}

export function boulder(color: string, light: string): HTMLCanvasElement {
  return makeSprite(32, 20, (ctx) => {
    disc(ctx, 16, 14, 15, 6, color);
    disc(ctx, 12, 10, 9, 6, color);
    disc(ctx, 11, 9, 6, 3, light);
  });
}

export function snowBank(): HTMLCanvasElement {
  return makeSprite(64, 28, (ctx) => {
    poly(ctx, [[0, 28], [4, 12], [20, 4], [36, 10], [50, 2], [64, 14], [64, 28]], '#eef4ff');
    poly(ctx, [[0, 28], [6, 22], [30, 18], [48, 22], [64, 20], [64, 28]], '#c3d3ee');
    for (let i = 0; i < 12; i++) rect(ctx, hash(i) * 60, 14 + hash(i + 9) * 12, 3, 1, '#9fb4d8');
  });
}

/** Yellow and black snow pole of a high mountain road. */
export function snowPole(): HTMLCanvasElement {
  return makeSprite(6, 36, (ctx) => {
    for (let i = 0; i < 9; i++) rect(ctx, 1, i * 4, 4, 4, i % 2 ? '#2a2438' : '#ffd23c');
  });
}

export function parapet(): HTMLCanvasElement {
  return makeSprite(48, 14, (ctx) => {
    rect(ctx, 0, 3, 48, 11, '#a8a29a');
    rect(ctx, 0, 1, 48, 3, '#d3cec2');
    for (let x = 0; x < 48; x += 9) rect(ctx, x, 5, 1, 9, '#77726c');
    for (let x = 4; x < 48; x += 11) rect(ctx, x, 9, 6, 1, '#77726c');
  });
}

export function house(wall: string, roof: string, shutter: string, chalet = false): HTMLCanvasElement {
  return makeSprite(80, 60, (ctx) => {
    rect(ctx, 8, 24, 64, 36, wall);
    poly(ctx, [[0, 28], [40, 2], [80, 28], [74, 30], [40, 8], [6, 30]], roof);
    poly(ctx, [[8, 28], [40, 8], [72, 28]], chalet ? '#8a5a38' : wall);
    if (chalet) {
      rect(ctx, 8, 40, 64, 3, '#5b3826');
      for (let x = 10; x < 72; x += 5) rect(ctx, x, 36, 1, 7, '#5b3826');
      rect(ctx, 8, 36, 64, 1, '#5b3826');
    }
    for (const x of [14, 34, 56]) {
      for (const y of [28, 46]) {
        rect(ctx, x, y, 10, 8, '#2f3b5c');
        rect(ctx, x - 3, y, 3, 8, shutter);
        rect(ctx, x + 10, y, 3, 8, shutter);
      }
    }
    rect(ctx, 34, 47, 11, 13, '#4a2f2a');
    if (chalet) for (const x of [14, 56]) for (let i = 0; i < 6; i++) rect(ctx, x + i * 2, 54, 2, 2, i % 2 ? '#ff4d5e' : '#3ddc97');
  });
}

export function church(wall: string, roof: string): HTMLCanvasElement {
  return makeSprite(64, 104, (ctx) => {
    rect(ctx, 4, 62, 34, 42, wall);
    poly(ctx, [[0, 64], [20, 46], [40, 64]], roof);
    rect(ctx, 36, 36, 22, 68, wall);
    rect(ctx, 48, 36, 10, 68, 'rgba(40,20,60,0.18)');
    poly(ctx, [[33, 38], [47, 0], [61, 38]], roof);
    rect(ctx, 46, 0, 2, 6, '#e8d070');
    disc(ctx, 47, 50, 5, 5, '#f4ead7');
    rect(ctx, 47, 46, 1, 5, '#2a2438');
    rect(ctx, 47, 50, 3, 1, '#2a2438');
    for (const y of [66, 82]) rect(ctx, 44, y, 6, 10, '#2f3b5c');
    for (const x of [10, 26]) rect(ctx, x, 74, 6, 12, '#2f3b5c');
    rect(ctx, 16, 90, 10, 14, '#4a2f2a');
  });
}

export function camper(stripe: string): HTMLCanvasElement {
  return makeSprite(64, 36, (ctx) => {
    rect(ctx, 2, 4, 56, 24, '#f2f0ea');
    rect(ctx, 46, 12, 16, 16, '#f2f0ea');
    rect(ctx, 2, 18, 60, 4, stripe);
    rect(ctx, 8, 8, 12, 8, '#2f3b5c');
    rect(ctx, 26, 8, 12, 8, '#2f3b5c');
    rect(ctx, 50, 14, 10, 7, '#8ec8ff');
    disc(ctx, 14, 29, 6, 6, '#1d1730');
    disc(ctx, 50, 29, 6, 6, '#1d1730');
    disc(ctx, 14, 29, 2, 2, '#b6b0c8');
    disc(ctx, 50, 29, 2, 2, '#b6b0c8');
  });
}

const SHIRTS = ['#ff3fa4', '#14d9c4', '#ffe14d', '#3fa9ff', '#ff4d5e', '#f4ecff'];

/** Small knots of fans; their arms are animated. */
export function fans(shirts: string[] = SHIRTS, seed = 0): HTMLCanvasElement {
  return makeSprite(48, 36, (ctx) => {
    for (let i = 0; i < 4; i++) {
      const x = 3 + i * 11 + Math.floor(hash(seed + i) * 3);
      const y = 8 + Math.floor(hash(seed + i + 40) * 5);
      const shirt = shirts[Math.floor(hash(seed + i + 80) * shirts.length)];
      disc(ctx, x + 3, y + 2, 3, 3, ['#f0c098', '#c98a68', '#8a5a40'][i % 3]);
      rect(ctx, x, y - 1, 7, 2, i % 2 ? '#5b4033' : '#e8d070');
      rect(ctx, x, y + 6, 7, 11, shirt);
      rect(ctx, x + 1, y + 17, 2, 36 - y - 17, '#2a2f52');
      rect(ctx, x + 4, y + 17, 2, 36 - y - 17, '#2a2f52');
    }
  });
}

export function cheer(ctx: Ctx, x: number, y: number, scale: number, time: number): void {
  if (scale < 5) return;
  for (let i = 0; i < 4; i++) {
    const up = Math.sin(time * 9 + i * 2.1 + x * 0.05) > 0;
    const ax = x + (-0.95 + i * 0.57) * scale;
    const ay = y - (up ? 1.75 : 1.35) * scale;
    rect(ctx, ax, ay, Math.max(1, scale * 0.07), (up ? 0.55 : 0.2) * scale, '#f0c098');
  }
}

const PENNANTS = ['#ff4fa3', '#14d9c4', '#ffe14d', '#9a6bff', '#ff8a3d'];

/** A triangular pennant in made-up colours, fluttering from a pole at (x, top). */
export function drawPennant(ctx: Ctx, x: number, top: number, w: number, h: number, time: number, which: number): void {
  if (w < 3) return;
  const wave = Math.sin(time * 6 + which) * h * 0.12;
  poly(ctx, [[x, top], [x + w, top + h / 2 + wave], [x, top + h]], PENNANTS[Math.abs(which) % PENNANTS.length]);
  poly(ctx, [[x, top + h * 0.32], [x + w * 0.55, top + h / 2 + wave * 0.55], [x, top + h * 0.68]], '#f4ecff');
}

export function pennant(lateral: number, which: number): Prop {
  return {
    sprite: stick(),
    lateral,
    width: 0.12,
    height: 3,
    animate: (ctx, x, y, scale, time) => drawPennant(ctx, x, y - 3 * scale, 1.5 * scale, 0.9 * scale, time, which),
  };
}

/** A flare held up in the crowd, pouring smoke. */
export function flare(lateral: number, color: string): Prop {
  return { sprite: stick(), lateral, width: 0.12, height: 3, animate: smoke(color) };
}

let stickSprite: HTMLCanvasElement | null = null;
const stick = () => (stickSprite ??= makeSprite(2, 48, (ctx) => rect(ctx, 0, 0, 2, 48, '#d8d4e4')));

export function smoke(color: string) {
  return (ctx: Ctx, x: number, y: number, scale: number, time: number): void => {
    for (let i = 0; i < 9; i++) {
      const t = (time * 0.6 + i / 9) % 1;
      ctx.globalAlpha = 0.65 * (1 - t);
      disc(ctx, x + Math.sin(i * 3 + time) * t * scale, y - (0.5 + t * 3.5) * scale, (0.25 + t * 0.8) * scale, (0.2 + t * 0.6) * scale, color);
    }
    ctx.globalAlpha = 1;
  };
}

/** Board with a few lines of pixel text on two posts. */
export function board(lines: string[], face: string, ink: string, edge: string): HTMLCanvasElement {
  const w = Math.max(...lines.map((l) => textWidth(l))) + 10;
  const h = lines.length * 10 + 5;
  return makeSprite(w, h + 14, (ctx) => {
    rect(ctx, 4, h, 3, 14, '#6f6a7c');
    rect(ctx, w - 7, h, 3, 14, '#6f6a7c');
    rect(ctx, 0, 0, w, h, edge);
    rect(ctx, 1, 1, w - 2, h - 2, face);
    lines.forEach((l, i) => drawText(ctx, l, w / 2, 4 + i * 10, { align: 'center', color: ink, shadow: null }));
  });
}

/** Finish gantry spanning the road. */
export function arch(title: string, subtitle: string, color: string): HTMLCanvasElement {
  const w = Math.max(textWidth(title, 2), textWidth(subtitle)) + 60;
  return makeSprite(w, 80, (ctx) => {
    rect(ctx, 0, 0, 10, 80, color);
    rect(ctx, w - 10, 0, 10, 80, color);
    rect(ctx, 0, 0, w, 32, color);
    rect(ctx, 3, 3, w - 6, 26, '#f4f0e8');
    drawText(ctx, title, w / 2, 6, { align: 'center', scale: 2, color: '#231250', shadow: null });
    drawText(ctx, subtitle, w / 2, 21, { align: 'center', color: '#e63946', shadow: null });
    for (let y = 36; y < 80; y += 8) {
      rect(ctx, 2, y, 6, 4, '#f4f0e8');
      rect(ctx, w - 8, y, 6, 4, '#f4f0e8');
    }
  });
}

/** Words painted on the road by fans, drawn one screen row at a time. */
export function paint(text: string, color: string): HTMLCanvasElement {
  return makeSprite(textWidth(text), 7, (ctx) => drawText(ctx, text, 0, 0, { color, shadow: null }));
}

export function sheep(): HTMLCanvasElement {
  return makeSprite(32, 24, (ctx) => {
    for (const x of [8, 13, 20, 24]) rect(ctx, x, 15, 2, 9, '#2a2438');
    disc(ctx, 16, 12, 12, 8, '#efeae0');
    disc(ctx, 12, 9, 6, 5, '#fffaf0');
    disc(ctx, 27, 9, 4, 5, '#2a2438');
  });
}

export function cow(): HTMLCanvasElement {
  return makeSprite(48, 32, (ctx) => {
    for (const x of [8, 14, 30, 36]) rect(ctx, x, 20, 3, 12, '#8a5a38');
    rect(ctx, 5, 8, 36, 15, '#c8935a');
    rect(ctx, 8, 8, 12, 6, '#e0b57c');
    rect(ctx, 37, 3, 11, 13, '#c8935a');
    rect(ctx, 41, 11, 7, 6, '#f0d8b8');
    rect(ctx, 38, 0, 2, 4, '#efeae0');
    rect(ctx, 45, 0, 2, 4, '#efeae0');
    rect(ctx, 30, 22, 5, 4, '#ffd23c'); // bell
  });
}

export function llama(): HTMLCanvasElement {
  return makeSprite(28, 40, (ctx) => {
    for (const x of [4, 8, 16, 20]) rect(ctx, x, 27, 2, 13, '#c9b79c');
    disc(ctx, 12, 23, 11, 7, '#efe2c8');
    rect(ctx, 18, 6, 6, 18, '#efe2c8');
    rect(ctx, 19, 4, 9, 7, '#efe2c8');
    rect(ctx, 19, 0, 2, 5, '#8a6a46');
    rect(ctx, 23, 0, 2, 5, '#8a6a46');
    rect(ctx, 25, 7, 3, 3, '#5b4033');
  });
}

/** A weather mast and station on the summit. */
export function drawMast(ctx: Ctx, x: number, base: number, s: number): void {
  rect(ctx, x - 9 * s, base - 5 * s, 18 * s, 5 * s, '#e8e6e0');
  rect(ctx, x - 6 * s, base - 7 * s, 6 * s, 2 * s, '#c8c4bc');
  const heights = [8, 6, 5, 5, 4, 4];
  let y = base - 5 * s;
  heights.forEach((h, i) => {
    const w = Math.max(1, (5 - i * 0.7) * s);
    y -= h * s;
    rect(ctx, x - w / 2, y, w, h * s + 1, i % 2 ? '#f4f0ea' : '#7a5ac8');
  });
  rect(ctx, x, y - 6 * s, Math.max(1, s * 0.5), 6 * s, '#5d6275');
}
