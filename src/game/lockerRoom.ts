/** The changing room behind the locker menu: lockers, a bench, the bike and the dancer. */
import { drawDancer, drawMedal, type Dancer } from './dancer';
import type { Ctx, Pt } from './pixel';
import { H, W, disc, hash, line, poly, rect } from './pixel';
import type { Look } from './wardrobe';
import { drawGlitter } from '../ui/levelMeter';

// Quiet greys and wood, so that the rider and the clothes stand out.
const FLOOR = 190;
/** Where the dancer stands: between the menu on the left and the song on the right. */
const SPOT = 272;

/** A bike from the side, centred between its axles. */
export function drawSideBike(ctx: Ctx, x: number, y: number, bike: Look['bike']): void {
  const p = (dx: number, dy: number): Pt => [x + dx, y + dy];
  const tube = (a: Pt, b: Pt, color: string, width = 3) => {
    line(ctx, a, b, width + 2, '#1b0f33');
    line(ctx, a, b, width, color);
  };
  for (const side of [-1, 1]) {
    const cx = x + side * 30;
    disc(ctx, cx, y, 22, 22, '#17131f');
    disc(ctx, cx, y, 19, 19, '#cfe0ff');
    // Only the back wheel is ever solid.
    const solid = side < 0 && bike.disc;
    disc(ctx, cx, y, 17, 17, solid || '#6b7383');
    if (!solid) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI;
        line(ctx, [cx - Math.cos(a) * 17, y - Math.sin(a) * 17], [cx + Math.cos(a) * 17, y + Math.sin(a) * 17], 1, '#9aa7bd');
      }
    }
    disc(ctx, cx, y, 3, 3, '#9aa7bd');
  }
  const rear = p(-30, 0);
  const front = p(30, 0);
  const crank = p(-4, 2);
  const seat = p(-12, -24);
  const headTop = p(19, -23);
  const headLow = p(22, -14);
  for (const [a, b] of [[rear, crank], [rear, seat], [crank, seat], [seat, headTop], [crank, headLow], [headTop, headLow]]) tube(a, b, bike.frame);
  tube(headLow, front, bike.frame, 2);
  tube(seat, p(-14, -30), '#9aa7bd', 2);
  rect(ctx, x - 21, y - 34, 14, 4, '#1b0f33');
  rect(ctx, x - 20, y - 33, 12, 2, bike.saddle);
  tube(headTop, p(25, -29), '#9aa7bd', 2);
  tube(p(25, -29), p(33, -28), bike.tape, 2);
  tube(p(33, -28), p(34, -21), bike.tape, 2);
  tube(p(34, -21), p(28, -19), bike.tape, 2);
  disc(ctx, crank[0], crank[1], 6, 6, '#9aa7bd');
  disc(ctx, crank[0], crank[1], 3, 3, '#17131f');
  tube(crank, p(3, 9), '#9aa7bd', 2);
  rect(ctx, x + 1, y + 9, 7, 3, '#17131f');
}

function locker(ctx: Ctx, x: number): void {
  rect(ctx, x, 50, 34, FLOOR - 50, '#2f3646');
  rect(ctx, x + 2, 52, 30, FLOOR - 56, '#566076');
  rect(ctx, x + 2, 52, 2, FLOOR - 56, '#667187');
  for (const top of [60, 166]) for (let v = 0; v < 3; v++) rect(ctx, x + 9, top + v * 4, 16, 1, '#333a4b');
  rect(ctx, x + 25, 112, 3, 10, '#aab2c2');
  rect(ctx, x + 11, 80, 12, 6, '#c4c9d4');
}

function bench(ctx: Ctx, x: number, wide: number): void {
  // Steel legs first, then two slats of wood.
  for (const leg of [x + 10, x + wide - 14]) {
    rect(ctx, leg, 180, 4, 28, '#2f3646');
    rect(ctx, leg - 4, 206, 12, 3, '#2f3646');
  }
  for (const [y, color] of [[173, '#a97c55'], [180, '#8d6344']] as const) {
    rect(ctx, x - 1, y - 1, wide + 2, 7, '#2f2320');
    rect(ctx, x, y, wide, 5, color);
    rect(ctx, x, y, wide, 1, '#c29a72');
  }
}

/** The medals of the levels reached, and the one being presented. */
export interface Medals {
  /** Highest level with a medal. Level 1 is where everyone starts, so it has none. */
  upTo: number;
  /** A medal just won, and the seconds since the rider came in; null once it is hung up. */
  wearing: { level: number; age: number } | null;
}

export const JUMPS = 5;
const JUMP = 0.7;
/** After the jumps the medal stays round the neck a moment, then goes on the locker. */
export const WORN = JUMPS * JUMP + 2.5;
/** As many as are drawn; older ones are under these anyway. */
const MOST_MEDALS = 40;

/** On the lockers behind: tidy at first, a heap as they add up, the latest on top. */
function hangMedals(ctx: Ctx, { upTo, wearing }: Medals): void {
  const last = wearing ? wearing.level - 1 : upTo;
  const mess = Math.min(1, Math.max(0, last - 4) / 10);
  for (let level = Math.max(2, last - MOST_MEDALS + 1); level <= last; level++) {
    const column = (level - 2) % 4;
    const x = Math.round(363 + column * 34 + (hash(level * 7) - 0.5) * 26 * mess);
    // Each new round hangs a little lower, so the ones under it still peek out.
    const lap = Math.floor((level - 2) / 4) % 4;
    const y = Math.round(74 + (column % 2) * 4 + lap * 14 + hash(level * 13 + 1) * 40 * mess);
    drawMedal(ctx, x, y, level, [363 + column * 34, 54], 3);
  }
}

export function drawLockerRoom(ctx: Ctx, dancer: Dancer, look: Look, medals: Medals): void {
  // Tiled wall
  rect(ctx, 0, 0, W, FLOOR, '#8b93a1');
  for (let y = 14; y < FLOOR; y += 18) rect(ctx, 0, y, W, 1, '#7d8593');
  for (let x = 6; x < W; x += 24) rect(ctx, x, 0, 1, FLOOR, '#7d8593');
  // A strip light above the open stretch of wall
  rect(ctx, 214, 16, 116, 6, '#eef0f4');
  rect(ctx, 210, 22, 124, 3, 'rgba(255,255,255,0.18)');
  // Rows of lockers either side, with plain wall behind the rider.
  for (let i = 0; i < 6; i++) locker(ctx, i * 34 - 2);
  for (let i = 0; i < 4; i++) locker(ctx, 346 + i * 34);
  hangMedals(ctx, medals);
  // Coat hooks, one with a towel and one with a bag
  rect(ctx, 214, 80, 118, 5, '#6a4a34');
  for (let x = 222; x < 330; x += 20) rect(ctx, x, 85, 2, 5, '#2f3646');
  poly(ctx, [[220, 88], [228, 88], [232, 132], [216, 132]], '#d9d4c8');
  rect(ctx, 216, 124, 16, 2, '#a9a398');
  line(ctx, [323, 89], [318, 102], 1, '#2f3646');
  line(ctx, [323, 89], [328, 102], 1, '#2f3646');
  rect(ctx, 314, 100, 18, 24, '#4a5266');
  rect(ctx, 316, 108, 14, 2, '#737c92');
  // Skirting and floor tiles
  rect(ctx, 0, FLOOR - 3, W, 3, '#4a5060');
  rect(ctx, 0, FLOOR, W, H - FLOOR, '#666d7c');
  for (const y of [FLOOR + 8, FLOOR + 20, FLOOR + 38, FLOOR + 62]) rect(ctx, 0, y, W, 1, '#565d6c');
  for (let i = -9; i <= 9; i++) line(ctx, [W / 2 + i * 30, FLOOR], [W / 2 + i * 64, H], 1, '#565d6c');

  bench(ctx, 172, 196);
  // A water bottle on the bench and a kit bag under it
  rect(ctx, 343, 160, 8, 13, '#2f3646');
  rect(ctx, 344, 162, 6, 10, '#9fc4cf');
  rect(ctx, 345, 157, 4, 3, '#2f3646');
  disc(ctx, 196, 202, 18, 9, '#2f3646');
  rect(ctx, 180, 196, 32, 12, '#4a5266');
  line(ctx, [188, 195], [204, 195], 2, '#2f3646');

  // The bike leans against the lockers.
  disc(ctx, 410, 210, 56, 4, 'rgba(20,16,32,0.3)');
  drawSideBike(ctx, 410, 188, look.bike);

  const { wearing } = medals;
  const up = wearing && wearing.age < JUMPS * JUMP ? Math.round(Math.abs(Math.sin((wearing.age / JUMP) * Math.PI)) * 44) : 0;
  if (up) disc(ctx, SPOT, H - 10, 40 - up / 3, 5, 'rgba(10,4,24,0.35)');
  ctx.save();
  ctx.translate(SPOT, H - 12 - up);
  ctx.scale(2, 2);
  drawDancer(ctx, 0, 0, look, dancer, wearing?.level ?? null);
  ctx.restore();
  if (wearing) drawGlitter(ctx, wearing.age);
}
