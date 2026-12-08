/** Colours of the rider's body and the printed parts of the clothes, shared by both views. */
import type { Ctx, Pt } from './pixel';
import { line, poly, rect } from './pixel';
import type { Look } from './wardrobe';

export const SKIN = {
  outline: '#1b0f33',
  skin: '#f4b78d',
  skinDark: '#cf8660',
  hair: '#f2b23c',
  hairDark: '#b86f1f',
};

export function limb(ctx: Ctx, a: Pt, b: Pt, width: number, color: string): void {
  line(ctx, a, b, width + 2, SKIN.outline);
  line(ctx, a, b, width, color);
}

/**
 * The print on a jersey. `at` maps u (-1 left edge to 1 right edge) and v (0 hem to 1 shoulders)
 * onto the torso, so one design fits any pose.
 */
export function printJersey(ctx: Ctx, jersey: Look['jersey'], at: (u: number, v: number) => Pt): void {
  const { accent, band, pattern } = jersey;
  const shape = (color: string, ...uv: [number, number][]) => poly(ctx, uv.map(([u, v]) => at(u, v)), color);
  const stripe = (color: string, from: number, to: number) => shape(color, [-1, to], [1, to], [1, from], [-1, from]);
  switch (pattern) {
    case 'chevron':
      return shape(accent, [-0.95, 0.8], [0, 0.45], [0.95, 0.8], [0.95, 0.6], [0, 0.2], [-0.95, 0.6]);
    case 'sunset':
      stripe(accent, 0.58, 0.76);
      stripe(band, 0.42, 0.52);
      return stripe(accent, 0.3, 0.36);
    case 'stripes':
      for (const v of [0.2, 0.45, 0.7]) stripe(accent, v, v + 0.12);
      return;
    case 'slash':
      shape(accent, [-1, 0.55], [1, 0.95], [1, 0.7], [-1, 0.3]);
      return shape(band, [-1, 0.24], [1, 0.64], [1, 0.56], [-1, 0.16]);
    case 'blocks':
      stripe(accent, 0.62, 0.92);
      return shape(band, [0, 0.62], [1, 0.62], [1, 0.34], [0, 0.34]);
    case 'zigzag':
      for (const [v, color] of [[0.62, accent], [0.36, band]] as const) {
        for (let i = 0; i < 5; i++) line(ctx, at(-0.9 + i * 0.36, v + (i % 2) * 0.16), at(-0.54 + i * 0.36, v + ((i + 1) % 2) * 0.16), 2, color);
      }
      return;
    case 'dots':
      [0.2, 0.42, 0.64, 0.84].forEach((v, row) => {
        for (const u of row % 2 ? [-0.35, 0.35] : [-0.68, 0, 0.68]) {
          const [x, y] = at(u, v);
          rect(ctx, x - 1, y - 1, 3, 3, accent);
        }
      });
      return;
    case 'halves':
      shape(accent, [0, 1], [0.9, 0.95], [0.95, 0], [0, 0]);
      return;
    case 'bolt':
      return shape(accent, [0.45, 0.96], [-0.55, 0.42], [-0.05, 0.46], [-0.4, 0.08], [0.65, 0.62], [0.1, 0.58]);
    case 'vee':
      shape(accent, [-0.95, 0.98], [0, 0.4], [0.95, 0.98], [0.5, 0.98], [0, 0.66], [-0.5, 0.98]);
      return stripe(band, 0.22, 0.3);
    case 'diamonds':
      for (const u of [-0.6, 0, 0.6]) {
        const v = u ? 0.42 : 0.66;
        shape(accent, [u, v + 0.18], [u + 0.28, v], [u, v - 0.18], [u - 0.28, v]);
      }
      return;
    case 'pinstripe':
      for (const u of [-0.66, -0.22, 0.22, 0.66]) line(ctx, at(u, 0.08), at(u, 0.94), 1, accent);
      return;
    case 'waves':
      for (const [v, color] of [[0.72, accent], [0.5, band], [0.28, accent]] as const) {
        for (let i = 0; i < 8; i++) line(ctx, at(-0.92 + i * 0.23, v + Math.sin(i * 1.6) * 0.07), at(-0.69 + i * 0.23, v + Math.sin((i + 1) * 1.6) * 0.07), 2, color);
      }
      return;
    case 'checks':
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 3; j++) {
          if ((i + j) % 2) continue;
          const u = -1 + i * 0.5;
          const v = 0.3 + j * 0.2;
          shape(accent, [u, v + 0.2], [u + 0.5, v + 0.2], [u + 0.5, v], [u, v]);
        }
      }
  }
}

/** Side details on one leg of the shorts, from hip to hem; `out` is -1 or 1. */
export function trimShorts(ctx: Ctx, shorts: Look['shorts'], hip: Pt, hem: Pt, out: number): void {
  const along = (t: number, aside: number): Pt => [hip[0] + (hem[0] - hip[0]) * t + out * aside, hip[1] + (hem[1] - hip[1]) * t];
  const { trim, pattern } = shorts;
  if (pattern === 'stripe') line(ctx, along(0, 3), along(1, 3), 1, trim);
  else if (pattern === 'zigzag') for (let i = 0; i < 4; i++) line(ctx, along(i / 4, i % 2 ? 3 : 0), along((i + 1) / 4, i % 2 ? 0 : 3), 1, trim);
  else if (pattern === 'dots') {
    for (const [t, aside] of [[0.15, 2], [0.4, -2], [0.6, 1], [0.85, -1]]) {
      const [x, y] = along(t, aside);
      rect(ctx, x, y, 2, 2, trim);
    }
  }
}

/** Slouchy leg warmers, from just below the knee to the ankle. */
export function legWarmer(ctx: Ctx, warmers: Look['warmers'], knee: Pt, foot: Pt): void {
  if (!warmers.color) return;
  const at = (t: number): Pt => [knee[0] + (foot[0] - knee[0]) * t, knee[1] + (foot[1] - knee[1]) * t];
  limb(ctx, at(0.3), at(0.86), 7, warmers.color);
  for (const t of [0.42, 0.58, 0.74]) {
    const [x, y] = at(t);
    rect(ctx, x - 3, y, 7, 1, warmers.ring);
  }
}

/** Arm warmers, from under the short sleeve to the wrist. */
export function armWarmer(ctx: Ctx, arms: Look['arms'], shoulder: Pt, elbow: Pt, hand: Pt): void {
  if (!arms.color) return;
  const part = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const top = part(shoulder, elbow, 0.45);
  const wrist = part(elbow, hand, 0.82);
  limb(ctx, top, elbow, 5, arms.color);
  limb(ctx, elbow, wrist, 4, arms.color);
  for (const [x, y] of [part(elbow, hand, 0.22), part(elbow, hand, 0.66)]) rect(ctx, x - 2, y - 1, 5, 2, arms.ring);
}
