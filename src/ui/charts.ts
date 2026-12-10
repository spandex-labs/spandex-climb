/** Low-resolution result charts in the same pixel style as the ride. */
import { drawText } from '../game/font';
import { makeSprite, rect } from '../game/pixel';
import { formatTime, ZONES } from '../workout/metrics';

const W = 420;

export function zoneChart(zoneSeconds: number[]): HTMLCanvasElement {
  const canvas = makeSprite(W, ZONES.length * 12 + 4, (ctx) => {
    rect(ctx, 0, 0, W, ZONES.length * 12 + 4, '#1b0f3d');
    const max = Math.max(1, ...zoneSeconds);
    ZONES.forEach((z, i) => {
      const y = 4 + i * 12;
      drawText(ctx, z.name, 4, y, { shadow: null });
      const w = Math.round((zoneSeconds[i] / max) * 250);
      rect(ctx, 90, y - 1, w, 9, z.color);
      drawText(ctx, formatTime(zoneSeconds[i]), 96 + w, y, { shadow: null });
    });
  });
  canvas.className = 'chart';
  return canvas;
}
