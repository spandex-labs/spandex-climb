/** The fictional rider, seen from behind. Drawn entirely in code. */
import { drawBottle, drawItem, type ActPose, type HandPose, type Kit, type Reach } from './antics';
import { armWarmer, legWarmer, limb, printJersey, SKIN, trimShorts } from './outfit';
import type { Ctx, Pt } from './pixel';
import { disc, line, poly, rect } from './pixel';
import { DEFAULT_LOOK, type Look } from './wardrobe';

export interface RiderPose {
  /** Crank angle, radians. */
  phase: number;
  /** 0 = seated, 1 = fully out of the saddle. */
  stand: number;
  /** m/s, drives how much the hair flows. */
  speed: number;
  time: number;
  /** 0 = hands on the bars, 1 = sitting up with both arms in the air. */
  cheer?: number;
  /** Drinking, eating, grabbing a feed bag and so on. */
  act?: ActPose | null;
  kit?: Kit;
  /** Lean into a corner: positive to the right. */
  lean?: number;
  /** 0..1, folded over the bars on a descent. */
  tuck?: number;
  /** Clothes and bike from the locker room. */
  look?: Look;
}

const C = {
  ...SKIN,
  tyre: '#17131f',
  rim: '#cfe0ff',
  metal: '#9aa7bd',
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** (x, y) is where the rear tyre touches the road. */
export function drawRider(ctx: Ctx, x: number, y: number, pose: RiderPose): void {
  const { phase, stand, time } = pose;
  const s = Math.sin(phase);
  const cheer = pose.cheer ?? 0;
  const act = pose.act ?? null;
  const kit = pose.kit ?? { cage: 'full', gilet: false, unzipped: false, satchel: false };
  const sit = Math.max(cheer, act?.sit ?? 0);
  const { jersey, shorts, socks, warmers, arms, shoes, gloves, head, glasses, bike } = pose.look ?? DEFAULT_LOOK;
  const tuck = act ? 0 : (pose.tuck ?? 0);
  const calm = 1 - sit; // no rocking while riding no-handed
  const bikeLean = -s * mix(0.02, 0.16, stand) * calm + (pose.lean ?? 0);
  const bodyLean = s * mix(0.025, -0.02, stand) * calm + (pose.lean ?? 0) * 0.25;
  const bob = Math.abs(Math.cos(phase)) * mix(0.8, 3, stand) * calm + Math.abs(Math.sin(time * 6)) * 2 * cheer;

  const onBike = (dx: number, h: number): Pt => [x + dx + bikeLean * h, y - h];
  const hipH = mix(47, 58, stand) + bob;
  const hipX = s * mix(1.2, 5, stand);
  const shoulderH = mix(mix(mix(70, 84, stand), 82, sit), 59, tuck) + bob;
  const body = (dx: number, h: number): Pt => [x + hipX + dx + bodyLean * (h - hipH) * 3, y - h];

  // Shadow
  disc(ctx, x, y + 1, 22, 3, 'rgba(20,8,40,0.35)');

  // Handlebar, brake hoods and tape (furthest from the camera)
  const barH = 52;
  const barL = onBike(-18, barH);
  const barR = onBike(18, barH);
  limb(ctx, barL, barR, 2, C.metal);
  for (const side of [-1, 1]) {
    const top = onBike(side * 18, barH);
    const drop = onBike(side * 18, barH - 8);
    limb(ctx, top, drop, 2, bike.tape);
    rect(ctx, top[0] - 2, top[1] - 3, 4, 4, C.outline);
  }
  limb(ctx, onBike(0, barH), onBike(0, 24), 3, bike.frame);

  const headAt = body((act?.turn ?? 0) * 3, shoulderH + 13 - (act?.nod ?? 0) * 3 - tuck * 4);

  /** Bottles are drawn last so that the head never hides the tip. */
  const bottles: { at: Pt; to: Pt; empty: boolean }[] = [];

  /** Where a hand is for each kind of reach, and where its elbow goes. */
  const place = (reach: Reach, side: number, bottle: boolean): [Pt, Pt] => {
    const shoulder = body(side * 11, shoulderH - 3);
    const from = (dx: number, dy: number): Pt => [shoulder[0] + side * dx, shoulder[1] + dy];
    const face = (dx: number, dy: number): Pt => [headAt[0] + side * dx, headAt[1] + dy];
    switch (reach) {
      case 'cage': return [onBike(side * 8, 44), from(4, 14)];
      // A bottle is held up and out, so that it can be tipped into the mouth.
      case 'mouth': return bottle ? [face(14, -3), from(13, 4)] : [face(9, 4), from(7, 2)];
      case 'over': return [face(5, -17), from(7, -12)];
      case 'out': return [from(24, 2), from(12, 7)];
      case 'throw': return [from(30, -16), from(17, -2)];
      case 'pocket': return [body(side * 5, hipH + 11), from(11, 14)];
      case 'ear': return [face(10, 0), from(14, 6)];
      case 'brow': return [face(3, -5), from(15, -2)];
      case 'chest': return [body(side * 4, shoulderH - 11), from(8, 11)];
      case 'collar': return [body(side * 8, shoulderH + 3), from(12, 7)];
      case 'shoe': return [onBike(side * 13, 30), from(9, 18)];
      case 'down': return [from(13 + Math.sin(time * 22) * 2, 29), from(9, 15)];
      case 'stem': return [onBike(side * 3, 55), from(5, 10)];
      case 'up': return [from(19 + Math.sin(time * 11) * 5, -28), from(17, -6)];
      case 'wide': return [from(30, 3), from(16, -1)];
      default: {
        const grip = onBike(side * 18, barH + 1 - tuck * 6);
        const elbow: Pt = [(shoulder[0] + grip[0]) / 2 + side * mix(mix(6, 4, stand), 1, tuck), (shoulder[1] + grip[1]) / 2 + 2];
        // Sitting up with nothing to do, the arms hang.
        if (sit > 0.5 && cheer < 0.5) return [from(11, 27), from(9, 14)];
        return [grip, elbow];
      }
    }
  };

  const handFor = (side: number): HandPose | null => (act ? (side < 0 ? act.left : act.right) : null);
  /** On the bars the arms are beyond the body; anywhere near the head or back, in front of it. */
  const inFront = (side: number) => {
    const hand = handFor(side);
    return cheer >= 0.4 || (!!hand && !['bars', 'cage', 'shoe', 'stem', 'chest'].includes(hand.to));
  };

  const arm = (side: number) => {
    const shoulder = body(side * 11, shoulderH - 3);
    const doing = handFor(side);
    const bottle = doing?.item === 'bottle' || doing?.item === 'empty';
    let [hand, elbow] = place(doing?.to ?? 'bars', side, bottle);
    if (doing && doing.k < 1) {
      const [h0, e0] = place(doing.from, side, bottle);
      hand = [mix(h0[0], hand[0], doing.k), mix(h0[1], hand[1], doing.k)];
      elbow = [mix(e0[0], elbow[0], doing.k), mix(e0[1], elbow[1], doing.k)];
    }
    // Fists pumping alternately above the head.
    const pump = Math.sin(time * 9 + (side > 0 ? Math.PI : 0)) * 3;
    const raised: Pt = [shoulder[0] + side * 22, shoulder[1] - 27 + pump];
    const bent: Pt = [shoulder[0] + side * 17, shoulder[1] - 6 + pump / 2];
    hand = [mix(hand[0], raised[0], cheer), mix(hand[1], raised[1], cheer)];
    elbow = [mix(elbow[0], bent[0], cheer), mix(elbow[1], bent[1], cheer)];
    limb(ctx, shoulder, elbow, 5, C.skin);
    limb(ctx, elbow, hand, 4, C.skin);
    armWarmer(ctx, arms, shoulder, elbow, hand);
    rect(ctx, hand[0] - 2, hand[1] - 2, 5, 4, gloves.color || C.skin);
    if (!doing?.item) return;
    if (!bottle) {
      drawItem(ctx, doing.item, hand[0], hand[1] - 4);
      return;
    }
    // The cap always points at the head; drinking, it is upside down at 45 degrees out.
    const drinking = doing.to === 'mouth' && doing.k > 0.4;
    const dx = drinking ? -side : headAt[0] - hand[0];
    const dy = drinking ? 1 : headAt[1] - hand[1];
    const length = Math.hypot(dx, dy) || 1;
    bottles.push({ at: hand, to: [dx / length, dy / length], empty: doing.item === 'empty' });
  };
  for (const side of [-1, 1]) if (!inFront(side)) arm(side);

  // Legs and pedals
  const crankH = 19;
  for (const side of [-1, 1]) {
    // side -1 = left. Pedals are half a turn apart.
    const lift = side === -1 ? s : -s;
    const foot = onBike(side * 10, crankH + lift * 9);
    const hip = body(side * 6, hipH - 1);
    const knee: Pt = [
      (hip[0] + foot[0]) / 2 + side * (4 + Math.max(0, lift) * 4),
      (hip[1] + foot[1]) / 2 - 3 - Math.max(0, lift) * 3,
    ];
    limb(ctx, onBike(side * 2, crankH), onBike(side * 9, crankH + lift * 9), 2, C.metal);
    limb(ctx, hip, knee, 7, C.skin);
    // Shorts cover the upper two thirds of the thigh.
    const hem: Pt = [mix(hip[0], knee[0], 0.62), mix(hip[1], knee[1], 0.62)];
    limb(ctx, hip, hem, 9, shorts.base);
    trimShorts(ctx, shorts, hip, hem, side);
    limb(ctx, knee, foot, 5, C.skin);
    const sockTop: Pt = [mix(knee[0], foot[0], 0.72), mix(knee[1], foot[1], 0.72)];
    limb(ctx, sockTop, foot, 4, socks.color);
    rect(ctx, sockTop[0] - 2, sockTop[1], 4, 1, socks.ring);
    legWarmer(ctx, warmers, knee, foot);
    rect(ctx, foot[0] - 4, foot[1] - 1, 8, 6, C.outline);
    rect(ctx, foot[0] - 3, foot[1], 6, 4, shoes.color);
    rect(ctx, foot[0] - 3, foot[1] + 3, 6, 1, shoes.toe);
  }

  // Rear wheel, seen edge-on, with a rolling tread highlight
  for (let h = 0; h <= 36; h++) {
    const [px, py] = onBike(0, h);
    const edge = h < 2 || h > 34 ? 2 : 3;
    rect(ctx, px - edge - 1, py, edge * 2 + 2, 1, C.outline);
    rect(ctx, px - edge, py, edge * 2, 1, C.tyre);
    if (Math.floor(h + time * pose.speed * 6) % 7 === 0) rect(ctx, px - 1, py, 2, 1, '#4b4363');
    // A solid wheel shows its colour down the middle.
    if (h > 5 && h < 31) rect(ctx, bike.disc ? px - 1 : px, py, bike.disc ? 2 : 1, 1, bike.disc || C.rim);
  }
  // Seat stays, seat post and saddle
  limb(ctx, onBike(-4, 19), onBike(-1, 40), 1, bike.frame);
  limb(ctx, onBike(4, 19), onBike(1, 40), 1, bike.frame);
  limb(ctx, onBike(0, 38), onBike(0, 45), 2, bike.frame);
  const saddle = onBike(0, 46);
  rect(ctx, saddle[0] - 5, saddle[1] - 2, 10, 4, C.outline);
  rect(ctx, saddle[0] - 4, saddle[1] - 1, 8, 2, bike.saddle);
  // The spare bottle rides in a cage behind the saddle.
  const inHand = [act?.left.item, act?.right.item].some((i) => i === 'bottle' || i === 'empty');
  if (!inHand && kit.cage !== 'none') drawItem(ctx, kit.cage === 'full' ? 'bottle' : 'empty', saddle[0] + 9, saddle[1] + 5);

  // Hips
  poly(ctx, [body(-12, hipH + 5), body(12, hipH + 5), body(10, hipH - 4), body(2, hipH - 6), body(-2, hipH - 6), body(-10, hipH - 4)], C.outline);
  poly(ctx, [body(-11, hipH + 4), body(11, hipH + 4), body(9, hipH - 3), body(2, hipH - 4), body(-2, hipH - 4), body(-9, hipH - 3)], shorts.base);
  line(ctx, body(0, hipH + 2), body(0, hipH - 3), 1, shorts.dark);

  // Torso
  poly(ctx, [body(-17, shoulderH), body(-9, shoulderH + 5), body(9, shoulderH + 5), body(17, shoulderH), body(11, hipH + 4), body(-11, hipH + 4)], C.outline);
  poly(ctx, [body(-15, shoulderH - 1), body(-8, shoulderH + 4), body(8, shoulderH + 4), body(15, shoulderH - 1), body(10, hipH + 5), body(-10, hipH + 5)], jersey.base);
  const mid = (shoulderH + hipH) / 2;
  printJersey(ctx, jersey, (u, v) => body(u * mix(10, 14, v), mix(hipH + 5, shoulderH - 1, v)));
  line(ctx, body(-10, hipH + 6), body(10, hipH + 6), 3, jersey.band);
  line(ctx, body(-10, hipH + 9), body(-12, shoulderH - 4), 1, jersey.dark);
  line(ctx, body(10, hipH + 9), body(12, shoulderH - 4), 1, jersey.dark);
  if (kit.gilet) {
    poly(ctx, [body(-13, shoulderH - 1), body(-7, shoulderH + 4), body(7, shoulderH + 4), body(13, shoulderH - 1), body(10, hipH + 6), body(-10, hipH + 6)], '#3b4478');
    line(ctx, body(0, shoulderH + 3), body(0, hipH + 7), 1, '#cfe0ff');
    line(ctx, body(-9, mid), body(9, mid), 1, '#cfe0ff');
  } else if (kit.unzipped) {
    // An open jersey flaps out at the sides.
    for (const side of [-1, 1]) {
      const flap = Math.sin(time * 17 + side) * 2;
      poly(ctx, [body(side * 12, mid + 8), body(side * (19 + flap), mid - 3), body(side * 10, hipH + 8)], jersey.dark);
    }
  }
  if (act?.satchel || kit.satchel) {
    line(ctx, body(-12, shoulderH + 1), body(10, hipH + 12), 2, '#f4f0e8');
    drawItem(ctx, 'bag', ...body(13, hipH + 11));
  }

  for (const side of [-1, 1]) if (inFront(side)) arm(side);

  // Head, long hair, headgear and glasses
  const [hx, hy] = headAt;
  rect(ctx, hx - 4, hy + 4, 8, 6, C.skinDark);
  disc(ctx, hx, hy, 9, 9, C.outline);
  disc(ctx, hx, hy, 8, 8, C.hair);
  rect(ctx, hx - 10, hy - 1, 3, 4, C.skin);
  rect(ctx, hx + 7, hy - 1, 3, 4, C.skin);
  const flow = Math.min(1, pose.speed / 11);
  for (let i = 0; i < 19; i++) {
    const half = 8 - Math.max(0, i - 9) * 0.45;
    const wave = Math.sin(time * 9 - i * 0.45) * i * 0.13 * flow - bodyLean * i * 4;
    const left = hx - half + wave;
    rect(ctx, left - 1, hy + 2 + i, half * 2 + 2, 1, C.outline);
    rect(ctx, left, hy + 2 + i, half * 2, 1, C.hair);
    for (let k = 2; k < half * 2 - 1; k += 4) {
      rect(ctx, left + k + ((i >> 2) % 2), hy + 2 + i, 1, 1, C.hairDark);
    }
  }
  drawHeadgear(ctx, head, hx, hy, 'back');
  if (glasses.kind !== 'none') {
    // From behind only the arms of the glasses show, hooked over the ears.
    for (const side of [-1, 1]) {
      rect(ctx, hx + (side < 0 ? -11 : 7), hy - 1, 4, 2, glasses.frame);
      rect(ctx, hx + side * 11 - 1, hy - 1, 2, 3, glasses.lens);
    }
  }
  const turn = act?.turn ?? 0;
  if (Math.abs(turn) > 0.4) {
    // A glance over the shoulder shows the side of the face.
    const side = Math.sign(turn);
    rect(ctx, side > 0 ? hx + 3 : hx - 9, hy + 1, 6, 8, C.skin);
    rect(ctx, hx + side * 6 - 1, hy + 2, 2, 2, C.outline);
    rect(ctx, hx + side * 9 - 1, hy + 4, 2, 2, C.skinDark);
    if (glasses.kind !== 'none') {
      rect(ctx, side > 0 ? hx + 4 : hx - 10, hy + 1, 6, 3, glasses.frame);
      rect(ctx, side > 0 ? hx + 6 : hx - 9, hy + 2, 3, 2, glasses.lens);
    }
  }

  for (const b of bottles) drawBottle(ctx, b.at[0], b.at[1], b.to[0], b.to[1], b.empty, 1.15);

  if (act?.pouring) {
    // Water over the head and down the back.
    for (let i = 0; i < 34; i++) {
      const k = (time * 1.9 + i * 0.137) % 1;
      const spread = ((i * 7) % 19) - 9;
      rect(ctx, hx + spread * (0.5 + k) + 2, hy - 12 + k * k * 52, 1, k > 0.5 ? 3 : 2, i % 3 ? '#8ef0ff' : '#ffffff');
    }
  }
  if (act?.spray) {
    for (let i = 0; i < 14; i++) {
      const k = (time * 3 + i * 0.211) % 1;
      rect(ctx, hx + act.spray * (10 + k * 30), hy + 4 + k * k * 18 + (i % 3), 2, 1, '#e8f6ff');
    }
  }
}

/** What is worn on the head, over the hair, seen from behind or from the front. */
export function drawHeadgear(ctx: Ctx, gear: Look['head'], hx: number, hy: number, view: 'back' | 'front'): void {
  const { kind, color, accent } = gear;
  const front = view === 'front';
  switch (kind) {
    case 'band':
      rect(ctx, hx - 9, hy - (front ? 6 : 3), 18, 4, color);
      rect(ctx, hx - 9, hy - (front ? 5 : 2), 18, 1, accent);
      return;
    case 'sweatband':
      rect(ctx, hx - 10, hy - 7, 20, 7, SKIN.outline);
      rect(ctx, hx - 9, hy - 6, 18, 5, color);
      rect(ctx, hx - 9, hy - 5, 18, 1, accent);
      rect(ctx, hx - 9, hy - 3, 18, 1, accent);
      return;
    case 'cap':
      poly(ctx, [[hx - 10, hy - 2], [hx - 8, hy - 9], [hx - 3, hy - 12], [hx + 3, hy - 12], [hx + 8, hy - 9], [hx + 10, hy - 2]], color);
      rect(ctx, hx - 9, hy - 4, 18, 2, accent);
      // The peak, turned to the front.
      if (front) {
        rect(ctx, hx - 11, hy - 3, 22, 3, SKIN.outline);
        rect(ctx, hx - 10, hy - 3, 20, 2, accent);
      }
      return;
    case 'visor':
      rect(ctx, hx - 10, hy - 6, 20, 3, color);
      rect(ctx, hx - (front ? 12 : 11), hy - 4, front ? 24 : 22, 2, front ? color : accent);
      if (front) rect(ctx, hx - 9, hy - 5, 18, 1, accent);
      return;
    case 'scrunchie':
      for (const dx of [-5, 0, 5]) disc(ctx, hx + dx + (front ? 8 : 0), hy - 9 + (front ? 1 : 0) + Math.abs(dx) / 4, 3, 3, dx ? color : accent);
      return;
    case 'bandana':
      poly(ctx, [[hx - 10, hy - 1], [hx - 7, hy - 9], [hx, hy - 11], [hx + 7, hy - 9], [hx + 10, hy - 1], [hx, hy - 4]], color);
      for (const [dx, dy] of [[-5, -6], [1, -8], [5, -5]]) rect(ctx, hx + dx, hy + dy, 1, 1, accent);
      // The knot's two tails.
      line(ctx, [hx + 9, hy - 2], [hx + 15, hy + 3], 2, color);
      line(ctx, [hx + 9, hy - 2], [hx + 16, hy - 2], 2, color);
      return;
    case 'bow':
      for (const side of [-1, 1]) poly(ctx, [[hx, hy - 9], [hx + side * 10, hy - 15], [hx + side * 10, hy - 5]], color);
      rect(ctx, hx - 2, hy - 11, 5, 5, accent);
      return;
    case 'none':
  }
}
