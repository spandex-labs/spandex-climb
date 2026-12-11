/** The four great climbs: scenery follows the real road, metre by metre. */
import type { Climb, ClimbId } from '../../workout/climbs';
import { CLIMBS, climbAltitude } from '../../workout/climbs';
import type { Ctx } from '../pixel';
import { W, disc, hash, makeSprite, poly, rect } from '../pixel';
import { bandedSky, cloudSprite, drawClouds, wrapX } from './common';
import * as art from './sprites';
import { paintShouts } from '../roadPaint';
import type { Prop, Row, Scenery } from './types';

const ROAD_HALF = 3;
const SPACING = 7;

type Land = 'town' | 'farm' | 'forest' | 'meadow' | 'rock' | 'moon' | 'high';

interface Theme {
  sky: string[];
  /** [from metre, kind of country] in climbing order. */
  zones: [number, Land][];
  ground: Partial<Record<Land, [string, string]>>;
  far: string;
  near: string;
  /** Altitude above which ridges carry snow, as a share of the ridge height. */
  snow: number;
  house: { wall: string; roof: string; shutter: string; chalet: boolean };
  /** Official height of the summit, for the signs. */
  /** Stretches with a stream beside the road, [from, to]. */
  river: [number, number][];
  /** Stretches packed with fans, [from, to]. */
  crowds: [number, number][];
  preview: number;
}

const GROUND: Record<Land, [string, string]> = {
  town: ['#8f9a6a', '#86915f'],
  farm: ['#a8b04a', '#9aa343'],
  forest: ['#3f6b3f', '#386238'],
  meadow: ['#6fa84a', '#669c44'],
  rock: ['#7f8f62', '#76855a'],
  moon: ['#e6e0cc', '#dcd5bf'],
  high: ['#9a9a7c', '#8f8f73'],
};

const THEMES: Record<ClimbId, Theme> = {
  switchbacks: {
    sky: ['#2f6fd0', '#4a88dc', '#66a1e6', '#85b8ee', '#a8cff4', '#c8e2f8', '#e4f1fb'],
    zones: [[0, 'town'], [290, 'meadow'], [1090, 'forest'], [1680, 'rock'], [2520, 'town'], [2850, 'rock'], [3610, 'forest'], [4950, 'rock'], [6630, 'town'], [7300, 'meadow'], [8810, 'rock'], [9650, 'meadow'], [10580, 'town']],
    ground: {},
    far: '#7f93b8',
    near: '#4f7a62',
    snow: 0.62,
    house: { wall: '#e8d8bc', roof: '#6a4a3a', shutter: '#a8453c', chalet: true },
    river: [],
    // One party corner low down; the rest fill the last kilometre.
    crowds: [[1130, 1240], [2520, 2730], [4870, 4950], [6610, 6970], [10740, 11600]],
    preview: 6670,
  },
  moonstone: {
    sky: ['#2a62c4', '#3f7ad2', '#5a94de', '#7aaee8', '#9cc6ee', '#c2dcf2', '#e8ecec'],
    zones: [[0, 'town'], [340, 'farm'], [4880, 'town'], [5130, 'forest'], [13010, 'moon']],
    ground: { farm: ['#c9a456', '#bd984e'] },
    far: '#8d8fb4',
    near: '#5a7a58',
    snow: 2,
    house: { wall: '#e0b078', roof: '#b8563a', shutter: '#6f8fc8', chalet: false },
    river: [],
    crowds: [[90, 260], [12970, 13270], [17240, 17370], [17970, 18400]],
    preview: 14980,
  },
  shepherd: {
    sky: ['#3a5f9e', '#557ab2', '#7497c6', '#93b2d6', '#b2cae2', '#cfdcea', '#e8ecef'],
    zones: [[0, 'town'], [410, 'meadow'], [3120, 'forest'], [4260, 'meadow'], [5580, 'town'], [6480, 'forest'], [8030, 'meadow'], [11070, 'high']],
    ground: { meadow: ['#58a044', '#51933e'], high: ['#8a9a5a', '#808f53'] },
    far: '#6f80a6',
    near: '#3f6e48',
    snow: 0.8,
    house: { wall: '#b6b0a8', roof: '#454a60', shutter: '#3f7a5a', chalet: false },
    river: [[490, 5490]],
    crowds: [[5660, 5900], [14180, 14350], [15250, 15800]],
    preview: 14180,
  },
  glacier: {
    sky: ['#1f4fae', '#2f66c2', '#4680d4', '#649ce2', '#88b8ec', '#b0d2f3', '#dceaf8'],
    zones: [[0, 'town'], [950, 'meadow'], [1910, 'town'], [2110, 'meadow'], [6840, 'town'], [7070, 'high'], [11130, 'rock'], [12080, 'high']],
    ground: { rock: ['#8c8678', '#827c6f'], high: ['#97907a', '#8c8571'] },
    far: '#7a86b0',
    near: '#6a6e68',
    snow: 0.45,
    house: { wall: '#d8c8ac', roof: '#4a4452', shutter: '#8a5a38', chalet: true },
    river: [[1030, 6910]],
    crowds: [[160, 360], [6910, 7070], [13350, 13510], [14070, 14600]],
    preview: 13030,
  },
};


export function createMountain(id: ClimbId): Scenery {
  const climb: Climb = CLIMBS[id];
  const theme = THEMES[id];
  const end = climb.length;
  /** The menu backdrop and long workouts go round again after the summit. */
  const wrap = (d: number) => (d <= end + 200 ? d : d % (end + 200));
  const zoneAt = (m: number): Land => {
    let land = theme.zones[0][1];
    for (const [from, kind] of theme.zones) if (m >= from) land = kind;
    return land;
  };
  const crowdAt = (m: number) => theme.crowds.some(([a, b]) => m >= a && m <= b);
  const wet = (m: number) => theme.river.some(([a, b]) => m >= a && m <= b);

  const hairpins = climb.turns.filter(([, deg]) => Math.abs(deg) >= 100);
  /** Which side falls away: it swaps at every switchback. */
  const dropSide = (m: number) => {
    let passed = 0;
    for (const [at] of hairpins) if (at < m) passed++;
    return passed % 2 ? 1 : -1;
  };

  const pines = [art.pine('#24503a', '#37704c'), art.pine('#1e4434', '#2f6244')];
  const cedar = art.pine('#2c5a52', '#437a6c');
  const orchard = art.broadleaf('#3f7a3a', '#5fa04a', '#e63946');
  const vine = art.vine();
  const rocks = id === 'moonstone'
    ? art.rockFace('#d8d2c0', '#efeadb', '#b6ae9a', '')
    : art.rockFace('#8a8478', '#a9a294', '#646056', id === 'glacier' ? '#eef4ff' : '');
  const stones = id === 'moonstone' ? art.boulder('#d0c9b4', '#f2eee0') : art.boulder('#8a8478', '#b0a99c');
  const snowfield = art.snowBank();
  const stake = art.snowPole();
  const wall = art.parapet();
  const { wall: face, roof, shutter, chalet } = theme.house;
  const homes = [art.house(face, roof, shutter, chalet), art.house(id === 'moonstone' ? '#d89868' : '#cfc4ae', roof, shutter, chalet)];
  const spire = art.church(id === 'shepherd' ? '#a8a29a' : '#e4d6ba', roof);
  const campers = [art.camper('#ff3fa4'), art.camper('#3fa9ff'), art.camper('#3ddc97')];
  const crowd = [art.fans(undefined, 1, true), art.fans(undefined, 7), art.fans(undefined, 13)];
  const sheep = art.sheep();
  const cow = art.cow();
  const llama = art.llama();
  const cloud = cloudSprite('#ffffff', '#c4d4ee');

  const summitSign = art.arch(climb.summit.toUpperCase(), `ALT ${Math.round(climbAltitude(climb, end))} M`, '#e63946');
  const startSign = art.board([climb.name, `${(end / 1000).toFixed(1)} KM TO THE TOP`], '#f4f0e8', '#231250', '#e63946');

  /** Kilometre boards: distance to go, height, and how steep the next kilometre is. */
  const boards: { at: number; sprite: HTMLCanvasElement }[] = [];
  for (let togo = 1; togo * 1000 < end - 300; togo++) {
    const at = end - togo * 1000;
    const next = ((climbAltitude(climb, at + 1000) - climbAltitude(climb, at)) / 1000) * 100;
    boards.push({
      at,
      sprite: art.board(
        [`TOP ${togo} KM`, `ALT ${Math.round(climbAltitude(climb, at))} M`, `AVG ${next.toFixed(1)}%`],
        '#fff4c8', '#231250', '#3a7a3a',
      ),
    });
  }

  /** Set pieces at fixed places. */
  const marks: { at: number; prop: Prop }[] = [
    { at: 45, prop: { sprite: startSign, lateral: 5, width: 4.4, height: (4.4 * startSign.height) / startSign.width } },
    { at: end, prop: { sprite: summitSign, lateral: 0, width: 9, height: (9 * summitSign.height) / summitSign.width } },
    ...boards.map((b) => ({ at: b.at, prop: { sprite: b.sprite, lateral: 4.6, width: 2.4, height: (2.4 * b.sprite.height) / b.sprite.width } })),
  ];
  const place = (at: number, sprite: HTMLCanvasElement, lateral: number, width: number) =>
    marks.push({ at, prop: { sprite, lateral, width, height: (width * sprite.height) / sprite.width } });

  if (id === 'switchbacks') {
    // Numbered bends, counting down: the sharpest turns below the village at the top.
    const bends = climb.turns
      .filter(([at, deg]) => at < end - 1200 && Math.abs(deg) >= 100)
      .sort((a, b) => a[0] - b[0]);
    bends.forEach(([at, deg], i) => {
      const sign = art.board(['BEND', String(bends.length - i), `${Math.round(climbAltitude(climb, at))} M`], '#2447b8', '#ffffff', '#ffffff');
      place(at - 12, sign, deg > 0 ? -4.4 : 4.4, 1.9);
    });
    place(100, spire, -14, 7);
    place(2640, spire, -11, 7);
    place(6830, spire, 10, 7.5);
    for (const at of [11080, 11180, 11290, 11420]) place(at, homes[at % 200 ? 0 : 1], at % 300 ? -13 : 13, 12);
  }
  if (id === 'moonstone') {
    place(70, spire, -12, 7);
    place(13030, art.house('#e4d6ba', '#7a3f2e', '#3f7a5a', true), -9, 11); // the halfway house
    place(17300, art.board(['KEEP', 'GOING'], '#f4f0e8', '#231250', '#e63946'), 5, 2.6);
  }
  if (id === 'shepherd') {
    place(120, spire, 12, 7.5);
    place(6030, spire, -11, 6.5);
    place(end - 25, art.board(['PHOTO', 'SPOT'], '#f4f0e8', '#231250', '#e63946'), -6.5, 3);
  }
  if (id === 'glacier') {
    place(160, spire, -11, 8.5);
    place(6990, art.house('#e4d6ba', '#8b3f3a', '#6a4a3a', true), 8, 7); // a refuge
    place(6950, wall, -3.6, 2.4);
    place(6950, wall, 3.6, 2.4);
    const portal = makeSprite(96, 64, (ctx) => {
      poly(ctx, [[0, 64], [6, 10], [40, 0], [88, 12], [96, 64]], '#7a7468');
      rect(ctx, 22, 22, 52, 42, '#cfcabc');
      disc(ctx, 48, 40, 20, 16, '#14101f');
      rect(ctx, 28, 40, 40, 24, '#14101f');
    });
    place(end - 950, portal, 9, 9);
  }

  const bySlot = new Map<number, Prop[]>();
  for (const m of marks) {
    const slot = Math.round(m.at / SPACING);
    bySlot.set(slot, [...(bySlot.get(slot) ?? []), m.prop]);
  }

  const bend = (distance: number): number => {
    const d = wrap(distance);
    let offset = 18 * Math.sin(d / 47) * Math.sin(d / 131 + 2);
    for (const [at, deg] of climb.turns) {
      // The bend builds as it comes into view and is over just past the apex.
      const ahead = at - d;
      if (ahead < -30 || ahead > 110) continue;
      const k = ahead > 25 ? (110 - ahead) / 85 : (ahead + 30) / 55;
      offset += (deg / 180) * 230 * k * k * (3 - 2 * k);
    }
    return Math.max(-250, Math.min(250, offset));
  };

  const ridge = (ctx: Ctx, horizon: number, shift: number, seed: number, base: number, peak: number, color: string, snow: number) => {
    const step = 46;
    const from = Math.floor(shift / step) - 1;
    for (let i = from; i < from + W / step + 3; i++) {
      const x = i * step - shift;
      const h = base + hash((i % 41) + seed) * peak;
      poly(ctx, [[x - 40, horizon], [x, horizon - h], [x + 40, horizon]], color);
      // Shaded east face.
      poly(ctx, [[x, horizon - h], [x + 40, horizon], [x + 10, horizon]], 'rgba(20,16,50,0.16)');
      if (h > (base + peak) * snow) {
        const cap = h - (base + peak) * snow;
        const half = (40 * cap) / h;
        poly(ctx, [[x - half, horizon - h + cap], [x, horizon - h], [x + half, horizon - h + cap], [x + half * 0.3, horizon - h + cap * 0.6], [x - half * 0.2, horizon - h + cap]], '#f4f8ff');
      }
    }
  };

  const sky = (ctx: Ctx, horizon: number, shift: number, time: number, distance: number) => {
    const progress = Math.min(1, wrap(distance) / end);
    bandedSky(ctx, horizon, theme.sky);
    drawClouds(ctx, cloud, shift, time, [
      { y: 6, speed: 2, parallax: 0.08, count: 3, scale: 1.1 },
      { y: 34, speed: 3.5, parallax: 0.14, count: 3, scale: 0.6 },
    ]);
    // The higher you get, the lower the surrounding peaks sit.
    const sink = progress * 16;
    ridge(ctx, horizon, shift * 0.2, id.length * 7, 38 - sink, 40, theme.far, theme.snow);

    const lx = wrapX(318 - shift * 0.12, 90);
    if (id === 'moonstone') {
      // The bald white summit, with its mast, drawing nearer.
      const top = 36 + progress * 22;
      const half = 80 + progress * 60;
      poly(ctx, [[lx - half, horizon], [lx - 12, horizon - top], [lx + 14, horizon - top], [lx + half, horizon]], progress > 0.2 ? '#d9d3c4' : '#b8b6c4');
      poly(ctx, [[lx + 14, horizon - top], [lx + half, horizon], [lx + half * 0.35, horizon]], 'rgba(60,50,80,0.2)');
      art.drawMast(ctx, lx, horizon - top, 0.55 + progress * progress * 0.75);
    } else if (id === 'shepherd') {
      // An observatory dome on a neighbouring summit.
      poly(ctx, [[lx - 62, horizon], [lx - 6, horizon - 54], [lx + 6, horizon - 54], [lx + 58, horizon]], '#4f5a7c');
      disc(ctx, lx - 2, horizon - 56, 6, 4, '#f4f4f8');
      rect(ctx, lx + 4, horizon - 70, 1, 15, '#e8e8f0');
      rect(ctx, lx - 8, horizon - 55, 16, 2, '#c8ccd8');
    } else if (id === 'glacier') {
      poly(ctx, [[lx - 70, horizon], [lx - 40, horizon - 48], [lx - 24, horizon - 38], [lx - 6, horizon - 72], [lx + 8, horizon - 50], [lx + 22, horizon - 60], [lx + 66, horizon]], '#585c84');
      poly(ctx, [[lx - 20, horizon - 47], [lx - 6, horizon - 72], [lx + 8, horizon - 50], [lx - 2, horizon - 54], [lx - 8, horizon - 44]], '#f4f8ff');
      poly(ctx, [[lx + 14, horizon - 54], [lx + 22, horizon - 60], [lx + 36, horizon - 40], [lx + 22, horizon - 46]], '#f4f8ff');
    } else {
      // Glaciers above the resort.
      poly(ctx, [[lx - 80, horizon], [lx - 30, horizon - 56], [lx + 4, horizon - 46], [lx + 30, horizon - 62], [lx + 84, horizon]], '#5f6c96');
      poly(ctx, [[lx - 40, horizon - 45], [lx - 30, horizon - 56], [lx + 4, horizon - 46], [lx + 30, horizon - 62], [lx + 48, horizon - 40], [lx + 26, horizon - 46], [lx + 6, horizon - 36], [lx - 14, horizon - 44]], '#f4f8ff');
    }

    const nearColor = zoneAt(wrap(distance)) === 'moon' ? '#c4bda8' : theme.near;
    ridge(ctx, horizon, shift * 0.45, id.length * 13 + 3, 12 - sink * 0.4, 20, nearColor, 2);
  };

  const row = (ctx: Ctx, r: Row) => {
    const { y, scale, cx, z } = r;
    const m = wrap(r.worldZ);
    const at = (metres: number) => Math.round(cx + metres * scale);
    const span = (a: number, b: number, color: string) => {
      const x0 = Math.max(0, a);
      const x1 = Math.min(W, b);
      if (x1 > x0) rect(ctx, x0, y, x1 - x0, 1, color);
    };
    const stripe = Math.floor(r.worldZ / 3) % 2;
    const land = zoneAt(m);
    const ground = (theme.ground[land] ?? GROUND[land])[stripe];
    span(0, W, ground);

    // Open country falls away on one side, down to a hazy valley.
    if (land !== 'town' && land !== 'farm' && land !== 'forest') {
      const side = dropSide(m);
      const edge = at(side * 7);
      const deep = z > 45 ? '#8fa6c0' : z > 22 ? (stripe ? '#6f8c8e' : '#6a8789') : stripe ? '#55765f' : '#51715b';
      const color = land === 'moon' ? (z > 45 ? '#b8bccc' : stripe ? '#b9b4a8' : '#b3aea2') : deep;
      if (side < 0) span(0, edge, color);
      else span(edge, W, color);
      if (wet(m)) {
        span(at(side * 6.6) - (side < 0 ? Math.round(2 * scale) : 0), at(side * 6.6) + (side > 0 ? Math.round(2 * scale) : 0), Math.floor(r.worldZ * 1.5) % 3 ? '#3f9ad0' : '#bfe8f8');
      }
    }
    // Verges
    const verge = land === 'town' ? '#b6aca0' : land === 'moon' ? '#cfc8b2' : '#8f8a68';
    span(at(-ROAD_HALF - 0.7), at(ROAD_HALF + 0.7), verge);
    span(at(-ROAD_HALF), at(ROAD_HALF), stripe ? '#56536a' : '#514e64');
    span(at(-ROAD_HALF + 0.15), at(-ROAD_HALF + 0.3), '#e8e6f0');
    span(at(ROAD_HALF - 0.3), at(ROAD_HALF - 0.15), '#e8e6f0');
    if (Math.floor(r.worldZ / 4) % 2) span(at(-0.07), at(0.07) + 1, '#e8e6f0');

    // Shouts stacked up to ten deep, often where the crowds stand and now and then elsewhere.
    const every = crowdAt(m) ? 150 : 420;
    const stack = Math.floor(m / every);
    if (z < 60) paintShouts(ctx, stack, m - stack * every, 4 + Math.floor(hash(stack + 3) * 7), y, ROAD_HALF, scale, at);
    // Chequered line at the top.
    if (Math.abs(m - end) < 1) {
      for (let k = -ROAD_HALF; k < ROAD_HALF; k += 0.5) {
        span(at(k), at(k + 0.5), (Math.floor(k * 2) + Math.floor(r.worldZ * 2)) % 2 ? '#f4f4f4' : '#1d1730');
      }
    }
  };

  const props = (slot: number): Prop[] => {
    const m = wrap(slot * SPACING);
    const h = hash(slot + 11);
    const h2 = hash(slot + 517);
    const land = zoneAt(m);
    const side = dropSide(m); // the valley side; the mountain is opposite
    const hill = -side;
    const out: Prop[] = [];
    const add = (sprite: HTMLCanvasElement, lateral: number, width: number, animate?: Prop['animate']) =>
      out.push({ sprite, lateral, width, height: (width * sprite.height) / sprite.width, animate });

    if (land === 'town') {
      if (slot % 2 === 0) add(homes[slot % 4 ? 0 : 1], -9 - h * 3, 7.5);
      if (slot % 2 === 1 || h > 0.6) add(homes[h2 > 0.5 ? 0 : 1], 9 + h2 * 3, 7);
      if (slot % 3 === 0) add(wall, h > 0.5 ? 4.3 : -4.3, 2.6);
    } else if (land === 'farm') {
      for (const lateral of [-12, -8.5, -5, 5, 8.5, 12]) {
        const rows = lateral < 0 ? Math.floor(m / 400) % 2 === 0 : Math.floor(m / 400) % 2 === 1;
        if (rows) add(vine, lateral, 2.6);
        else if (Math.abs(lateral) !== 8.5 && slot % 2 === 0) add(orchard, lateral * 1.15, 3.4);
      }
      if (slot % 29 === 7) add(homes[0], h > 0.5 ? 18 : -18, 9);
    } else if (land === 'forest') {
      for (const s of [-1, 1]) {
        add(id === 'moonstone' ? cedar : pines[1], s * (10 + hash(slot + s) * 4), 4.5);
        add(pines[slot % 2], s * (5.2 + hash(slot * 3 + s) * 2), 3 + h * 1.2);
      }
    } else if (land === 'moon') {
      add(stake, side * 3.8, 0.22);
      if (slot % 2 === 0) add(stake, hill * 3.8, 0.22);
      if (h > 0.45) add(rocks, hill * (9 + h2 * 5), 5 + h * 3);
      if (h2 > 0.3) add(stones, hill * (4.6 + h * 2), 0.8 + h2 * 1.4);
      if (h2 > 0.7) add(stones, side * (4.6 + h), 0.7 + h);
    } else if (land === 'rock') {
      add(rocks, hill * (7.4 + h * 1.5), 6 + h2 * 3);
      add(wall, side * 4.2, 2.8);
      if (h > 0.7) add(pines[slot % 2], hill * (4.6 + h2), 2.6);
      if (h2 > 0.85) add(pines[1], side * (9 + h * 4), 3.2);
    } else {
      // Open pasture and the high, bare ground near the top.
      const high = land === 'high';
      if (high && id === 'glacier') {
        if (h > 0.4) add(snowfield, hill * (6.5 + h2 * 3), 5 + h * 3);
        if (h2 > 0.55) add(stones, side * (4.8 + h), 0.8 + h2);
        add(stake, side * 3.8, 0.2);
      } else {
        if (h > 0.55) add(rocks, hill * (13 + h2 * 5), 6 + h * 3);
        if (h2 > 0.45) add(stones, hill * (4.4 + h * 4), 0.7 + h2);
        if (slot % 3 === 0) add(stake, side * 3.8, 0.2);
        if (!high && h2 < 0.25) add(pines[slot % 2], hill * (6 + h * 6), 2.8);
        if (id === 'shepherd') {
          if (Math.floor(slot / 14) % 3 === 0 && h < 0.5) add(sheep, hill * (4.8 + h2 * 4), 1.2);
          if (slot % 23 === 5) add(cow, hill * 5.5, 2.2);
          if (high && slot % 31 === 12) add(llama, side * 4.6, 1.2);
        } else if (!high && slot % 19 === 3) add(cow, hill * 6, 2.2);
      }
    }

    if (crowdAt(m)) {
      const party = id === 'switchbacks' && m > 6590 && m < 7010;
      for (const s of [-1, 1]) {
        add(crowd[(slot + (s > 0 ? 1 : 0)) % crowd.length], s * (4.5 + hash(slot * 5 + s) * 0.6), 2.4, art.cheer);
      }
      if (slot % 3 === 0) out.push(art.pennant((slot % 2 ? 1 : -1) * 5.9, slot));
      if (party && slot % 5 === 0) out.push(art.flare(slot % 10 ? 3.9 : -3.9, '#ff4fa3'));
      if (slot % 6 === 3) add(campers[slot % 3], (slot % 12 === 3 ? 1 : -1) * 8, 5);
    } else if (hash(slot + 900) > 0.975 && land !== 'town' && land !== 'forest') {
      // A lone camper van that came days early.
      add(campers[slot % 3], side * 5.8, 4.6);
      add(crowd[slot % 3], side * 4.6, 2.2, art.cheer);
    }

    out.push(...(slot * SPACING <= end + 200 ? (bySlot.get(slot) ?? []) : (bySlot.get(Math.round(m / SPACING)) ?? [])));
    return out;
  };

  return {
    id,
    name: climb.name,
    crr: 0.005,
    shake: 0,
    spacing: SPACING,
    previewAt: theme.preview,
    bend,
    busy: (distance) => crowdAt(wrap(distance)),
    // The mountain side stays broad; the valley side drops away just past the verge.
    corridor: (distance) => (dropSide(wrap(distance)) < 0 ? [-6, 26] : [-26, 6]),
    drawSky: sky,
    drawRow: row,
    props,
  };
}
