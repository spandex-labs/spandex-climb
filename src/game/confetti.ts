/** Finish-line confetti: every piece's path follows from the time alone. */
import type { Ctx } from './pixel';
import { H, W, hash, rect } from './pixel';

const COLORS = ['#ff3fa4', '#ffe14d', '#14d9c4', '#ff6a3d', '#ffffff', '#9a6bff'];

export function drawConfetti(ctx: Ctx, time: number): void {
  for (let i = 0; i < 140; i++) {
    const speed = 40 + hash(i + 7) * 60;
    // Pieces start above the screen at different heights, so they arrive in a shower.
    const y = -hash(i + 3) * H * 0.8 + speed * time;
    if (y < -3 || y > H) continue;
    const x = hash(i) * W + Math.sin(time * 3 + i) * 8;
    const flat = Math.sin(time * 9 + i * 1.7) > 0;
    rect(ctx, x, y, flat ? 4 : 2, flat ? 2 : 3, COLORS[i % COLORS.length]);
  }
}
