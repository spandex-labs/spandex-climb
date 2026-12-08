import type { Ctx } from './pixel';
import { makeSprite } from './pixel';

// 5x7 bitmap font. Each number is one row, bit 4 = leftmost pixel.
const GLYPHS: Record<string, number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31], '3': [31, 2, 4, 2, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 2, 12],
  ' ': [0, 0, 0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8], ':': [0, 12, 12, 0, 12, 12, 0],
  ';': [0, 12, 12, 0, 12, 4, 8], '!': [4, 4, 4, 4, 4, 0, 4],
  '?': [14, 17, 1, 2, 4, 0, 4], '-': [0, 0, 0, 31, 0, 0, 0],
  '+': [0, 4, 4, 31, 4, 4, 0], '/': [1, 1, 2, 4, 8, 16, 16],
  '%': [24, 25, 2, 4, 8, 19, 3], '(': [2, 4, 8, 8, 8, 4, 2],
  ')': [8, 4, 2, 2, 2, 4, 8], "'": [4, 4, 8, 0, 0, 0, 0],
  '"': [10, 10, 0, 0, 0, 0, 0], '=': [0, 0, 31, 0, 31, 0, 0],
  '<': [2, 4, 8, 16, 8, 4, 2], '>': [8, 4, 2, 1, 2, 4, 8],
  '*': [0, 4, 21, 14, 21, 4, 0], '#': [10, 10, 31, 10, 31, 10, 10],
  '_': [0, 0, 0, 0, 0, 0, 31], '&': [12, 18, 20, 8, 21, 18, 13],
  '[': [14, 8, 8, 8, 8, 8, 14], ']': [14, 2, 2, 2, 2, 2, 14],
};

/** Upper-cases and strips accents so any workout text stays printable. */
export function toPrintable(text: string): string {
  const plain = text.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const mapped = plain.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-');
  return [...mapped.toUpperCase()].map((c) => (c in GLYPHS ? c : /\s/.test(c) ? ' ' : '?')).join('');
}

export function textWidth(text: string, scale = 1): number {
  return Math.max(0, [...text].length * 6 * scale - scale);
}

export interface TextStyle {
  scale?: number;
  color?: string;
  align?: 'left' | 'center' | 'right';
  shadow?: string | null;
  /** Thickness of a dark border and drop shadow, for titles over busy scenery. */
  outline?: number;
}

export function drawText(ctx: Ctx, text: string, x: number, y: number, style: TextStyle = {}): void {
  const { scale = 1, color = '#fff', align = 'left', shadow = '#140a2e' } = style;
  const s = toPrintable(text);
  const w = textWidth(s, scale);
  const left = Math.round(align === 'left' ? x : align === 'center' ? x - w / 2 : x - w);
  const top = Math.round(y);
  const paint = (ox: number, oy: number, fill: string) => {
    ctx.fillStyle = fill;
    for (let i = 0; i < s.length; i++) {
      const rows = GLYPHS[s[i]];
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < 5; c++) {
          if (rows[r] & (16 >> c)) {
            ctx.fillRect(left + ox + (i * 6 + c) * scale, top + oy + r * scale, scale, scale);
          }
        }
      }
    }
  };
  if (style.outline) {
    const o = style.outline;
    paint(o + 3, o + 4, 'rgba(10,4,28,0.65)');
    for (let ox = -o; ox <= o; ox++) {
      for (let oy = -o; oy <= o; oy++) if (Math.abs(ox) === o || Math.abs(oy) === o) paint(ox, oy, '#140a2e');
    }
    paint(Math.round(scale / 2.5), Math.round(scale / 2.5), '#140a2e');
  } else if (scale >= 4) {
    // Large headings get a dark outline so they stay readable over busy scenery.
    for (const [ox, oy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-2, -2], [2, -2], [-2, 2]]) paint(ox, oy, '#140a2e');
  }
  const drop = Math.max(1, Math.round(scale / 2.5));
  if (shadow) paint(drop, drop, shadow);
  paint(0, 0, color);
}

/** Wrap text to lines of at most `chars` characters. */
export function wrapText(text: string, chars: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = cur ? `${cur} ${word}` : word;
    if (next.length <= chars) cur = next;
    else {
      if (cur) lines.push(cur);
      cur = word.slice(0, chars);
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** A standalone canvas holding pixel text, for headings in DOM screens. */
export function textCanvas(text: string, scale: number, color: string): HTMLCanvasElement {
  const c = makeSprite(textWidth(text, scale) + scale, 8 * scale, (ctx) =>
    drawText(ctx, text, 0, 0, { scale, color, shadow: '#ff3fa4' }),
  );
  c.className = 'pixel-title';
  return c;
}
