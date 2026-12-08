/** The ride picture: a pixel-art postcard of one ride, drawn from its own data. */
import { prizeById } from './wardrobe';
import { formatTime, ZONES, zoneIndex } from '../workout/metrics';
import type { Ride, Sample } from '../workout/types';
import { drawText, textWidth } from './font';
import type { Ctx } from './pixel';
import { H, W, makeSprite, rect } from './pixel';
import { STAND_AT } from './posture';
import { SceneRenderer } from './renderer';
import { getScenery } from './scenery';
import type { SceneryId } from './scenery/types';

export type Variant = 'square' | 'wide';

/** Pictures are drawn small and enlarged three times, which keeps the pixels crisp. */
const SCALE = 3;
export const SIZES: Record<Variant, { width: number; height: number }> = {
  square: { width: 1080, height: 1080 },
  wide: { width: 1200, height: 630 },
};

/** Where in the scene frame to cut, and how the picture is divided, in small pixels. */
const LAYOUT: Record<Variant, { sceneTop: number; scene: number; strip: number }> = {
  square: { sceneTop: 8, scene: 258, strip: 48 },
  wide: { sceneTop: 66, scene: 162, strip: 20 },
};

/** The five hardest seconds of the ride. */
export function peakEffort(samples: Sample[]): { index: number; watts: number } {
  let best = { index: 0, watts: 0 };
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i].power;
    if (i >= 5) sum -= samples[i - 5].power;
    const watts = sum / Math.min(5, i + 1);
    if (watts > best.watts) best = { index: Math.max(0, i - 2), watts };
  }
  return best;
}

/** A frame of the ride's scenery with the rider as they were at the hardest moment. */
function peakScene(ride: Ride): HTMLCanvasElement {
  const renderer = new SceneRenderer(getScenery((ride.scenery ?? 'shore') as SceneryId));
  const peak = peakEffort(ride.samples);
  const sample = ride.samples[peak.index];
  const fraction = peak.watts / ride.ftp;
  const speed = 7;
  const seconds = 1.5;
  // Start a little earlier and ride up to the spot, so posture and road settle.
  renderer.reset(Math.max(0, (sample?.distance ?? 0) - speed * seconds));
  for (let t = 0; t < seconds; t += 1 / 30) {
    renderer.update(1 / 30, { speed, cadence: Math.max(60, sample?.cadence ?? 90), ftpFraction: fraction, grade: 0 });
  }
  return makeSprite(W, H, (ctx) => renderer.draw(ctx));
}

export function statsLines(ride: Ride): string[] {
  const s = ride.summary;
  const load = `LOAD POINTS ${Math.round(s.tss)}`;
  const prize = prizeById(ride.won);
  const second = `${prize ? `WON ${prize.name.toUpperCase()}` : `${(s.distance / 1000).toFixed(1)} KM`}   ${load}`;
  return [
    `TIME ${formatTime(s.duration)}   AVG ${Math.round(s.avgPower)} W   WEIGHTED ${Math.round(s.normalizedPower)} W`,
    // A long item name has the line to itself.
    prize && second.length > 40 ? `WON ${prize.name.toUpperCase()}` : second,
  ];
}

/** The power over the ride as a row of pixel columns, coloured by zone. */
function powerStrip(ctx: Ctx, ride: Ride, y: number, width: number, height: number): void {
  rect(ctx, 0, y, width, height, '#1b0f3d');
  const samples = ride.samples;
  if (!samples.length) return;
  const columns = Math.floor(width / 3);
  const averages = Array.from({ length: columns }, (_, c) => {
    const from = Math.floor((c * samples.length) / columns);
    const part = samples.slice(from, Math.max(from + 1, Math.floor(((c + 1) * samples.length) / columns)));
    return part.reduce((a, s) => a + s.power, 0) / part.length;
  });
  const top = Math.max(ride.ftp, ...averages);
  averages.forEach((watts, c) => {
    const h = Math.max(1, Math.round((watts / top) * (height - 3)));
    rect(ctx, c * 3, y + height - h, 2, h, ZONES[zoneIndex(watts / ride.ftp)].color);
  });
  const line = y + height - Math.round((ride.ftp / top) * (height - 3));
  for (let x = 0; x < width; x += 6) rect(ctx, x, line, 3, 1, '#ffffff');
}

export function renderRidePicture(ride: Ride, variant: Variant): HTMLCanvasElement {
  const { width, height } = SIZES[variant];
  const w = width / SCALE;
  const h = height / SCALE;
  const { sceneTop, scene, strip } = LAYOUT[variant];
  const frame = peakScene(ride);
  const small = makeSprite(w, h, (ctx) => {
    rect(ctx, 0, 0, w, h, '#140a2e');
    ctx.drawImage(frame, (W - w) / 2, sceneTop, w, scene, 0, 0, w, scene);

    const name = ride.name.toUpperCase();
    const big = textWidth(name, 2) <= w - 12 ? 2 : 1;
    const most = Math.floor((w - 12) / 6);
    const title = big === 2 || name.length <= most ? name : `${name.slice(0, most - 1)}.`;
    rect(ctx, 0, 0, w, 12 + big * 8, 'rgba(20,10,46,0.8)');
    drawText(ctx, title, w / 2, 7, { scale: big, align: 'center', color: '#ffe14d' });
    if (peakEffort(ride.samples).watts >= ride.ftp * STAND_AT) {
      drawText(ctx, `PEAK ${Math.round(peakEffort(ride.samples).watts)} W`, w - 6, 18 + big * 8, { align: 'right', color: '#ff3fa4' });
    }

    powerStrip(ctx, ride, scene, w, strip);

    const banner = scene + strip;
    rect(ctx, 0, banner, w, h - banner, '#231250');
    rect(ctx, 0, banner, w, 1, '#14d9c4');
    const [first, second] = statsLines(ride);
    if (variant === 'square') {
      drawText(ctx, first, w / 2, banner + 9, { align: 'center' });
      drawText(ctx, second, w / 2, banner + 22, { align: 'center', color: '#ffe14d' });
      drawText(ctx, 'SPANDEX CLIMB', w / 2, banner + 37, { scale: 2, align: 'center', color: '#14d9c4', shadow: '#6a2ee0' });
    } else {
      drawText(ctx, first, 6, banner + 7);
      drawText(ctx, second, 6, banner + 18, { color: '#ffe14d' });
      drawText(ctx, 'SPANDEX', w - 6, banner + 7, { align: 'right', color: '#14d9c4' });
      drawText(ctx, 'CLIMB', w - 6, banner + 18, { align: 'right', color: '#ff3fa4' });
    }
  });
  return makeSprite(width, height, (ctx) => {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small, 0, 0, width, height);
  });
}

/** Both sizes as PNG data URLs, to be stored with the ride. */
export function ridePictures(ride: Ride): Record<Variant, string> {
  return {
    square: renderRidePicture(ride, 'square').toDataURL('image/png'),
    wide: renderRidePicture(ride, 'wide').toDataURL('image/png'),
  };
}
