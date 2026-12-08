import type { Ctx } from '../pixel';
import { W, disc, makeSprite, rect } from '../pixel';

/** Vertical gradient as hard bands with a checkerboard dither between them. */
export function bandedSky(ctx: Ctx, horizon: number, colors: string[]): void {
  const band = Math.ceil(horizon / colors.length);
  colors.forEach((color, i) => rect(ctx, 0, i * band, W, band + 1, color));
  for (let i = 1; i < colors.length; i++) {
    const y = i * band;
    for (let x = 0; x < W; x += 2) {
      rect(ctx, x, y - 2, 1, 1, colors[i]);
      rect(ctx, x + 1, y - 1, 1, 1, colors[i]);
      rect(ctx, x, y, 1, 1, colors[i - 1]);
    }
  }
}

export function cloudSprite(light: string, shade: string): HTMLCanvasElement {
  return makeSprite(64, 22, (ctx) => {
    disc(ctx, 18, 13, 14, 6, shade);
    disc(ctx, 34, 9, 14, 8, shade);
    disc(ctx, 48, 14, 13, 5, shade);
    disc(ctx, 18, 11, 13, 5, light);
    disc(ctx, 34, 7, 13, 7, light);
    disc(ctx, 48, 12, 12, 4, light);
  });
}

/** Wrap x into [-margin, W + margin) for endlessly scrolling backdrops. */
export function wrapX(x: number, margin: number): number {
  const span = W + margin * 2;
  return ((((x + margin) % span) + span) % span) - margin;
}

export function drawClouds(
  ctx: Ctx,
  sprite: HTMLCanvasElement,
  shift: number,
  time: number,
  layers: { y: number; speed: number; parallax: number; count: number; scale: number }[],
): void {
  layers.forEach((l, li) => {
    for (let i = 0; i < l.count; i++) {
      const base = (i * (W + 128)) / l.count + li * 77;
      const x = wrapX(base + time * l.speed - shift * l.parallax, 64);
      const y = l.y + ((i * 13) % 11);
      ctx.drawImage(sprite, Math.round(x), y, 64 * l.scale, 22 * l.scale);
    }
  });
}
