/** The level on the ride screen: a bar up the left edge that fills as the ride earns glitter. */
import { drawText, textWidth } from '../game/font';
import { rect, type Ctx } from '../game/pixel';
import type { Level } from '../workout/levels';

export interface MeterInfo {
  now: Level;
  /** Share of the bar that was there before this ride, 0 to 1. Nothing once a level has been won. */
  began: number;
  /** Seconds since a level was won in this ride, if one was. */
  since: number | null;
}

const BOTTOM = 210;
/** How long the new level is announced. */
const NEWS = 6;

export function drawLevelMeter(ctx: Ctx, { now, began, since }: MeterInfo, top: number, time: number): void {
  const x = 5;
  const w = 7;
  const y = top + 11;
  const h = BOTTOM - y;
  const filled = Math.round((h - 2) * Math.min(1, now.into / now.needed));
  const start = Math.round((h - 2) * Math.min(1, began));
  rect(ctx, x, y, w, h, '#140a2e');
  rect(ctx, x, y, w, 1, '#14d9c4');
  rect(ctx, x, BOTTOM - 1, w, 1, '#ff3fa4');
  // Quarter marks, then what was there before the ride, then what the ride has added.
  for (const q of [0.25, 0.5, 0.75]) rect(ctx, x + w, y + Math.round(h * q), 2, 1, '#b6a4e0');
  rect(ctx, x + 1, BOTTOM - 1 - filled, w - 2, filled, '#ffe14d');
  if (start > 0) rect(ctx, x + 1, BOTTOM - 1 - Math.min(start, filled), w - 2, Math.min(start, filled), '#14d9c4');
  // Where the rider is now.
  const at = BOTTOM - 1 - filled;
  rect(ctx, x + w, at, 1, 1, '#ffffff');
  rect(ctx, x + w + 1, at - 1, 1, 3, '#ffffff');
  rect(ctx, x + w + 2, at - 2, 1, 5, '#ffffff');
  if (filled > start && Math.floor(time * 2) % 2) rect(ctx, x + 2, at, 2, 1, '#ffffff');
  drawText(ctx, String(now.level + 1), x, top, { color: '#b6a4e0' });
  drawText(ctx, String(now.level), x, BOTTOM + 2, { color: '#ffe14d' });

  if (since !== null && since < NEWS) {
    const lines = [`LEVEL ${now.level}!`, now.name.toUpperCase()];
    const width = Math.max(...lines.map((l) => textWidth(l))) + 10;
    rect(ctx, x + 12, y, width, 26, 'rgba(20,10,46,0.82)');
    rect(ctx, x + 12, y, width, 1, '#ffe14d');
    drawText(ctx, lines[0], x + 17, y + 4, { color: Math.floor(time * 4) % 2 ? '#ffe14d' : '#ffffff' });
    drawText(ctx, lines[1], x + 17, y + 15, { color: '#14d9c4' });
  }
}
