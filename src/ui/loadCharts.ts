/** Pixel charts for the fitness dashboard. */
import { drawText } from '../game/font';
import type { Ctx } from '../game/pixel';
import { line, makeSprite, rect } from '../game/pixel';
import type { FtpPoint, LoadDay, Week } from '../workout/fitness';

const W = 420;
const LEFT = 28;
const BACK = '#1b0f3d';
const GRID = '#35236b';
const DIM = '#b6a4e0';
export const CTL_COLOR = '#14d9c4';
export const ATL_COLOR = '#ff3fa4';
export const TSB_COLOR = '#ffe14d';

function chart(height: number, paint: (ctx: Ctx) => void): HTMLCanvasElement {
  const canvas = makeSprite(W, height, (ctx) => {
    rect(ctx, 0, 0, W, height, BACK);
    paint(ctx);
  });
  canvas.className = 'chart';
  return canvas;
}

const day = (t: number) => {
  const d = new Date(t);
  return `${d.getDate()}.${d.getMonth() + 1}.`;
};

/** Fitness and fatigue as lines, form as bars around zero, FTP changes marked. */
export function loadChart(days: LoadDay[], ftp: FtpPoint[]): HTMLCanvasElement {
  const H = 150;
  return chart(H + 14, (ctx) => {
    if (!days.length) return;
    const top = Math.max(20, ...days.map((d) => Math.max(d.ctl, d.atl, d.tsb))) * 1.1;
    const bottom = Math.min(-10, ...days.map((d) => d.tsb)) * 1.1;
    const y = (v: number) => Math.round(4 + ((top - v) / (top - bottom)) * (H - 8));
    const x = (i: number) => LEFT + (i / Math.max(1, days.length - 1)) * (W - LEFT - 4);
    const step = Math.max(10, Math.round(top / 3 / 10) * 10);
    for (let v = 0; v < top; v += step) {
      rect(ctx, LEFT, y(v), W - LEFT, 1, v ? GRID : '#6a55a8');
      drawText(ctx, String(v), LEFT - 3, y(v) - 3, { align: 'right', color: DIM, shadow: null });
    }
    const width = Math.max(1, Math.floor((W - LEFT) / days.length) - 1);
    days.forEach((d, i) => {
      const from = Math.min(y(0), y(d.tsb));
      ctx.globalAlpha = 0.55;
      rect(ctx, x(i), from, width, Math.max(1, Math.abs(y(d.tsb) - y(0))), TSB_COLOR);
      ctx.globalAlpha = 1;
    });
    for (let i = 1; i < days.length; i++) {
      line(ctx, [x(i - 1), y(days[i - 1].atl)], [x(i), y(days[i].atl)], 1, ATL_COLOR);
      line(ctx, [x(i - 1), y(days[i - 1].ctl)], [x(i), y(days[i].ctl)], 2, CTL_COLOR);
    }
    // FTP changes within the range shown.
    ftp.forEach((point, n) => {
      if (n === 0 || point.date < days[0].date) return;
      const i = days.findIndex((d) => d.date + 86_400_000 > point.date);
      if (i < 0) return;
      for (let py = 4; py < H; py += 6) rect(ctx, x(i), py, 1, 3, '#ffffff');
      drawText(ctx, `FTP ${point.ftp}`, Math.min(W - 24, Math.max(LEFT + 24, x(i))), 6 + (n % 2) * 10, { align: 'center' });
    });
    drawText(ctx, day(days[0].date), LEFT, H + 4, { color: DIM });
    drawText(ctx, day(days[days.length - 1].date), W - 2, H + 4, { align: 'right', color: DIM });
  });
}

/** One pair of bars per week: hours and Load Points, each on its own scale. */
export function weekChart(weeks: Week[]): HTMLCanvasElement {
  const H = 90;
  return chart(H + 14, (ctx) => {
    const hours = Math.max(1, ...weeks.map((w) => w.hours));
    const tss = Math.max(50, ...weeks.map((w) => w.tss));
    const slot = (W - 8) / weeks.length;
    weeks.forEach((week, i) => {
      const x = 4 + i * slot;
      const a = Math.round((week.hours / hours) * (H - 24));
      const b = Math.round((week.tss / tss) * (H - 24));
      rect(ctx, x + 3, H - a, slot / 2 - 4, a, CTL_COLOR);
      rect(ctx, x + slot / 2, H - b, slot / 2 - 4, b, ATL_COLOR);
      if (week.hours) {
        drawText(ctx, week.hours.toFixed(1), x + slot / 2, 3, { align: 'center', color: CTL_COLOR, shadow: null });
        drawText(ctx, String(Math.round(week.tss)), x + slot / 2, 13, { align: 'center', color: ATL_COLOR, shadow: null });
      }
      if (i % 2 === 0) drawText(ctx, day(week.start), x + slot / 2, H + 4, { align: 'center', color: DIM });
    });
    rect(ctx, 0, H, W, 1, GRID);
  });
}

/** FTP over time as steps, each change labelled. */
export function ftpChart(points: FtpPoint[], now: number): HTMLCanvasElement {
  const H = 70;
  return chart(H + 14, (ctx) => {
    if (!points.length) return;
    const shown = points.slice(-8);
    const low = Math.min(...shown.map((p) => p.ftp)) - 15;
    const high = Math.max(...shown.map((p) => p.ftp)) + 15;
    const start = shown[0].date;
    const x = (t: number) => LEFT + ((t - start) / Math.max(1, now - start)) * (W - LEFT - 30);
    const y = (v: number) => Math.round(H - ((v - low) / (high - low)) * (H - 14));
    shown.forEach((p, i) => {
      const until = i + 1 < shown.length ? x(shown[i + 1].date) : W - 6;
      line(ctx, [x(p.date), y(p.ftp)], [until, y(p.ftp)], 2, TSB_COLOR);
      if (i) line(ctx, [x(p.date), y(shown[i - 1].ftp)], [x(p.date), y(p.ftp)], 1, TSB_COLOR);
      rect(ctx, x(p.date) - 2, y(p.ftp) - 2, 5, 5, '#ffffff');
      drawText(ctx, String(p.ftp), x(p.date) + 3, y(p.ftp) - 11, { shadow: null });
    });
    drawText(ctx, day(start), LEFT, H + 4, { color: DIM });
    drawText(ctx, 'TODAY', W - 2, H + 4, { align: 'right', color: DIM });
  });
}
