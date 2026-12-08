/** Other riders on the road: a ghost from an earlier ride, or the sprinters at a finish. */
import type { Project } from './antics';
import { drawText } from './font';
import type { Ctx } from './pixel';
import { makeSprite } from './pixel';
import { drawRider } from './rider';
import { spatter } from './weather';

export interface Other {
  id: string;
  /** Metres they are ahead of the rider; negative when behind. */
  ahead: number;
  /** m/s */
  speed: number;
  label: string;
  kind: 'ghost' | 'rider';
  /** Hue shift of the kit in degrees, so riders can be told apart. */
  hue?: number;
}

const ABREAST = 5;
/** Sideways metres from the rider, per place in the list. */
const LANES = [1.15, -1.15, 2.1, -2.1];

let frame: HTMLCanvasElement | null = null;

export function drawOthers(ctx: Ctx, others: Other[], across: number, project: Project, time: number, behind: boolean, mud = 0): void {
  others
    .map((other, i) => ({ other, lane: LANES[i % LANES.length], z: ABREAST + other.ahead }))
    // Those far behind the camera are only on the HUD.
    .filter((o) => o.z > 2.6 && o.z > ABREAST + 0.3 === behind)
    .sort((a, b) => b.z - a.z)
    .forEach(({ other, lane, z }) => {
      // Far riders are drawn nearer than they are, so they never shrink to nothing.
      const depth = z < 30 ? z : Math.min(60, 30 + (z - 30) * 0.15);
      const size = ABREAST / depth;
      const { x, y } = project(depth, across + lane);
      frame ??= makeSprite(120, 140, () => {});
      const f = frame.getContext('2d')!;
      f.clearRect(0, 0, 120, 140);
      drawRider(f, 60, 132, { phase: (time * (other.speed > 0.5 ? 9 : 0)) % (Math.PI * 2), stand: 0, speed: other.speed, time });
      spatter(f, 60, 132, mud);
      // Tint the finished rider in one go: a filter on every little block is far too slow.
      ctx.filter = other.hue ? `hue-rotate(${other.hue}deg)` : 'none';
      ctx.globalAlpha = other.kind === 'ghost' ? 0.45 : 1;
      ctx.drawImage(frame, Math.round(x - 60 * size), Math.round(y - 132 * size), Math.round(120 * size), Math.round(140 * size));
      ctx.filter = 'none';
      ctx.globalAlpha = 1;
      drawText(ctx, other.label, x, Math.max(86, y - 128 * size), { align: 'center', color: other.kind === 'ghost' ? '#cfe0ff' : '#ffe14d' });
    });
}
