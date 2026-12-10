/** Pixel charts for the history. */
import { drawText } from '../game/font';
import { line, makeSprite, rect, type Ctx } from '../game/pixel';
import { type Effort, type Limit } from '../workout/analysis';
import { mean } from '../workout/metrics';

const W = 520;
const LEFT = 28;
const GRID = '#35236b';
const DIM = '#b6a4e0';

function chart(height: number, label: string, paint: (ctx: Ctx) => void): HTMLCanvasElement {
  const canvas = makeSprite(W, height, (ctx) => {
    rect(ctx, 0, 0, W, height, '#1b0f3d');
    paint(ctx);
  });
  canvas.className = 'chart';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', label);
  return canvas;
}

type Points = Pick<Effort, 'seconds' | 'watts'>[];

/** Best power against duration, the latter on a scale that gives short efforts room. */
export function curveChart(main: Points, other: Points, limit: Limit | null): HTMLCanvasElement {
  const H = 170;
  return chart(H + 14, 'Best power for each duration', (ctx) => {
    if (!main.length) return;
    const all = [...main, ...other];
    const top = Math.max(...all.map((p) => p.watts)) * 1.08;
    const longest = Math.max(60, ...all.map((p) => p.seconds));
    const x = (s: number) => LEFT + (Math.log(s) / Math.log(longest)) * (W - LEFT - 8);
    const y = (v: number) => Math.round(H - (v / top) * (H - 6));
    const step = top > 900 ? 200 : top > 400 ? 100 : 50;
    for (let v = step; v < top; v += step) {
      rect(ctx, LEFT, y(v), W - LEFT, 1, GRID);
      drawText(ctx, String(v), LEFT - 3, y(v) - 3, { align: 'right', color: DIM, shadow: null });
    }
    for (const s of [1, 5, 15, 60, 300, 1200, 3600, 10800]) {
      if (s > longest) continue;
      rect(ctx, x(s), 0, 1, H, GRID);
      drawText(ctx, s < 60 ? `${s}S` : s < 3600 ? `${s / 60}M` : `${s / 3600}H`, x(s), H + 4, { align: s === 1 ? 'left' : 'center', color: DIM });
    }
    if (limit) for (let px = x(120); px < W - 8; px += 6) rect(ctx, px, y(limit.cp), 3, 1, '#ffe14d');
    const trace = (points: Points, color: string, width: number) => {
      points.forEach((p, i) => {
        if (i) line(ctx, [x(points[i - 1].seconds), y(points[i - 1].watts)], [x(p.seconds), y(p.watts)], width, color);
        else if (points.length === 1) rect(ctx, x(p.seconds) - 1, y(p.watts) - 1, 3, 3, color);
      });
    };
    trace(other, '#8a6bb8', 1);
    trace(main, '#14d9c4', 2);
  });
}

/** One dot a ride, with the straight line through them once there are enough. */
export function dotChart(points: { time: number; value: number }[], label: string, digits = 1): HTMLCanvasElement {
  const H = 90;
  return chart(H + 14, label, (ctx) => {
    if (!points.length) return;
    const list = [...points].sort((a, b) => a.time - b.time);
    const [low, high] = [Math.min(...list.map((p) => p.value)), Math.max(...list.map((p) => p.value))];
    const pad = Math.max(10 ** -digits, (high - low) * 0.15);
    const [t0, t1] = [list[0].time, list[list.length - 1].time];
    const x = (t: number) => LEFT + 4 + ((t - t0) / Math.max(1, t1 - t0)) * (W - LEFT - 12);
    const y = (v: number) => Math.round(4 + ((high + pad - v) / (high - low + 2 * pad)) * (H - 8));
    for (const v of high > low ? [low, high] : [low]) {
      rect(ctx, LEFT, y(v), W - LEFT, 1, GRID);
      drawText(ctx, v.toFixed(digits), LEFT - 3, y(v) - 3, { align: 'right', color: DIM, shadow: null });
    }
    if (list.length >= 5 && t1 > t0) {
      const [mt, mv] = [mean(list.map((p) => p.time)), mean(list.map((p) => p.value))];
      const slope = list.reduce((n, p) => n + (p.time - mt) * (p.value - mv), 0) / list.reduce((n, p) => n + (p.time - mt) ** 2, 0);
      line(ctx, [x(t0), y(mv + slope * (t0 - mt))], [x(t1), y(mv + slope * (t1 - mt))], 1, '#ffe14d');
    }
    for (const p of list) rect(ctx, x(p.time) - 2, y(p.value) - 2, 5, 5, '#14d9c4');
    const day = (t: number) => `${new Date(t).getDate()}.${new Date(t).getMonth() + 1}.`;
    drawText(ctx, day(t0), LEFT, H + 4, { color: DIM });
    if (t1 > t0) drawText(ctx, day(t1), W - 2, H + 4, { align: 'right', color: DIM });
  });
}

/** Plain bars side by side. */
export function barChart(bars: { name: string; value: number }[], label: string): HTMLCanvasElement {
  const H = 70;
  return chart(H + 14, label, (ctx) => {
    const top = Math.max(1, ...bars.map((b) => b.value));
    const slot = (W - 8) / Math.max(1, bars.length);
    bars.forEach((b, i) => {
      const h = Math.round((b.value / top) * (H - 6));
      rect(ctx, 4 + i * slot + 1, H - h, Math.max(1, slot - 3), h, '#b794ff');
      drawText(ctx, b.name, 4 + (i + 0.5) * slot, H + 4, { align: 'center', color: DIM, shadow: null });
    });
  });
}

/** Shares of a whole, left to right. */
export function shareBar(shares: { share: number; color: string }[], label: string): HTMLCanvasElement {
  return chart(18, label, (ctx) => {
    let x = 0;
    for (const { share, color } of shares) {
      const w = Math.round(share * W);
      rect(ctx, x, 0, w, 18, color);
      if (share >= 0.06) drawText(ctx, `${Math.round(share * 100)}%`, x + w / 2, 6, { align: 'center', color: '#140a2e', shadow: null });
      x += w;
    }
  });
}

