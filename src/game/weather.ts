/** Spring weather on the cobbles: some outings are sunny and dry, others rain and deep mud. */
import type { Ctx } from './pixel';
import { H, W, hash, rect } from './pixel';

export class Weather {
  /** 0 = sunny and dry, 1 = rain and mud. Stays as it is for the whole outing. */
  wet = 0;
  /** How plastered riders are, 0..1. */
  mud = 0;
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
    this.reset();
  }

  /** A new outing: either kind of day, and a clean jersey. */
  reset(): void {
    this.wet = this.random() < 0.5 ? 1 : 0;
    this.mud = 0;
  }

  update(dt: number, showcase: boolean, moving: boolean): void {
    // Mud builds up within a minute of riding in the wet, faster behind the menus.
    if (this.wet > 0 && moving) this.mud = Math.min(1, this.mud + dt / (showcase ? 12 : 60));
  }
}

const SPLASHES = ['#5b4630', '#6e563a', '#43331f'];

/**
 * Mud over a rider who has just been drawn on an otherwise empty canvas, with
 * the rear tyre at (x, y): it sticks only to what is already there.
 */
export function spatter(ctx: Ctx, x: number, y: number, mud: number): void {
  if (mud <= 0.02) return;
  ctx.globalCompositeOperation = 'source-atop';
  // A brown film from the hubs up, thickening, then the clods on top.
  for (const [high, strength] of [[62, 0.2], [40, 0.18], [20, 0.18]]) {
    rect(ctx, x - 26, y - high, 52, high + 4, `rgba(96,72,44,${strength * mud})`);
  }
  for (let i = 0; i < mud * 420; i++) {
    // Thickest low down, where the wheels throw it.
    const up = hash(i + 7) ** 1.8 * 92;
    const size = hash(i + 3) > 0.75 ? 3 : 2;
    rect(ctx, x - 24 + hash(i) * 48, y - up, size, size - 1, SPLASHES[i % SPLASHES.length]);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Rain across the whole picture. */
export function drawRain(ctx: Ctx, wet: number, time: number): void {
  if (wet <= 0.3) return;
  for (let i = 0; i < wet * 90; i++) {
    const y = (hash(i + 11) * H + time * (260 + hash(i) * 120)) % H;
    const x = (hash(i) * (W + 60) - y * 0.18 + W + 60) % (W + 60);
    rect(ctx, x, y, 1, 4, 'rgba(205,220,240,0.5)');
    rect(ctx, x - 1, y + 4, 1, 3, 'rgba(205,220,240,0.35)');
  }
}

/** What the back wheel throws up: brown water in the wet, a little dust in the dry. */
export function drawSpray(ctx: Ctx, x: number, y: number, wet: number, speed: number, time: number): void {
  if (speed < 2) return;
  const color = wet > 0.5 ? 'rgba(120,98,70,0.85)' : 'rgba(214,190,150,0.55)';
  const count = wet > 0.5 ? 26 : 10;
  for (let i = 0; i < count; i++) {
    const age = (time * 2.6 + hash(i + 40)) % 1;
    const side = hash(i + 41) - 0.5;
    const up = Math.sin(age * Math.PI) * (wet > 0.5 ? 16 : 7) * hash(i + 42);
    rect(ctx, x + side * (8 + age * 44), y + age * 10 - up, 2, 2, color);
  }
}
