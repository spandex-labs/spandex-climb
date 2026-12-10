/** The level on the ride screen: a bar up the left edge that fills as the ride earns glitter. */
import { drawText, textWidth } from '../game/font';
import { H, W, hash, poly, rect, type Ctx } from '../game/pixel';
import type { Level } from '../workout/levels';

export interface MeterInfo {
  now: Level;
  /** Share of the bar that was there before this ride, 0 to 1. Nothing once a level has been won. */
  began: number;
  /** Seconds since a level was won in this ride, if one was. */
  since: number | null;
}

const BOTTOM = 208;
/** How long the new level is announced, and the glitter falls. */
const NEWS = 7;
/** From this share on, the bar blinks: nearly there. */
const NEARLY = 0.9;
const GLITTER = ['#ffe14d', '#ff3fa4', '#14d9c4', '#ffffff', '#b57bff'];

/** Glitter falling over the whole picture. */
export function drawGlitter(ctx: Ctx, time: number, pieces = 110): void {
  for (let i = 0; i < pieces; i++) {
    const x = Math.round((hash(i) * W + Math.sin(time * 2 + i) * 6 + W) % W);
    const y = Math.round((hash(i + 300) * H + time * (28 + hash(i + 600) * 40)) % H);
    const color = GLITTER[i % GLITTER.length];
    if ((Math.floor(time * 8) + i) % 5 === 0) {
      // A glint now and then.
      rect(ctx, x - 2, y, 5, 1, '#ffffff');
      rect(ctx, x, y - 2, 1, 5, '#ffffff');
    } else rect(ctx, x, y, 2, 2, color);
  }
}

export function drawLevelMeter(ctx: Ctx, { now, began, since }: MeterInfo, top: number, time: number): void {
  const x = 4;
  const w = 15;
  const y = top + 11;
  const h = BOTTOM - y;
  const share = Math.min(1, now.into / now.needed);
  const filled = Math.round((h - 2) * share);
  const start = Math.round((h - 2) * Math.min(1, began));
  const blink = share >= NEARLY && Math.floor(time * 3) % 2 === 0;
  rect(ctx, x - 1, y - 1, w + 2, h + 2, blink ? '#ffffff' : '#140a2e');
  rect(ctx, x, y, w, h, '#140a2e');
  rect(ctx, x, y, w, 1, '#14d9c4');
  rect(ctx, x, BOTTOM - 1, w, 1, '#ff3fa4');
  // Quarter marks, then what was there before the ride, then what the ride has added.
  for (const q of [0.25, 0.5, 0.75]) rect(ctx, x + w + 1, y + Math.round(h * q), 2, 1, '#b6a4e0');
  rect(ctx, x + 1, BOTTOM - 1 - filled, w - 2, filled, blink ? '#ffffff' : '#ffe14d');
  if (start > 0) rect(ctx, x + 1, BOTTOM - 1 - Math.min(start, filled), w - 2, Math.min(start, filled), '#14d9c4');
  // Three arrows climbing from the bottom of the bar to its top, over and over.
  for (let i = 0; i < 3; i++) {
    const at = Math.round(BOTTOM - 8 - ((time * 0.35 + i / 3) % 1) * (h - 12));
    const inside = at > BOTTOM - 1 - filled;
    poly(ctx, [[x + 2, at + 5], [x + 7.5, at], [x + 13, at + 5]], inside ? '#140a2e' : '#ffe14d');
  }
  // Where the rider is now.
  const at = BOTTOM - 1 - filled;
  rect(ctx, x + w + 1, at, 1, 1, '#ffffff');
  rect(ctx, x + w + 2, at - 1, 1, 3, '#ffffff');
  rect(ctx, x + w + 3, at - 2, 1, 5, '#ffffff');
  drawText(ctx, String(now.level + 1), x + 2, top, { color: '#b6a4e0' });
  drawText(ctx, String(now.level), x + 2, BOTTOM + 3, { color: '#ffe14d' });

  if (since !== null && since < NEWS) {
    drawGlitter(ctx, since);
    const lines = [`LEVEL ${now.level}!`, now.name.toUpperCase()];
    const width = Math.max(...lines.map((l) => textWidth(l))) + 10;
    rect(ctx, x + 22, y, width, 26, 'rgba(20,10,46,0.9)');
    rect(ctx, x + 22, y, width, 1, '#ffe14d');
    drawText(ctx, lines[0], x + 27, y + 4, { color: Math.floor(since * 4) % 2 ? '#ffe14d' : '#ffffff' });
    drawText(ctx, lines[1], x + 27, y + 15, { color: '#14d9c4' });
  }
}
