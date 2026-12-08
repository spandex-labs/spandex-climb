/** Crisp drawing helpers: everything lands on whole pixels, no anti-aliasing. */
export type Ctx = CanvasRenderingContext2D;
export type Pt = [number, number];

export const W = 480;
export const H = 270;

export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function line(ctx: Ctx, a: Pt, b: Pt, width: number, color: string): void {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy))));
  ctx.fillStyle = color;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    ctx.fillRect(
      Math.round(a[0] + dx * t - width / 2),
      Math.round(a[1] + dy * t - width / 2),
      width,
      width,
    );
  }
}

/** Scanline polygon fill. */
export function poly(ctx: Ctx, pts: Pt[], color: string): void {
  const ys = pts.map((p) => p[1]);
  const top = Math.floor(Math.min(...ys));
  const bottom = Math.ceil(Math.max(...ys));
  ctx.fillStyle = color;
  for (let y = top; y <= bottom; y++) {
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      const sy = y + 0.5;
      if ((y1 <= sy && y2 > sy) || (y2 <= sy && y1 > sy)) {
        xs.push(x1 + ((sy - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const x0 = Math.round(xs[i]);
      ctx.fillRect(x0, y, Math.max(1, Math.round(xs[i + 1]) - x0), 1);
    }
  }
}

export function disc(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  for (let dy = -Math.floor(ry); dy <= Math.floor(ry); dy++) {
    const half = rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 0.5)) ** 2));
    ctx.fillRect(Math.round(cx - half), Math.round(cy + dy), Math.round(half * 2), 1);
  }
}

export function makeSprite(w: number, h: number, draw: (ctx: Ctx) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx);
  return c;
}

/** Deterministic pseudo-random number in [0, 1) for scenery placement. */
export function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}
