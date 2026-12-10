/** The rider off the bike, facing us and dancing to techno: moves picked at random, feet on the floor. */
import { drawText } from './font';
import { armWarmer, legWarmer, limb, printJersey, SKIN, trimShorts } from './outfit';
import type { Ctx, Pt } from './pixel';
import { disc, line, poly, rect } from './pixel';
import { drawHeadgear } from './rider';
import type { Look } from './wardrobe';

/** Joints as [sideways, height above the floor]. "l" is the one on our left. */
export interface Body {
  hip: Pt;
  chest: Pt;
  le: Pt;
  lh: Pt;
  re: Pt;
  rh: Pt;
  lk: Pt;
  lf: Pt;
  rk: Pt;
  rf: Pt;
}

interface Stance {
  body: Body;
  /** How far the left and right fist are pushed towards us, 0 to 1. */
  reach?: [number, number];
}

/** 1 right on the beat, falling away quickly: the shape of a kick drum. */
const onBeat = (beat: number) => Math.abs(Math.cos(Math.PI * beat)) ** 3;

/** Standing, knees giving on every beat. */
function stand(beat: number): Body {
  const dip = onBeat(beat) * 3;
  return {
    hip: [0, 47 - dip], chest: [0, 77 - dip],
    le: [-20, 63 - dip], lh: [-19, 49 - dip], re: [20, 63 - dip], rh: [19, 49 - dip],
    lk: [-9 - dip, 25], lf: [-11, 2], rk: [9 + dip, 25], rf: [11, 2],
  };
}

/** An arm pumping straight out at us: from the ribs (0) to out in front of the chest (1). */
function frontArm(side: number, out: number): { elbow: Pt; hand: Pt } {
  return {
    elbow: [side * (25 - out * 5), 60 + out * 8],
    hand: [side * (20 - out * 12), 54 + out * 16],
  };
}

export const MOVES: Record<string, (beat: number) => Stance> = {
  // Knees on the kick, elbows in, fists working low.
  bounce: (t) => {
    const b = stand(t);
    const hit = onBeat(t);
    return { body: { ...b, le: [-21, 62 - hit * 4], lh: [-13, 60 - hit * 8], re: [21, 62 - hit * 4], rh: [13, 60 - hit * 8] } };
  },
  // One fist to the ceiling on every kick, the other held at the chest; sides swap each bar.
  'fist pump': (t) => {
    const b = stand(t);
    const right = Math.floor(t / 4) % 2 === 0;
    const up = onBeat(t) * 14;
    const high: [Pt, Pt] = [[22, 84 + up * 0.5], [17, 90 + up]];
    const held: [Pt, Pt] = [[20, 62], [7, 70]];
    const [le, lh] = right ? held : high;
    const [re, rh] = right ? high : held;
    return { body: { ...b, le: [-le[0], le[1]], lh: [-lh[0], lh[1]], re, rh } };
  },
  'hands up': (t) => {
    const b = stand(t);
    const sway = Math.sin((Math.PI * t) / 2) * 5;
    const push = onBeat(t) * 6;
    return {
      body: { ...b, chest: [sway, b.chest[1]], le: [-23 + sway, 84], lh: [-20 + sway, 98 + push], re: [23 + sway, 84], rh: [20 + sway, 98 + push] },
    };
  },
  'running man': (t) => {
    const b = stand(t);
    const left = Math.floor(t) % 2 === 0;
    return {
      body: {
        ...b,
        lk: left ? [-12, 35] : [-9, 24], lf: left ? [-11, 14] : [-15, 2],
        rk: left ? [9, 24] : [12, 35], rf: left ? [15, 2] : [11, 14],
        le: [-21, left ? 68 : 62], lh: [-14, left ? 76 : 56], re: [21, left ? 62 : 68], rh: [14, left ? 56 : 76],
      },
    };
  },
  // Heels and toes slide out and in, arms swinging across the body.
  shuffle: (t) => {
    const b = stand(t);
    const out = Math.sin(Math.PI * t);
    return {
      body: {
        ...b, hip: [out * 4, b.hip[1] - 2], chest: [out * 2, b.chest[1] - 2],
        lk: [-9 - Math.max(0, -out) * 7, 24], lf: [-11 - Math.max(0, -out) * 14, 2],
        rk: [9 + Math.max(0, out) * 7, 24], rf: [11 + Math.max(0, out) * 14, 2],
        le: [-20 + out * 5, 63], lh: [-10 + out * 17, 60], re: [20 + out * 5, 63], rh: [10 + out * 17, 60],
      },
    };
  },
  // One arm drives out in front on every kick; sides swap each bar.
  'front pump': (t) => {
    const b = stand(t);
    const right = Math.floor(t / 4) % 2 === 0;
    const out = onBeat(t);
    const arm = frontArm(right ? 1 : -1, out);
    return {
      body: right ? { ...b, re: arm.elbow, rh: arm.hand } : { ...b, le: arm.elbow, lh: arm.hand },
      reach: right ? [0, out] : [out, 0],
    };
  },
  // Both arms in front, one after the other, a beat each.
  pistons: (t) => {
    const b = stand(t);
    const out = (1 + Math.cos(Math.PI * t)) / 2;
    const l = frontArm(-1, out);
    const r = frontArm(1, 1 - out);
    return { body: { ...b, le: l.elbow, lh: l.hand, re: r.elbow, rh: r.hand }, reach: [out, 1 - out] };
  },
  punches: (t) => {
    const b = stand(t);
    const left = Math.floor(t) % 2 === 0;
    return {
      body: {
        ...b, chest: [left ? -3 : 3, b.chest[1]],
        le: left ? [-26, 76] : [-20, 62], lh: left ? [-32, 80] : [-9, 72],
        re: left ? [20, 62] : [26, 76], rh: left ? [9, 72] : [32, 80],
      },
    };
  },
};

const NAMES = Object.keys(MOVES);
/** Beats a move lasts before the next one, and beats spent easing into it. */
const LENGTH = 8;
const EASE = 0.5;

export class Dancer {
  move: string;
  /** All beats danced; its fraction is the place within the music's beat. */
  beats = 0;
  /** Seconds, for hair. */
  time = 0;
  /** The beat the move began on, and the moment it was changed. */
  private start = 0;
  private changed = 0;
  private from: Body | null = null;
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
    this.move = NAMES[Math.floor(random() * NAMES.length)];
  }

  /** Beats into the move. */
  get beat(): number {
    return this.beats - this.start;
  }

  /** Something else, now. */
  next(): void {
    this.from = this.stance().body;
    const others = NAMES.filter((n) => n !== this.move);
    this.move = others[Math.floor(this.random() * others.length)];
    // Moves count from a whole beat, so every one of them lands with the music.
    this.start = Math.floor(this.beats);
    this.changed = this.beats;
  }

  /** `music` is the beat being heard, if there is any; the dancing falls into step with it. */
  update(dt: number, bpm: number, music: number | null = null): void {
    this.time += dt;
    this.beats += (dt * bpm) / 60;
    if (music !== null) {
      // Half a beat out at most; close the gap without a visible jerk.
      const off = ((((music - this.beats) % 1) + 1.5) % 1) - 0.5;
      this.beats += off * Math.min(1, dt * 8);
    }
    if (this.beat >= LENGTH) this.next();
  }

  stance(): Stance {
    const now = MOVES[this.move](this.beat);
    const since = this.beats - this.changed;
    if (!this.from || since >= EASE) return now;
    const k = Math.max(0, since) / EASE;
    const from = this.from;
    const body = Object.fromEntries(
      Object.entries(now.body).map(([joint, [x, h]]) => {
        const [x0, h0] = from[joint as keyof Body];
        return [joint, [x0 + (x - x0) * k, h0 + (h - h0) * k]];
      }),
    ) as unknown as Body;
    return { ...now, body };
  }
}

/** A medal on its ribbon: `from` is what the ribbon hangs on, `spread` how wide it starts. */
export function drawMedal(ctx: Ctx, x: number, y: number, level: number, from: Pt, spread: number): void {
  for (const [side, color] of [[-1, '#ff3fa4'], [1, '#14d9c4']] as const) line(ctx, [from[0] + side * spread, from[1]], [x + side * 2, y - 4], 3, color);
  disc(ctx, x, y, 8, 8, '#1b0f33');
  disc(ctx, x, y, 7, 7, '#c98f1e');
  disc(ctx, x, y, 6, 6, '#ffe14d');
  drawText(ctx, String(level), x + 1, y - 3, { align: 'center', color: '#3a2200', shadow: '#ffe14d' });
}

/** (x, y) is the floor between the feet. */
export function drawDancer(ctx: Ctx, x: number, y: number, look: Look, dancer: Dancer, medal: number | null = null): void {
  const { body: b, reach = [0, 0] } = dancer.stance();
  const { jersey, shorts, socks, warmers, arms, shoes, gloves, head, glasses } = look;
  const at = ([dx, h]: Pt): Pt => [x + dx, y - h];
  const hip = at(b.hip);
  const chest = at(b.chest);
  const hx = chest[0] + (chest[0] - hip[0]) * 0.3;
  const hy = chest[1] - 15;
  const sway = Math.sin(dancer.beats * Math.PI);

  disc(ctx, x + b.hip[0], y + 1, 24, 4, 'rgba(10,4,24,0.45)');

  const hair = (rows: number, wide: number) => {
    for (let i = 0; i < rows; i++) {
      const half = wide - Math.max(0, i - rows * 0.55) * 0.5;
      const left = hx - half + (sway * i) / rows * 2;
      rect(ctx, left - 1, hy - 4 + i, half * 2 + 2, 1, SKIN.outline);
      rect(ctx, left, hy - 4 + i, half * 2, 1, SKIN.hair);
      for (let k = 2; k < half * 2 - 1; k += 4) rect(ctx, left + k + ((i >> 2) % 2), hy - 4 + i, 1, 1, SKIN.hairDark);
    }
  };
  // Long hair falls behind the shoulders.
  hair(28, 12);

  for (const side of [-1, 1]) {
    const top: Pt = [hip[0] + side * 6, hip[1] + 1];
    const knee = at(side < 0 ? b.lk : b.rk);
    const foot = at(side < 0 ? b.lf : b.rf);
    limb(ctx, top, knee, 8, SKIN.skin);
    limb(ctx, knee, foot, 5, SKIN.skin);
    const hem: Pt = [top[0] + (knee[0] - top[0]) * 0.62, top[1] + (knee[1] - top[1]) * 0.62];
    limb(ctx, top, hem, 10, shorts.base);
    trimShorts(ctx, shorts, top, hem, side);
    const sock: Pt = [knee[0] + (foot[0] - knee[0]) * 0.62, knee[1] + (foot[1] - knee[1]) * 0.62];
    limb(ctx, sock, foot, 5, socks.color);
    rect(ctx, sock[0] - 3, sock[1], 6, 2, socks.ring);
    legWarmer(ctx, warmers, knee, foot);
    const toe = foot[0] + (side < 0 ? -8 : -3);
    rect(ctx, toe - 1, foot[1] - 3, 13, 7, SKIN.outline);
    rect(ctx, toe, foot[1] - 2, 11, 5, shoes.color);
    rect(ctx, side < 0 ? toe : toe + 7, foot[1] - 1, 4, 4, shoes.toe);
  }

  // Hips and torso
  poly(ctx, [[hip[0] - 12, hip[1] - 5], [hip[0] + 12, hip[1] - 5], [hip[0] + 11, hip[1] + 4], [hip[0], hip[1] + 6], [hip[0] - 11, hip[1] + 4]], shorts.base);
  line(ctx, [hip[0], hip[1] - 1], [hip[0], hip[1] + 5], 1, shorts.dark);
  const torso = (u: number, v: number): Pt => [
    hip[0] + (chest[0] - hip[0]) * v + u * (10 + 5 * v),
    hip[1] - 3 + (chest[1] - hip[1] + 3) * v,
  ];
  poly(ctx, [torso(-1.1, 1), torso(-0.5, 1.18), torso(0.5, 1.18), torso(1.1, 1), torso(1.08, 0), torso(-1.08, 0)], SKIN.outline);
  poly(ctx, [torso(-1, 0.99), torso(-0.5, 1.13), torso(0.5, 1.13), torso(1, 0.99), torso(1, 0.03), torso(-1, 0.03)], jersey.base);
  printJersey(ctx, jersey, torso);
  line(ctx, torso(-0.9, 0.04), torso(0.9, 0.04), 3, jersey.band);
  // Collar and zip
  line(ctx, torso(-0.35, 1.1), torso(0, 0.9), 2, jersey.dark);
  line(ctx, torso(0.35, 1.1), torso(0, 0.9), 2, jersey.dark);
  rect(ctx, hx - 3, hy + 6, 6, 5, SKIN.skin);

  for (const side of [-1, 1]) {
    const shoulder: Pt = [chest[0] + side * 13, chest[1] + 2];
    const elbow = at(side < 0 ? b.le : b.re);
    const hand = at(side < 0 ? b.lh : b.rh);
    limb(ctx, shoulder, elbow, 5, SKIN.skin);
    const near = reach[side < 0 ? 0 : 1];
    limb(ctx, elbow, hand, 4 + Math.round(near * 3), SKIN.skin);
    armWarmer(ctx, arms, shoulder, elbow, hand);
    // Short sleeve
    limb(ctx, shoulder, [shoulder[0] + (elbow[0] - shoulder[0]) * 0.55, shoulder[1] + (elbow[1] - shoulder[1]) * 0.55], 6, jersey.base);
    if (near > 0.5) {
      // A fist coming towards us gets bigger, knuckles first.
      disc(ctx, hand[0], hand[1], 5, 5, SKIN.outline);
      disc(ctx, hand[0], hand[1], 4, 4, gloves.color || SKIN.skin);
      for (const k of [-3, -1, 1, 3]) rect(ctx, hand[0] + k, hand[1] - 3, 1, 3, SKIN.skin);
      continue;
    }
    rect(ctx, hand[0] - 3, hand[1] - 3, 6, 6, SKIN.outline);
    rect(ctx, hand[0] - 2, hand[1] - 2, 5, 4, gloves.color || SKIN.skin);
    rect(ctx, hand[0] - 1, hand[1] - 4, 3, 2, SKIN.skin);
  }

  disc(ctx, hx, hy, 10, 10, SKIN.outline);
  disc(ctx, hx, hy, 9, 9, SKIN.skin);
  // Fringe and the hair framing the face
  poly(ctx, [[hx - 10, hy - 1], [hx - 8, hy - 8], [hx, hy - 11], [hx + 8, hy - 8], [hx + 10, hy - 1], [hx + 6, hy - 5], [hx - 2, hy - 4], [hx - 7, hy - 3]], SKIN.hair);
  for (const side of [-1, 1]) line(ctx, [hx + side * 9, hy - 2], [hx + side * 10 + sway / 2, hy + 10], 3, SKIN.hair);
  for (const side of [-1, 1]) {
    rect(ctx, hx + side * 4 - 1, hy - 1, 2, 3, SKIN.outline);
    rect(ctx, hx + side * 6 - 1, hy + 3, 2, 2, '#ff8f8f');
  }
  const open = Math.abs(Math.sin(dancer.beats * Math.PI)) > 0.6;
  rect(ctx, hx - 3, hy + 4, 6, open ? 3 : 1, '#8a2a48');
  if (open) rect(ctx, hx - 2, hy + 4, 4, 1, '#ffffff');
  rect(ctx, hx - 4, hy + 3, 1, 1, '#8a2a48');
  rect(ctx, hx + 3, hy + 3, 1, 1, '#8a2a48');
  drawHeadgear(ctx, head, hx, hy, 'front');
  drawGlasses(ctx, glasses, hx, hy);
  if (medal !== null) drawMedal(ctx, chest[0], chest[1] + 9, medal, [hx, hy + 9], 8);
}

function drawGlasses(ctx: Ctx, glasses: Look['glasses'], hx: number, hy: number): void {
  const { kind, frame, lens } = glasses;
  if (kind === 'none') return;
  if (kind === 'shield') {
    rect(ctx, hx - 10, hy - 3, 20, 7, frame);
    rect(ctx, hx - 8, hy - 1, 16, 4, lens);
    rect(ctx, hx - 1, hy + 2, 2, 2, SKIN.skin);
    rect(ctx, hx - 6, hy - 1, 3, 1, '#ffffff');
    return;
  }
  if (kind === 'shutter') {
    rect(ctx, hx - 9, hy - 3, 18, 7, lens);
    for (const dy of [-3, -1, 1, 3]) rect(ctx, hx - 9, hy + dy, 18, 1, frame);
    rect(ctx, hx - 1, hy - 3, 2, 7, frame);
    return;
  }
  rect(ctx, hx - 2, hy - 1, 4, 1, frame);
  if (kind === 'star') {
    for (const side of [-1, 1]) {
      const cx = hx + side * 5;
      poly(ctx, [[cx, hy - 6], [cx + 2, hy - 2], [cx + 6, hy - 1], [cx + 2, hy + 1], [cx + 4, hy + 5], [cx, hy + 3], [cx - 4, hy + 5], [cx - 2, hy + 1], [cx - 6, hy - 1], [cx - 2, hy - 2]], frame);
      rect(ctx, cx - 2, hy - 1, 4, 3, lens);
    }
    return;
  }
  if (kind === 'cat') {
    for (const side of [-1, 1]) {
      const cx = hx + side * 5;
      poly(ctx, [[cx - side * 4, hy - 2], [cx + side * 6, hy - 5], [cx + side * 4, hy + 3], [cx - side * 3, hy + 3]], frame);
      rect(ctx, cx - 2, hy - 1, 5, 3, lens);
    }
    return;
  }
  for (const side of [-1, 1]) {
    const cx = hx + side * 5;
    if (kind === 'round') {
      disc(ctx, cx, hy, 4, 4, frame);
      disc(ctx, cx, hy, 3, 3, lens);
    } else {
      rect(ctx, cx - 4, hy - 3, 8, kind === 'aviator' ? 6 : 7, frame);
      rect(ctx, cx - 3, hy - 2, 6, kind === 'aviator' ? 4 : 5, lens);
      // Aviators hang lower on the outside.
      if (kind === 'aviator') rect(ctx, side < 0 ? cx - 3 : cx - 1, hy + 3, 4, 2, frame);
    }
    rect(ctx, cx - 2, hy - 1, 1, 1, '#ffffff');
  }
}
