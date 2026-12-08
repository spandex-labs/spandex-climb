/** Interval-profile graph of a whole workout. */
import { drawText, textWidth } from '../game/font';
import type { Ctx } from '../game/pixel';
import { makeSprite, rect } from '../game/pixel';
import { climbAltitude, climbGrade, type Climb } from '../workout/climbs';
import { formatTime, ZONES, zoneIndex } from '../workout/metrics';
import { segmentFraction, type Timeline } from '../workout/segments';

export function drawProfile(
  ctx: Ctx,
  timeline: Timeline,
  x: number,
  y: number,
  w: number,
  h: number,
  position: number | null = null,
): void {
  const { segments, total } = timeline;
  if (!total) return;
  let top = 1.3;
  for (const s of segments) top = Math.max(top, s.from ?? 0, s.to ?? 0);

  let i = 0;
  for (let px = 0; px < w; px++) {
    const t = ((px + 0.5) / w) * total;
    while (i < segments.length - 1 && t >= segments[i + 1].start) i++;
    const fraction = segmentFraction(segments[i], t - segments[i].start);
    const bar = Math.max(1, Math.round(((fraction ?? 0.5) / top) * h));
    const done = position !== null && t < position;
    ctx.globalAlpha = done ? 0.35 : 1;
    if (fraction === null) {
      for (let k = 0; k < bar; k++) if ((px + k) % 4 < 2) rect(ctx, x + px, y + h - 1 - k, 1, 1, '#b6a4e0');
    } else {
      rect(ctx, x + px, y + h - bar, 1, bar, ZONES[zoneIndex(fraction)].color);
    }
  }
  ctx.globalAlpha = 1;
  const ftpY = y + h - Math.round(h / top);
  for (let px = 0; px < w; px += 6) rect(ctx, x + px, ftpY, 3, 1, 'rgba(255,255,255,0.55)');
  if (position !== null) {
    const nx = x + Math.min(w - 1, Math.round((position / total) * w));
    rect(ctx, nx - 1, y - 1, 3, h + 2, '#140a2e');
    rect(ctx, nx, y - 1, 1, h + 2, '#ffffff');
    rect(ctx, nx - 2, y - 3, 5, 2, '#ffffff');
  }
}

export function profileCanvas(timeline: Timeline, w = 300, h = 60): HTMLCanvasElement {
  const canvas = makeSprite(w, h + 10, (ctx) => {
    drawProfile(ctx, timeline, 0, 0, w, h);
    drawText(ctx, '0:00', 0, h + 2);
    drawText(ctx, formatTime(timeline.total), w, h + 2, { align: 'right' });
  });
  canvas.className = 'profile';
  return canvas;
}

export function gradeColor(percent: number): string {
  if (percent < 4) return '#3ddc97';
  if (percent < 6.5) return '#ffe14d';
  if (percent < 8.5) return '#ff9a3c';
  if (percent < 10.5) return '#ff4d5e';
  return '#d65cff';
}

/** Height profile of a climb, coloured by steepness. `position` is metres ridden. */
export function drawClimb(ctx: Ctx, climb: Climb, x: number, y: number, w: number, h: number, position: number | null = null): void {
  const rise = climbAltitude(climb, climb.length) - climb.startAlt;
  for (let px = 0; px < w; px++) {
    const m = ((px + 0.5) / w) * climb.length;
    const bar = Math.max(2, Math.round(((climbAltitude(climb, m) - climb.startAlt) / rise) * (h - 2)) + 2);
    ctx.globalAlpha = position !== null && m < position ? 0.35 : 1;
    rect(ctx, x + px, y + h - bar, 1, bar, gradeColor(climbGrade(climb, m)));
  }
  ctx.globalAlpha = 1;
  if (position !== null) {
    const nx = x + Math.min(w - 1, Math.round((position / climb.length) * w));
    rect(ctx, nx - 1, y - 1, 3, h + 2, '#140a2e');
    rect(ctx, nx, y - 1, 1, h + 2, '#ffffff');
    rect(ctx, nx - 2, y - 3, 5, 2, '#ffffff');
  }
}

/** A mark on a climb's profile where the mouse points, with the distance and slope there. */
export function climbCursor(ctx: Ctx, climb: Climb, x: number, y: number, w: number, h: number, share: number): void {
  const metres = Math.max(0, Math.min(1, share)) * climb.length;
  const grade = climbGrade(climb, metres);
  const at = x + Math.min(w - 1, Math.round((metres / climb.length) * w));
  rect(ctx, at, y, 1, h, '#ffffff');
  const label = `${(metres / 1000).toFixed(1)} KM  ${grade.toFixed(1)}%`;
  const width = textWidth(label) + 8;
  const left = Math.max(x, Math.min(x + w - width, at - width / 2));
  rect(ctx, left, y + 1, width, 11, '#140a2e');
  rect(ctx, left, y + 12, width, 1, gradeColor(grade));
  drawText(ctx, label, left + 4, y + 3);
}

export function climbCanvas(climb: Climb, w = 300, h = 60): HTMLCanvasElement {
  const paint = (ctx: Ctx, share: number | null) => {
    ctx.clearRect(0, 0, w, h + 10);
    drawClimb(ctx, climb, 0, 0, w, h);
    drawText(ctx, `${climb.from.toUpperCase()} ${climb.startAlt} M`, 0, h + 2);
    drawText(ctx, `${(climb.length / 1000).toFixed(1)} KM`, w, h + 2, { align: 'right' });
    if (share !== null) climbCursor(ctx, climb, 0, 0, w, h, share);
  };
  const canvas = makeSprite(w, h + 10, (ctx) => paint(ctx, null));
  canvas.className = 'profile';
  canvas.onpointermove = (e) => {
    const box = canvas.getBoundingClientRect();
    paint(canvas.getContext('2d')!, (e.clientX - box.left) / box.width);
  };
  canvas.onpointerleave = () => paint(canvas.getContext('2d')!, null);
  return canvas;
}
