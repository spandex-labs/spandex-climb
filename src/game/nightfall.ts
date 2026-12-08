/** Evening and night over the road, as a ride goes on. */
import type { Ctx } from './pixel';
import { W, disc, hash, rect } from './pixel';

/** How dark and how orange the sky is at a point of the ride. */
export function skyAt(daylight: number): { dusk: number; night: number } {
  const ramp = (from: number, to: number) => Math.max(0, Math.min(1, (daylight - from) / (to - from)));
  return { dusk: Math.max(0, ramp(0.4, 0.6) - ramp(0.68, 0.85)), night: ramp(0.62, 0.85) };
}

/** Evening and night laid over whatever scenery is on screen; `horizon` is the landscape's. */
export function drawNightfall(ctx: Ctx, daylight: number, horizon: number, shift: number): void {
  const { dusk, night } = skyAt(daylight);
  if (dusk > 0) rect(ctx, 0, 0, W, 280, `rgba(255,96,60,${(dusk * 0.22).toFixed(3)})`);
  if (night <= 0) return;
  rect(ctx, 0, 0, W, 280, `rgba(14,8,56,${(night * 0.56).toFixed(3)})`);
  ctx.globalAlpha = night;
  for (let i = 0; i < 50; i++) {
    rect(ctx, hash(i) * W, hash(i + 90) * (horizon - 46), 1, 1, i % 5 ? '#cfe0ff' : '#ffffff');
  }
  disc(ctx, 70, 28, 9, 9, '#f4f0d8');
  disc(ctx, 74, 25, 8, 8, '#2a2060');
  // A town on the horizon switches its lights on.
  for (let i = 0; i < 34; i++) {
    const x = (((i * 31 - shift * 0.3) % (W + 40)) + W + 40) % (W + 40) - 20;
    const tall = 5 + Math.floor(hash(i + 7) * 12);
    rect(ctx, x, horizon - tall, 12, tall, '#1d1646');
    for (let k = 0; k < 4; k++) {
      if (hash(i * 4 + k) > 0.45) rect(ctx, x + 2 + (k % 2) * 6, horizon - tall + 2 + Math.floor(k / 2) * 4, 2, 2, '#ffd96a');
    }
  }
  ctx.globalAlpha = 1;
}
