/** Fans who run beside the rider where the crowd is thick: a devil and the odd streaker among them. */
import type { Project } from './antics';
import { drawHair, personOf } from './people';
import type { Ctx, Pt } from './pixel';
import { disc, hash, line, poly, rect } from './pixel';

export type RunnerKind = 'fan' | 'devil' | 'streaker';

export interface Runner {
  kind: RunnerKind;
  side: number;
  /** Metres ahead of the camera. */
  z: number;
  /** How fast the rider leaves this one behind, m/s. */
  falling: number;
  /** Metres further out than the closest runner. */
  wide: number;
  seed: number;
}

const MAX = 6;
/** Level with the rider. */
const ABREAST = 5;

export class Runners {
  list: Runner[] = [];
  private wait = 0;
  private spawned = 0;
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  reset(): void {
    this.list = [];
    this.wait = 0;
    this.spawned = 0;
  }

  update(dt: number, busy: boolean, riderSpeed: number): void {
    for (const r of this.list) r.z -= r.falling * Math.min(1, riderSpeed / 3) * dt;
    this.list = this.list.filter((r) => r.z > 1.8);
    if (!busy) {
      this.spawned = 0;
      return;
    }
    this.wait -= dt;
    if (this.wait > 0 || this.list.length >= MAX || riderSpeed < 0.5) return;
    this.wait = 0.5 + this.random() * 0.9;
    // Every crowd has its devil, early on, and now and then somebody forgot their clothes.
    const roll = this.random();
    const kind: RunnerKind = this.spawned === 2 ? 'devil' : roll < 0.14 ? 'streaker' : 'fan';
    this.list.push({
      kind,
      side: this.spawned % 2 ? 1 : -1,
      z: 10 + this.random() * 3,
      falling: 1.1 + this.random() * 1.2,
      wide: this.random() * 0.6,
      seed: this.spawned * 7 + 3 + Math.floor(this.random() * 997),
    });
    this.spawned++;
  }

  /** `behind` draws those further up the road than the rider, otherwise the rest. */
  draw(ctx: Ctx, riderLateral: number, project: Project, time: number, behind: boolean): void {
    const here = this.list.filter((r) => (r.z > ABREAST + 0.3) === behind).sort((a, b) => b.z - a.z);
    for (const r of here) {
      // Close enough to shout in the rider's ear, never through the wheels.
      const { x, y } = project(r.z, riderLateral + r.side * (1.35 + r.wide));
      drawRunner(ctx, r, x, y, ABREAST / r.z, time);
    }
  }
}

export function drawRunner(ctx: Ctx, r: Pick<Runner, 'kind' | 'side' | 'seed'>, x: number, y: number, size: number, time: number): void {
  const devil = r.kind === 'devil';
  const bare = r.kind === 'streaker';
  const person = personOf(r.seed);
  // Children are small; the devil and the streaker are grown-ups on their own two feet.
  const unit = size * (r.kind === 'fan' && person.age === 'child' ? 0.74 : 1);
  const rolling = r.kind === 'fan' && person.wheelchair;
  const bob = rolling ? -6 : Math.abs(Math.cos(time * 11 + r.seed)) * 4;
  const step = Math.sin(time * 11 + r.seed);
  const at = (dx: number, h: number): Pt => [x + dx * unit, y - h * unit];
  const limb = (a: Pt, b: Pt, w: number, color: string) => {
    line(ctx, a, b, Math.max(1, Math.round((w + 2) * unit)), '#1b0f33');
    line(ctx, a, b, Math.max(1, Math.round(w * unit)), color);
  };
  const box = (dx: number, h: number, w: number, tall: number, color: string) =>
    rect(ctx, x + (dx - w / 2) * unit, y - h * unit, w * unit + 0.5, tall * unit + 0.5, color);

  const skin = person.skin;
  const top = devil ? '#d8232a' : bare ? skin : person.shirt;
  const legs = devil ? '#b0181f' : bare ? skin : person.legs;
  const sleeve = devil ? '#d8232a' : skin;

  disc(ctx, x, y, 14 * unit, 3 * unit, 'rgba(20,8,40,0.3)');
  // Running legs: one knee up while the other drives.
  if (rolling) {
    // Facing the road: knees up, feet on the rest, and a wheel at each side seen almost edge-on.
    box(0, 44, 28, 6, '#2f3646');
    for (const side of [-1, 1]) {
      limb(at(side * 4, 40), at(side * 7, 30), 8, legs);
      limb(at(side * 7, 30), at(side * 6, 9), 5, legs);
      box(side * 6, 11, 9, 5, '#ff6a3d');
    }
    box(0, 7, 24, 3, '#cfd8e8');
    for (const side of [-1, 1]) {
      const wx = x + side * 18 * unit;
      const wy = y - 22 * unit;
      disc(ctx, wx, wy, 6 * unit, 22 * unit, '#17131f');
      disc(ctx, wx, wy, 3.5 * unit, 19 * unit, '#9aa7bd');
      disc(ctx, wx, wy, 2 * unit, 17 * unit, '#4a5266');
      // A spoke going round shows that the wheel is turning.
      const spoke = ((time * 2 + side) % 1) * 2 - 1;
      rect(ctx, wx - 2 * unit, wy + spoke * 16 * unit, 4 * unit + 0.5, 2 * unit + 0.5, '#cfe0ff');
    }
  } else for (const side of [-1, 1]) {
    const lift = Math.max(0, step * side);
    const knee = at(side * 6, 22 + lift * 14);
    const foot = at(side * (7 + lift * 3), 3 + lift * 20);
    limb(at(side * 4, 42 + bob), knee, 7, legs);
    limb(knee, foot, 5, bare ? skin : legs);
    box(side * (7 + lift * 3), 6 + lift * 20, 8, 5, devil ? '#17131f' : '#ff6a3d');
  }
  poly(ctx, [at(-12, 70 + bob), at(12, 70 + bob), at(8, 40 + bob), at(-8, 40 + bob)], top);
  if (devil) {
    // Cape and tail
    poly(ctx, [at(-10, 68 + bob), at(10, 68 + bob), at(14 + step * 3, 34 + bob), at(-14 + step * 3, 34 + bob)], '#2a0a14');
    limb(at(0, 40 + bob), at(-r.side * (16 + step * 3), 28), 2, '#d8232a');
    box(-r.side * (16 + step * 3), 31, 6, 6, '#d8232a');
  }
  if (bare) {
    // The traditional pixel censor.
    for (let i = 0; i < 12; i++) {
      box(-7.5 + (i % 4) * 5, 47 + bob - Math.floor(i / 4) * 5, 5, 5, ['#e8b49a', '#c98a68', '#9a6a52', '#f4c8b0'][Math.floor(hash(i + Math.floor(time * 6)) * 4)]);
    }
    line(ctx, at(0, 68 + bob), at(0, 52 + bob), 1, '#a86a4a');
  }
  // Arms: the one nearest the rider cheers.
  const near = -r.side;
  limb(at(near * 10, 66 + bob), at(near * 22, 72 + bob + step * 8), 4, sleeve);
  const other = at(-near * 18, 55 + bob - step * 6);
  limb(at(-near * 10, 66 + bob), other, 4, sleeve);
  if (devil) {
    // Pitchfork
    const tip: Pt = [other[0], other[1] - 54 * unit];
    limb([other[0], other[1] + 20 * unit], tip, 2, '#8a8478');
    for (const dx of [-7, 0, 7]) limb([tip[0] + dx * unit, tip[1] - 12 * unit], [tip[0] + dx * unit, tip[1]], 2, '#cfd8e8');
    limb([tip[0] - 7 * unit, tip[1]], [tip[0] + 7 * unit, tip[1]], 2, '#cfd8e8');
  }
  // Head
  disc(ctx, x, y - (80 + bob) * unit, 8 * unit, 9 * unit, devil ? '#d8232a' : skin);
  if (devil) {
    for (const side of [-1, 1]) poly(ctx, [at(side * 3, 87 + bob), at(side * 12, 98 + bob), at(side * 8, 84 + bob)], '#f4e8c8');
  } else {
    drawHair(ctx, person, x, y - (80 + bob) * unit, 8 * unit);
  }
}
