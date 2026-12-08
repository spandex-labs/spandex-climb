/** Low-resolution result charts in the same pixel style as the ride. */
import { drawText } from '../game/font';
import { line, makeSprite, rect } from '../game/pixel';
import { downsample, formatTime, mean, ZONES, zoneIndex } from '../workout/metrics';
import type { Sample } from '../workout/types';

const W = 420;
const H = 130;
const LEFT = 26;

export function powerChart(samples: Sample[], ftp: number): HTMLCanvasElement {
  const canvas = makeSprite(W, H + 12, (ctx) => {
    rect(ctx, 0, 0, W, H + 12, '#1b0f3d');
    if (!samples.length) return;
    const peak = samples.reduce((m, s) => Math.max(m, s.power, s.target ?? 0), ftp);
    const top = Math.ceil((peak * 1.08) / 100) * 100;
    const y = (v: number) => Math.round(H - (v / top) * (H - 4));
    for (let v = 100; v < top; v += 100) {
      rect(ctx, LEFT, y(v), W - LEFT, 1, '#35236b');
      drawText(ctx, String(v), LEFT - 3, y(v) - 3, { align: 'right', color: '#b6a4e0', shadow: null });
    }
    const width = W - LEFT;
    const groups = downsample(samples, width);
    const colWidth = width / groups.length;
    let previousTarget: [number, number] | null = null;
    let previousHr: [number, number] | null = null;
    for (let c = 0; c < groups.length; c++) {
      const slice = groups[c];
      const avg = mean(slice.map((s) => s.power));
      const x = LEFT + c * colWidth;
      rect(ctx, x, y(avg), Math.ceil(colWidth), H - y(avg), ZONES[zoneIndex(avg / ftp)].color);
      const target = slice[slice.length - 1].target;
      if (target !== null) {
        const point: [number, number] = [x + colWidth / 2, y(target)];
        if (previousTarget) line(ctx, previousTarget, point, 1, '#ffffff');
        previousTarget = point;
      } else previousTarget = null;
      const hr = slice[slice.length - 1].heartRate;
      if (hr) {
        // Heart rate shares the axis, read as beats per minute.
        const point: [number, number] = [x + colWidth / 2, y(Math.min(top, hr))];
        if (previousHr) line(ctx, previousHr, point, 1, '#ff5d8f');
        previousHr = point;
      }
    }
    for (let x = LEFT; x < W; x += 6) rect(ctx, x, y(ftp), 3, 1, '#ffe14d');
    drawText(ctx, '0:00', LEFT, H + 3);
    drawText(ctx, 'WHITE: TARGET  PINK: HR  DASHED: FTP', (W + LEFT) / 2, H + 3, { align: 'center', color: '#b6a4e0' });
    drawText(ctx, formatTime(samples.length), W - 2, H + 3, { align: 'right' });
  });
  canvas.className = 'chart';
  return canvas;
}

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
