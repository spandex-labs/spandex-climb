/**
 * Everything a racer does besides pedalling. Each routine is a short list of
 * steps saying where the hands go and what they hold; rider.ts draws the result.
 */
import { drawHair, personOf } from './people';
import type { Ctx } from './pixel';
import { drawText } from './font';
import { W, disc, line, poly, rect } from './pixel';

export type Reach =
  | 'bars' | 'cage' | 'mouth' | 'over' | 'out' | 'throw' | 'pocket' | 'ear' | 'brow'
  | 'chest' | 'collar' | 'shoe' | 'down' | 'stem' | 'up' | 'wide';

export type Item = 'bottle' | 'empty' | 'gel' | 'bar' | 'bag' | 'gilet' | 'wrapper';

export type Act =
  | 'drink' | 'douse' | 'toss' | 'car' | 'fan' | 'musette' | 'gel' | 'bar' | 'wipe' | 'radio'
  | 'lookback' | 'computer' | 'zip' | 'stretch' | 'shake' | 'wave' | 'shoe' | 'nose'
  | 'flick' | 'gilet' | 'trash';

interface Step {
  t: number;
  /** The hand on the side the routine happens, and the other one. */
  a?: Reach;
  b?: Reach;
  aItem?: Item;
  bItem?: Item;
  /** Sitting up, 0..1 (1 = riding with no hands). */
  sit?: number;
  /** Head turned towards the routine's side, and nodded down. */
  turn?: number;
  nod?: number;
  pour?: boolean;
  spray?: boolean;
  /** Musette slung over the shoulder. */
  satchel?: boolean;
  toss?: Item;
  say?: string;
  /** The team car is towing: the rider surges, for show only. */
  pull?: boolean;
  then?: 'sip' | 'shower' | 'fill' | 'bin' | 'gilet' | 'zip' | 'sling' | 'unsling';
}

export const ROUTINES: Record<Act, Step[]> = {
  drink: [
    { t: 0.5, a: 'cage' },
    { t: 1.8, a: 'mouth', aItem: 'bottle', nod: -1 },
    { t: 0.5, a: 'cage', aItem: 'bottle', then: 'sip' },
    { t: 0.3 },
  ],
  douse: [
    { t: 0.5, a: 'cage' },
    { t: 0.4, a: 'over', aItem: 'bottle' },
    { t: 1.8, a: 'over', aItem: 'bottle', pour: true, say: 'AAAH!' },
    { t: 0.5, a: 'cage', aItem: 'bottle', then: 'shower' },
    { t: 0.3 },
  ],
  toss: [
    { t: 0.5, a: 'cage' },
    { t: 0.5, a: 'out', aItem: 'empty', turn: 1 },
    { t: 0.6, a: 'throw', turn: 1, toss: 'empty', then: 'bin', say: 'SOUVENIR!' },
    { t: 0.3 },
  ],
  car: [
    { t: 1.3, turn: 1 },
    { t: 0.5, a: 'out', turn: 1 },
    { t: 1.6, a: 'out', aItem: 'bottle', turn: 1, say: 'STICKY BOTTLE!', pull: true },
    { t: 0.5, a: 'mouth', aItem: 'bottle' },
    { t: 0.6, a: 'cage', aItem: 'bottle', then: 'fill' },
    { t: 2.2 },
  ],
  fan: [
    { t: 1.6, turn: 1 },
    { t: 0.5, a: 'out', turn: 1 },
    { t: 0.7, a: 'out', aItem: 'bottle', say: 'THANKS!' },
    { t: 1.0, a: 'mouth', aItem: 'bottle', nod: -1 },
    { t: 0.6, a: 'cage', aItem: 'bottle', then: 'fill' },
    { t: 0.4 },
  ],
  musette: [
    { t: 1.5, turn: 1, say: 'FEED ZONE' },
    { t: 0.5, a: 'out', turn: 1 },
    { t: 0.8, a: 'out', aItem: 'bag' },
    // Hands off the bars and unpack.
    { t: 0.8, a: 'chest', b: 'chest', sit: 1, satchel: true },
    { t: 0.8, a: 'chest', sit: 1, satchel: true, bItem: 'bottle', b: 'wide' },
    { t: 0.7, sit: 1, satchel: true, b: 'cage', bItem: 'bottle', then: 'fill' },
    { t: 0.6, a: 'chest', sit: 1, satchel: true },
    { t: 0.8, a: 'pocket', aItem: 'gel', sit: 1, satchel: true },
    { t: 0.6, a: 'chest', b: 'chest', sit: 1, satchel: true },
    { t: 0.8, a: 'pocket', aItem: 'bar', b: 'pocket', bItem: 'gel', sit: 1, satchel: true },
    // The empty bag stays over the shoulder until there is somewhere to leave it.
    { t: 0.5, sit: 0.6, satchel: true, then: 'sling' },
    { t: 0.4, satchel: true },
  ],
  trash: [
    { t: 1.6, turn: 1, say: 'TRASH ZONE' },
    { t: 0.6, a: 'over', aItem: 'bag', turn: 1, then: 'unsling' },
    { t: 0.6, a: 'throw', turn: 1, toss: 'bag' },
    { t: 0.8 },
  ],
  gel: [
    { t: 0.6, a: 'pocket' },
    { t: 0.7, a: 'mouth', aItem: 'gel', sit: 0.4 },
    { t: 1.1, a: 'mouth', aItem: 'gel', sit: 0.4, nod: -1 },
    { t: 0.6, a: 'pocket', aItem: 'wrapper' },
    { t: 0.3 },
  ],
  bar: [
    { t: 0.6, a: 'pocket' },
    { t: 0.7, a: 'chest', b: 'chest', aItem: 'bar', sit: 1 },
    { t: 0.8, a: 'mouth', aItem: 'bar', sit: 1, say: 'RICE CAKE' },
    { t: 0.5, a: 'chest', aItem: 'bar', sit: 1 },
    { t: 0.8, a: 'mouth', aItem: 'bar', sit: 1 },
    { t: 0.5, a: 'pocket', aItem: 'wrapper', sit: 0.5 },
    { t: 0.3 },
  ],
  wipe: [{ t: 0.4, a: 'brow' }, { t: 0.5, a: 'ear' }, { t: 0.5, a: 'brow' }, { t: 0.4, a: 'down' }, { t: 0.3 }],
  radio: [
    { t: 0.5, a: 'ear', nod: 0.4 },
    { t: 1.2, a: 'ear', nod: 0.4, say: 'GAP?' },
    { t: 0.9, a: 'ear', say: 'OK BOSS!' },
    { t: 0.3 },
  ],
  lookback: [{ t: 1.1, turn: 1 }, { t: 0.4 }, { t: 0.9, turn: -1 }, { t: 0.3 }],
  computer: [{ t: 0.4, a: 'stem', nod: 1 }, { t: 1.2, a: 'stem', nod: 1 }, { t: 0.3 }],
  zip: [{ t: 0.4, a: 'chest' }, { t: 0.8, a: 'collar' }, { t: 0.5, a: 'chest', then: 'zip' }, { t: 0.3 }],
  stretch: [
    { t: 0.6, sit: 1, a: 'down', b: 'down' },
    { t: 1.2, sit: 1, a: 'wide', b: 'wide' },
    { t: 1.0, sit: 1, a: 'up', b: 'up' },
    { t: 0.6, sit: 1, a: 'down', b: 'down' },
    { t: 0.4 },
  ],
  shake: [{ t: 0.4, a: 'down' }, { t: 1.2, a: 'down' }, { t: 0.3 }],
  wave: [{ t: 0.4, a: 'up', turn: 0.6 }, { t: 1.6, a: 'up', turn: 0.6 }, { t: 0.3 }],
  shoe: [{ t: 0.5, a: 'shoe', nod: 1 }, { t: 0.9, a: 'shoe', nod: 1 }, { t: 0.3 }],
  nose: [{ t: 0.4, a: 'brow', turn: 0.7 }, { t: 0.5, a: 'mouth', turn: 1, spray: true }, { t: 0.3, a: 'down' }, { t: 0.2 }],
  flick: [{ t: 0.3, a: 'wide' }, { t: 0.2 }, { t: 0.3, a: 'wide', say: 'PULL!' }, { t: 0.3, turn: 1 }, { t: 0.2 }],
  gilet: [
    { t: 0.6, a: 'pocket', sit: 0.6 },
    { t: 0.8, a: 'wide', aItem: 'gilet', sit: 1, b: 'chest' },
    { t: 0.9, a: 'collar', b: 'collar', sit: 1, aItem: 'gilet', then: 'gilet' },
    { t: 0.9, a: 'chest', b: 'chest', sit: 1 },
    { t: 0.6, a: 'collar', sit: 1 },
    { t: 0.4 },
  ],
};

/** Routines that take the rider across to the edge of the road. */
const ROADSIDE: Act[] = ['car', 'fan', 'musette', 'trash'];
/** Maps metres ahead and metres right of the road centre onto the screen, bends included. */
export type Project = (z: number, lateral: number) => { x: number; y: number };

/** Metres from the middle of the road to the team car, which keeps to the left lane. */
const CAR_LANE = -0.85;
/** Seconds into the car routine when it pulls away, and how long it takes. */
const CAR_LEAVES = 3.6;
const CAR_GONE = 3;
/** Metres ahead of the camera at which something is level with the rider. */
const ABREAST = 5;
/** Seconds into a roadside routine at which the handover happens. */
const GRAB: Partial<Record<Act, number>> = { fan: 2.1, musette: 2.0 };
const SUPPLIES: Act[] = ['car', 'fan', 'musette'];
/** Sips in a full bottle. A shower uses two. */
const FULL = 3;
const BLEND = 0.3;
/** Seconds into the trash zone at which the rider draws level with the bin. */
const BIN_AT = 2.5;
/** Screen height of the road beside the rider, where a thrown bottle lands. */
const ROAD = 214;
const GRAVITY = 300;

export interface HandPose {
  from: Reach;
  to: Reach;
  /** 0 = still at `from`, 1 = arrived. */
  k: number;
  item: Item | null;
}

export interface ActPose {
  /** The rider's left and right hands. */
  left: HandPose;
  right: HandPose;
  sit: number;
  /** -1 looking left, 1 looking right. */
  turn: number;
  /** 1 = head down, -1 = head tipped back. */
  nod: number;
  pouring: boolean;
  /** Side a spray leaves from, or 0. */
  spray: number;
  satchel: boolean;
}

/** What the rider carries and wears between routines. */
export interface Kit {
  cage: 'full' | 'empty' | 'none';
  gilet: boolean;
  unzipped: boolean;
  /** An empty feed bag still over the shoulder. */
  satchel: boolean;
}

/** What the road is doing, so the routine suits the moment. */
export interface Moment {
  /** Percent. */
  grade: number;
  /** Menu backdrop: show off more often. */
  showcase?: boolean;
}

interface Flying {
  item: Item;
  side: number;
  /** Pixels out from the rider, and height on the screen. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  bounces: number;
}

const ease = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

export class Antics {
  current: Act | null = null;
  /** -1 = the routine happens on the left, 1 = on the right. */
  side = 1;
  level = FULL;
  private tossed = false;
  private gilet = false;
  private unzipped = false;
  private bag = false;
  private surge = 0;
  private t = 0;
  private step = -1;
  private flying: Flying[] = [];
  private queued: { act: Act; in: number } | null = null;
  private nextRandom: number;
  private recent: Act[] = [];
  /** Follow-ups come at once, except on a ride, where they wait their turn. */
  private unhurried = false;
  private readonly random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
    this.nextRandom = this.pause(false);
  }

  private pause(showcase: boolean): number {
    // About once a minute on a ride; more of a show behind the menus.
    return showcase ? 6 + this.random() * 8 : 55 + this.random() * 10;
  }

  reset(): void {
    this.current = null;
    this.queued = null;
    this.flying = [];
    this.level = FULL;
    this.tossed = this.gilet = this.unzipped = this.bag = false;
    this.surge = 0;
    this.nextRandom = this.pause(false);
  }

  get kit(): Kit {
    return {
      cage: this.tossed ? 'none' : this.level > 0 ? 'full' : 'empty',
      gilet: this.gilet,
      unzipped: this.unzipped,
      satchel: this.bag,
    };
  }

  /** 0..1, how much of a tow the rider is getting. It changes the picture, never the ride. */
  get boost(): number {
    return this.surge;
  }

  /** Where across the road the rider wants to be: null leaves the racing line. */
  get roadside(): number | null {
    if (this.current === 'car' && this.t > CAR_LEAVES) return null;
    // The car keeps left, so the rider moves right to meet it.
    if (this.current === 'car') return 1;
    return this.current && ROADSIDE.includes(this.current) ? this.side : null;
  }

  /** Picks something that makes sense right now. */
  private choose(moment: Moment): Act {
    // Carrying an empty feed bag: the next thing up the road is a place to leave it.
    if (this.bag) return 'trash';
    if (this.level <= 0) {
      if (!this.tossed) return 'toss';
      return SUPPLIES[Math.floor(this.random() * SUPPLIES.length)];
    }
    const climbing = moment.grade > 4;
    const descending = moment.grade < -2;
    const options: Act[] = [
      'drink', 'drink', 'drink', 'gel', 'bar', 'douse', 'musette', 'fan', 'car', 'wipe', 'radio',
      'lookback', 'computer', 'stretch', 'shake', 'wave', 'shoe', 'nose', 'flick',
    ];
    if (climbing) options.push('douse', 'wipe', 'gel', 'drink');
    if (climbing && !this.unzipped) options.push('zip', 'zip');
    if (!climbing && this.unzipped) options.push('zip', 'zip');
    if (descending && !this.gilet) options.push('gilet', 'gilet', 'gilet');
    if (climbing && this.gilet) options.push('gilet', 'gilet', 'gilet');
    const fresh = options.filter((o) => !this.recent.includes(o));
    return fresh[Math.floor(this.random() * fresh.length)];
  }

  /** How many routines there have been: a different person helps each time. */
  private met = 0;

  /** Starts a routine now, unless one is running. */
  start(act?: Act, moment: Moment = { grade: 0 }, side?: number): boolean {
    if (this.current) return false;
    // Nothing to drink from: deal with that first.
    const dry = this.level <= 0 && (act === undefined || act === 'drink' || act === 'douse');
    this.current = dry || act === undefined ? this.choose(moment) : act;
    // Drinking and showering are right-handed; everything else picks a side.
    const rightHanded = this.current === 'drink' || this.current === 'douse';
    // The team car always comes up on the left.
    this.side = this.current === 'car' ? -1 : (side ?? (rightHanded ? 1 : this.random() < 0.5 ? -1 : 1));
    this.t = 0;
    this.step = -1;
    this.queued = null;
    this.recent = [...this.recent, this.current].slice(-5);
    this.met++;
    return true;
  }

  /** `spontaneous` allows the rider to start something unasked. */
  update(dt: number, spontaneous: boolean, moment: Moment = { grade: 0 }): void {
    this.unhurried = moment.showcase === false;
    if (moment.showcase) this.nextRandom = Math.min(this.nextRandom, 14);
    for (const f of this.flying) this.fly(f, dt);
    // Quick to take hold, slower to die away.
    const pulled = !!this.current && !!ROUTINES[this.current][this.stepAt(this.t).index]?.pull;
    this.surge += ((pulled ? 1 : 0) - this.surge) * Math.min(1, dt * (pulled ? 3 : 1.2));
    // A bag drops into the bin; a bottle has time to bounce along the road.
    this.flying = this.flying.filter((f) => f.age < (f.item === 'bag' ? 0.7 : 2));

    if (this.current) {
      this.t += dt;
      const steps = ROUTINES[this.current];
      const index = this.stepAt(this.t).index;
      while (this.step < Math.min(index, steps.length - 1)) this.enter(steps[++this.step]);
      if (index >= steps.length) this.finish();
      return;
    }
    if (this.queued) {
      this.queued.in -= dt;
      if (this.queued.in <= 0) this.start(this.queued.act, moment);
      return;
    }
    if (!spontaneous) return;
    this.nextRandom -= dt;
    if (this.nextRandom <= 0) {
      this.nextRandom = this.pause(!!moment.showcase);
      this.start(undefined, moment);
    }
  }

  private enter(step: Step): void {
    if (step.toss) this.flying.push({ item: step.toss, side: this.side, x: 36, y: 148, vx: 80, vy: step.toss === 'bag' ? -30 : -90, age: 0, bounces: 0 });
    if (step.then === 'sip') this.level = Math.max(0, this.level - 1);
    if (step.then === 'shower') this.level = Math.max(0, this.level - 2);
    if (step.then === 'bin') this.tossed = true;
    if (step.then === 'fill') {
      this.level = FULL;
      this.tossed = false;
    }
    if (step.then === 'gilet') this.gilet = !this.gilet;
    if (step.then === 'zip') this.unzipped = !this.unzipped;
    if (step.then === 'sling') this.bag = true;
    if (step.then === 'unsling') this.bag = false;
  }

  /** Moves litter on. An empty bottle hits the road and bounces, a little lower each time. */
  private fly(f: Flying, dt: number): void {
    f.age += dt;
    f.vy += GRAVITY * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    if (f.item !== 'empty' || f.y < ROAD || f.vy <= 0) return;
    f.y = ROAD;
    f.vy *= -0.6;
    f.vx *= 0.75;
    f.bounces++;
  }

  /** What is in the air, for the tests. */
  get litter(): readonly Readonly<Flying>[] {
    return this.flying;
  }

  private finish(): void {
    this.current = null;
    // An empty bottle gets thrown away, and then somebody has to bring a new one.
    if (this.level <= 0) {
      this.queued = this.tossed
        ? { act: SUPPLIES[Math.floor(this.random() * SUPPLIES.length)], in: 3 }
        : { act: 'toss', in: 2 };
      if (this.unhurried) this.queued.in = this.pause(false);
    }
  }

  private stepAt(t: number): { index: number; into: number } {
    const steps = ROUTINES[this.current!];
    let from = 0;
    for (let index = 0; index < steps.length; index++) {
      if (t < from + steps[index].t) return { index, into: t - from };
      from += steps[index].t;
    }
    return { index: steps.length, into: 0 };
  }

  pose(): ActPose | null {
    if (!this.current) return null;
    const steps = ROUTINES[this.current];
    const { index, into } = this.stepAt(this.t);
    const now: Step = steps[Math.min(index, steps.length - 1)];
    const before: Step = index > 0 ? steps[index - 1] : { t: 0 };
    const k = ease(into / BLEND);
    const mix = (a = 0, b = 0) => a + (b - a) * k;
    const near: HandPose = { from: before.a ?? 'bars', to: now.a ?? 'bars', k, item: now.aItem ?? null };
    const far: HandPose = { from: before.b ?? 'bars', to: now.b ?? 'bars', k, item: now.bItem ?? null };
    // Things taken from the cage or a pocket only appear once the hand leaves it.
    for (const hand of [near, far]) {
      if (k < 0.5 && (hand.from === 'cage' || hand.from === 'pocket') && hand.from !== hand.to) {
        if (before.aItem === undefined && before.bItem === undefined) hand.item = null;
      }
    }
    return {
      left: this.side < 0 ? near : far,
      right: this.side < 0 ? far : near,
      sit: mix(before.sit, now.sit),
      turn: mix(before.turn, now.turn) * this.side,
      nod: mix(before.nod, now.nod),
      pouring: !!now.pour,
      spray: now.spray ? this.side : 0,
      satchel: !!now.satchel,
    };
  }

  /** Whatever is further up the road than the rider, to be drawn first. */
  drawBehind(ctx: Ctx, riderX: number, project: Project): void {
    this.drawRoadside(ctx, riderX, project, (z) => z > ABREAST + 0.3);
  }

  /** Whatever is level with the rider or nearer, flying litter and speech. */
  drawFront(ctx: Ctx, riderX: number, project: Project, menu = false): void {
    this.drawRoadside(ctx, riderX, project, (z) => z <= ABREAST + 0.3);

    for (const f of this.flying) {
      drawItem(ctx, f.item, riderX + f.side * f.x, f.y, Math.sin(f.age * 14) * 3);
    }

    const say = this.current ? ROUTINES[this.current][Math.max(0, this.step)]?.say : undefined;
    if (say) {
      // On the menu the name of the game is up there, so beside the rider instead.
      const x = Math.max(60, Math.min(W - 60, riderX + this.side * (menu ? 78 : 62)));
      drawText(ctx, say, x, menu ? 140 : 104, { align: 'center', color: '#ffe14d' });
    }
  }

  private drawRoadside(ctx: Ctx, riderX: number, project: Project, here: (z: number) => boolean): void {
    if (this.current === 'car') {
      const z = this.carAhead();
      if (z !== null && here(z)) this.drawCar(ctx, riderX, project, z);
    }
    if (this.current === 'fan' || this.current === 'musette') {
      const grab = GRAB[this.current]!;
      // They come closer, then slide past behind.
      const z = this.t < grab ? ABREAST + (grab - this.t) * 14 : ABREAST - (this.t - grab) * 4;
      if (z >= 1.6 && here(z)) this.drawHelper(ctx, project, this.current, z);
    }
    if (this.current === 'trash') {
      const z = this.t < BIN_AT ? ABREAST + (BIN_AT - this.t) * 14 : ABREAST - (this.t - BIN_AT) * 4;
      if (z >= 1.6 && here(z)) this.drawBin(ctx, project, z);
    }
  }

  /** The trash zone: a green sign and a netted bin at the side of the road. */
  private drawBin(ctx: Ctx, project: Project, z: number): void {
    const unit = ABREAST / z;
    const { x, y } = project(z, this.side * 2.8);
    const box = (dx: number, dy: number, w: number, h: number, color: string) =>
      rect(ctx, x + dx * unit - (w * unit) / 2, y + dy * unit, w * unit + 0.5, h * unit + 0.5, color);
    disc(ctx, x, y, 22 * unit, 4 * unit, 'rgba(20,8,40,0.35)');
    // Sign on two posts behind the bin
    box(-20, -92, 3, 92, '#cfe0ff');
    box(20, -92, 3, 92, '#cfe0ff');
    box(0, -96, 60, 24, '#1b0f33');
    box(0, -94, 56, 20, '#3ddc97');
    if (unit > 0.7) drawText(ctx, 'TRASH', x, y - 88 * unit, { align: 'center', color: '#1b0f33', shadow: null });
    else box(0, -86, 36, 5, '#1b0f33');
    // The bin: a hoop with a net
    box(0, -48, 44, 4, '#ffe14d');
    box(0, -44, 38, 44, 'rgba(20,10,46,0.6)');
    for (const dx of [-14, -5, 5, 14]) box(dx, -44, 2, 44, '#f4f0e8');
    for (const dy of [-32, -18, -4]) box(0, dy, 38, 2, '#f4f0e8');
  }

  /** Metres ahead of the camera, or null once the car is out of sight. */
  carAhead(): number | null {
    if (this.t < CAR_LEAVES) return ABREAST - 2.4 * (1 - ease(this.t / 1.4));
    const gone = (this.t - CAR_LEAVES) / CAR_GONE;
    return gone < 1 ? ABREAST + gone * gone * 80 : null;
  }

  /** A fan with a bottle, or a team helper with a feed bag, standing by the road. */
  private drawHelper(ctx: Ctx, project: Project, act: Act, z: number): void {
    const grab = GRAB[act]!;
    const unit = ABREAST / z;
    const { x, y } = project(z, this.side * 2.8);
    const s = -this.side;
    const box = (dx: number, dy: number, w: number, h: number, color: string) =>
      rect(ctx, x + dx * unit - (w * unit) / 2, y + dy * unit, w * unit + 0.5, h * unit + 0.5, color);
    const shirt = act === 'musette' ? '#ff3fa4' : '#ff8a1e';
    disc(ctx, x, y, 16 * unit, 3 * unit, 'rgba(20,8,40,0.35)');
    box(-6, -42, 8, 42, '#2b3a78');
    box(6, -42, 8, 42, '#2b3a78');
    box(0, -74, 24, 33, shirt);
    const person = personOf(this.met * 11 + 5);
    box(0, -91, 14, 17, person.skin);
    if (act === 'musette') box(0, -93, 16, 6, '#14d9c4');
    else drawHair(ctx, person, x, y - 83 * unit, 8 * unit);
    // Arm held out to the road
    const handX = x + s * 34 * unit;
    const handY = y - 66 * unit;
    line(ctx, [x + s * 10 * unit, y - 68 * unit], [handX, handY], Math.max(2, Math.round(5 * unit)), person.skin);
    if (this.t < grab) drawItem(ctx, act === 'musette' ? 'bag' : 'bottle', handX, handY, 0, Math.max(0.5, unit * 1.4));
    if (act === 'musette') box(0, -60, 12, 10, '#ffe14d');
  }

  /** The team car: up from behind, alongside for the bottle, then off up the road. */
  private drawCar(ctx: Ctx, riderX: number, project: Project, z: number): void {
    const t = this.t;
    const side = this.side;
    const size = ABREAST / z;
    const { x, y } = project(z, CAR_LANE);
    const at = (dx: number, dy: number): [number, number] => [x + dx * size, y + dy * size];
    const box = (dx: number, dy: number, w: number, h: number, color: string) =>
      rect(ctx, x + dx * size, y + dy * size, w * size + 0.5, h * size + 0.5, color);

    disc(ctx, x, y, 46 * size, 6 * size, 'rgba(20,8,40,0.4)');
    // Spare bikes on the roof
    for (const dx of [-20, 12]) {
      disc(ctx, x + dx * size, y - 88 * size, 3 * size, 12 * size, '#1b0f33');
      box(dx - 1, -90, 2, 18, '#ffe14d');
      box(dx - 6, -90, 12, 2, '#cfe0ff');
    }
    box(-34, -74, 68, 4, '#1b0f33');
    poly(ctx, [at(-30, -70), at(30, -70), at(38, -44), at(-38, -44)], '#14d9c4');
    poly(ctx, [at(-25, -66), at(25, -66), at(31, -48), at(-31, -48)], '#2b3a78');
    box(-40, -45, 80, 34, '#ff3fa4');
    box(-40, -32, 80, 6, '#ffe14d');
    box(-35, -40, 12, 7, '#ff4d5e');
    box(23, -40, 12, 7, '#ff4d5e');
    box(-12, -22, 24, 9, '#f4f0e8');
    box(-38, -11, 76, 4, '#45198f');
    box(-37, -9, 14, 9, '#17131f');
    box(23, -9, 14, 9, '#17131f');
    if (size > 0.8) drawText(ctx, 'TEAM', x, y - 21 * size, { align: 'center', color: '#231250', shadow: null });

    // The helper leans out of the window and holds on to the bottle a bit too long.
    if (t > 0.5 && t < 3.4) {
      const hand: [number, number] = t < 1.5 ? at(-side * 52, -52) : [riderX + side * 35, 151 + Math.sin(t * 5) * 1.5];
      const { skin } = personOf(this.met * 11 + 5);
      disc(ctx, x - side * 34 * size, y - 60 * size, 7 * size, 7 * size, skin);
      line(ctx, at(-side * 33, -50), hand, Math.max(3, Math.round(5 * size)), skin);
      if (t < 1.8) drawItem(ctx, 'bottle', hand[0], hand[1]);
    }
  }
}

/** A bottle centred on (x, y) with its cap pointing along (ux, uy), a unit vector. */
export function drawBottle(ctx: Ctx, x: number, y: number, ux: number, uy: number, empty: boolean, size = 1): void {
  const along = (d: number): [number, number] => [x + ux * d * size, y + uy * d * size];
  const width = (w: number) => Math.max(1, Math.round(w * size));
  line(ctx, along(-6), along(3), width(7), '#1b0f33');
  line(ctx, along(2), along(7), width(5), '#1b0f33');
  line(ctx, along(-5), along(2), width(5), empty ? '#6a6480' : '#3fe0ff');
  line(ctx, along(-2), along(0), width(5), empty ? '#8a849c' : '#ffe14d');
  line(ctx, along(3), along(6), width(3), '#f4f0e8');
}

/** A small thing, centred on (x, y). */
export function drawItem(ctx: Ctx, item: Item, x: number, y: number, tilt = 0, size = 1): void {
  const box = (dx: number, dy: number, w: number, h: number, color: string) =>
    rect(ctx, x + (dx + (tilt * dy) / 8) * size, y + dy * size, w * size + 0.4, h * size + 0.4, color);
  if (item === 'bottle' || item === 'empty') {
    // Cap up, tipped over when thrown.
    const turn = tilt * 0.5;
    drawBottle(ctx, x, y, Math.sin(turn), -Math.cos(turn), item === 'empty', size);
  } else if (item === 'gel') {
    box(-3, -6, 6, 11, '#1b0f33');
    box(-2, -4, 4, 8, '#b6ff3a');
    box(-1, -6, 2, 2, '#ffffff');
  } else if (item === 'bar') {
    box(-6, -4, 11, 7, '#1b0f33');
    box(-5, -3, 9, 5, '#f4f0e8');
    box(-5, -3, 4, 5, '#c98a45');
  } else if (item === 'wrapper') {
    box(-3, -2, 6, 4, '#cfe0ff');
  } else if (item === 'bag') {
    box(-1, -12, 2, 6, '#f4f0e8');
    box(-8, -7, 16, 15, '#1b0f33');
    box(-7, -6, 14, 13, '#f4f0e8');
    box(-7, -2, 14, 3, '#ff3fa4');
  } else {
    box(-9, -6, 18, 14, '#1b0f33');
    box(-8, -5, 16, 12, '#3b4478');
    box(-1, -5, 2, 12, '#cfe0ff');
  }
}
