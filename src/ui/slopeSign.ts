/** The ride's slope: a red-triangle road sign for right now, and a line for how it develops. */
import { drawText, textWidth } from '../game/font';
import type { Ctx, Pt } from '../game/pixel';
import { line, poly, rect } from '../game/pixel';
import { gradeColor } from './profile';

/** Metres of road the line covers behind and ahead, and between its points. */
export const BEHIND = 200;
export const AHEAD = 600;
const STEP = 20;

export interface Slope {
  /** Percent, where the rider is. */
  now: number;
  /** Percent at even steps from `BEHIND` metres back to as far as is known. */
  line: number[];
}

/** `gradeAt` takes metres from the rider; `ahead` is how far the road is known. */
export function slopeAlong(gradeAt: (metres: number) => number, ahead = AHEAD): Slope {
  const line: number[] = [];
  for (let m = -BEHIND; m <= ahead; m += STEP) line.push(gradeAt(m));
  return { now: gradeAt(0), line };
}

/** What the slope has been, for rides where it is set by hand and the road ahead is unknown. */
export class Trail {
  private points: [number, number][] = [];

  add(distance: number, grade: number): void {
    const last = this.points.at(-1);
    if (last && distance - last[0] < STEP / 2) last[1] = grade;
    else this.points.push([distance, grade]);
    // Only as much as the line shows.
    while (this.points.length > 2 && this.points[1][0] < distance - BEHIND) this.points.shift();
  }

  at(distance: number): number {
    let grade = this.points[0]?.[1] ?? 0;
    for (const [d, g] of this.points) {
      if (d > distance) break;
      grade = g;
    }
    return grade;
  }
}

/** The sign: red triangle, a black wedge leaning like the road, and the number. */
function sign(ctx: Ctx, cx: number, top: number, grade: number): void {
  const foot = top + 44;
  poly(ctx, [[cx, top - 2], [cx + 27, foot + 1], [cx - 27, foot + 1]], '#140a2e');
  poly(ctx, [[cx, top], [cx + 25, foot], [cx - 25, foot]], '#e8283c');
  poly(ctx, [[cx, top + 8], [cx + 19, foot - 3], [cx - 19, foot - 3]], '#ffffff');

  const percent = Math.round(grade);
  // Small enough to stay inside the white of the triangle, whatever the slope.
  const rise = percent ? Math.min(8, 2 + Math.round(Math.abs(percent) / 2)) : 0;
  const base = top + 31;
  const wedge: Pt[] =
    percent > 0 ? [[cx - 8, base], [cx + 8, base], [cx + 8, base - rise]]
    : percent < 0 ? [[cx - 8, base - rise], [cx + 8, base], [cx - 8, base]]
    : [[cx - 8, base - 2], [cx + 8, base - 2], [cx + 8, base], [cx - 8, base]];
  poly(ctx, wedge, '#140a2e');
  drawText(ctx, `${Math.abs(percent)}%`, cx + 1, top + 33, { align: 'center', color: '#140a2e', shadow: '#ffffff' });
}

/** The line, past dimmed, with a mark where the rider is. */
function graph(ctx: Ctx, x: number, y: number, w: number, h: number, slope: Slope): void {
  const low = Math.min(-2, ...slope.line);
  const high = Math.max(8, ...slope.line);
  const px = (metres: number) => x + ((metres + BEHIND) / (BEHIND + AHEAD)) * w;
  const py = (grade: number) => y + h - ((grade - low) / (high - low)) * h;
  for (let i = x; i < x + w; i += 4) rect(ctx, i, py(0), 2, 1, '#6a5a9c');
  for (let i = 1; i < slope.line.length; i++) {
    const from = -BEHIND + (i - 1) * STEP;
    ctx.globalAlpha = from < 0 ? 0.45 : 1;
    line(ctx, [px(from), py(slope.line[i - 1])], [px(from + STEP), py(slope.line[i])], 2, gradeColor(slope.line[i]));
  }
  ctx.globalAlpha = 1;
  rect(ctx, px(0) - 2, py(slope.now) - 2, 5, 5, '#140a2e');
  rect(ctx, px(0) - 1, py(slope.now) - 1, 3, 3, '#ffffff');
}

/** On the right: right below what comes next, and as wide. */
export const SLOPE_PANEL = { x: 379, y: 46, w: 98, h: 69 };

export function drawSlope(ctx: Ctx, slope: Slope): void {
  const { x, y, w } = SLOPE_PANEL;
  const number = `${slope.now.toFixed(1)}%`;
  drawText(ctx, number, x + w - 5, y + 5, { scale: 2, align: 'right', color: gradeColor(slope.now) });
  if (textWidth(number, 2) < 56) drawText(ctx, 'GRADE', x + 5, y + 9, { color: '#b6a4e0' });
  sign(ctx, x + 29, y + 21, slope.now);
  graph(ctx, x + 59, y + 28, w - 63, 34, slope);
}
