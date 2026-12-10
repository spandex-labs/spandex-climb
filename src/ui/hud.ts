/** The ride's HUD, drawn straight onto the low-resolution canvas. */
import { drawText, textWidth, wrapText } from '../game/font';
import type { Ctx } from '../game/pixel';
import { H, W, rect } from '../game/pixel';
import type { RideSession } from '../ride';
import { climbAltitude } from '../workout/climbs';
import { hrZone } from '../workout/heart';
import { formatTime, ZONES, zoneIndex } from '../workout/metrics';
import { Scorer } from '../workout/scoring';
import { drawLevelMeter, type MeterInfo } from './levelMeter';
import { climbCursor, drawClimb, drawProfile, gradeColor } from './profile';
import { drawSlope, SLOPE_PANEL, type Slope } from './slopeSign';

const PANEL = 'rgba(20,10,46,0.82)';
const DIM = '#b6a4e0';
const SUN = '#ffe14d';
const CYAN = '#14d9c4';
const HOT = '#ff3fa4';

function panel(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  rect(ctx, x, y, w, h, PANEL);
  rect(ctx, x, y, w, 1, CYAN);
  rect(ctx, x, y + h - 1, w, 1, HOT);
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}.` : s);

function zoneBar(ctx: Ctx, x: number, y: number, w: number, fraction: number, target: number | null): void {
  // The scale runs from 0 to 175 % of FTP.
  const MAX = 1.75;
  const px = (f: number) => x + Math.round((Math.min(MAX, Math.max(0, f)) / MAX) * w);
  let from = 0;
  const current = zoneIndex(fraction);
  ZONES.forEach((z, i) => {
    const to = Math.min(MAX, z.upTo);
    ctx.globalAlpha = i === current ? 1 : 0.4;
    rect(ctx, px(from), y, px(to) - px(from) - 1, 5, z.color);
    from = to;
  });
  ctx.globalAlpha = 1;
  if (target !== null) {
    rect(ctx, px(target) - 1, y - 2, 3, 9, '#140a2e');
    rect(ctx, px(target), y - 2, 1, 9, SUN);
  }
  rect(ctx, px(fraction) - 2, y - 3, 5, 2, '#ffffff');
  rect(ctx, px(fraction) - 1, y - 1, 3, 1, '#ffffff');
}

export interface HudInfo {
  fps: number;
  debug: boolean;
  /** Connection problem shown as a banner. */
  alert: string;
  /** False for power-only trainers: targets are shown but not applied. */
  control: boolean;
  slope: Slope;
  /** What the rider weighs, for watts per kilo. */
  kg: number;
  /** Tops of heart-rate zones 1 to 4, if known. */
  hrZones: number[] | null;
  /** Where the mouse is on the picture, in its own pixels. */
  pointer: [number, number] | null;
  /** The rider's level as it grows in this ride; null when levels are off. */
  level: MeterInfo | null;
  /** Gap to the ghost; positive means the rider is ahead. */
  ghost: { name: string; metres: number; seconds: number | null; watts: number } | null;
}

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

/** Seconds before the end of a part at which the next one is announced. */
const NEXT_UP = 10;

/** What is coming, how hard and for how long. */
function nextUp(ride: RideSession): string[] | null {
  const { engine, config } = ride;
  const next = engine.next;
  if (!next || config.climb || config.mode === 'free' || config.mode === 'ramp' || engine.remaining > NEXT_UP) return null;
  const effort =
    next.from === null ? 'YOUR OWN PACE'
    : next.from === next.to ? `${ride.flexed(next.from)}W (${percent(next.from)} FTP)`
    : `${ride.flexed(next.from)}-${ride.flexed(next.to!)}W`;
  return [`NEXT UP IN ${Math.max(1, Math.ceil(engine.remaining))}`, `${effort} FOR ${formatTime(next.duration)}`];
}

export function drawHud(ctx: Ctx, ride: RideSession, info: HudInfo): void {
  const { engine, config, reading } = ride;
  const target = ride.targetWatts();
  const power = Math.round(ride.smoothPower);
  const fraction = ride.smoothPower / config.ftp;
  const climb = config.climb;
  const openEnded = config.mode === 'free' || !!climb;

  // Top left: time and distance
  panel(ctx, 3, 3, 98, 40);
  drawText(ctx, 'TIME', 8, 7, { color: DIM });
  drawText(ctx, formatTime(ride.elapsed), 96, 7, { align: 'right' });
  drawText(ctx, 'DIST', 8, 19, { color: DIM });
  drawText(ctx, `${(ride.distance / 1000).toFixed(2)} KM`, 96, 19, { align: 'right' });
  drawText(ctx, 'LEFT', 8, 31, { color: DIM });
  const left = climb
    ? `${((climb.length - ride.distance) / 1000).toFixed(2)} KM`
    : openEnded || config.mode === 'ramp' ? '--' : formatTime(Math.ceil(engine.timeline.total - engine.position));
  drawText(ctx, left, 96, 31, { align: 'right' });

  panel(ctx, SLOPE_PANEL.x, SLOPE_PANEL.y, SLOPE_PANEL.w, SLOPE_PANEL.h);
  drawSlope(ctx, info.slope);

  // Top centre: workout profile and current interval
  panel(ctx, 104, 3, 272, 56);
  if (climb) {
    const grade = ride.roadGrade();
    drawClimb(ctx, climb, 108, 8, 264, 24, ride.distance);
    drawText(ctx, climb.name, 108, 38, { color: SUN });
    drawText(ctx, `ALT ${Math.round(climbAltitude(climb, ride.distance))} M`, 108, 49, { color: DIM });
    drawText(ctx, `${grade.toFixed(1)}%`, 372, 40, { scale: 2, align: 'right', color: gradeColor(grade) });
  } else if (openEnded) {
    drawText(ctx, 'FREE RIDE', W / 2, 14, { scale: 3, align: 'center', color: SUN });
    drawText(ctx, 'LEFT/RIGHT CHANGES THE SLOPE', W / 2, 44, { align: 'center', color: DIM });
  } else {
    drawProfile(ctx, engine.timeline, 108, 8, 264, 24, engine.position);
    drawText(ctx, clip(engine.current.label, 20), 108, 38, { color: SUN });
    const goal = target === null ? 'SLOPE' : `${target}W`;
    const cadence = engine.current.cadence ? ` ${engine.current.cadence}RPM` : '';
    drawText(ctx, goal + cadence, 108, 49, { color: DIM });
    const remaining = Math.ceil(engine.remaining - 1e-3);
    drawText(ctx, formatTime(remaining), 372, 40, { scale: 2, align: 'right', color: remaining <= 5 ? HOT : '#fff' });
  }

  if (climb && info.pointer) {
    const [px, py] = info.pointer;
    if (px >= 108 && px < 372 && py >= 5 && py < 34) climbCursor(ctx, climb, 108, 8, 264, 24, (px - 108) / 264);
  }

  // Top right: next interval
  panel(ctx, 379, 3, 98, 40);
  drawText(ctx, climb ? 'NEXT 500 M' : 'NEXT', 384, 7, { color: DIM });
  const next = openEnded ? null : engine.next;
  if (next) {
    drawText(ctx, clip(next.label, 15), 384, 19);
    const watts = (f: number) => ride.flexed(f);
    const power2 = next.from === null ? 'FREE' : next.from === next.to ? `${watts(next.from)}W ${percent(next.from)}` : `${watts(next.from)}-${watts(next.to!)}W`;
    drawText(ctx, power2, 384, 31, { color: SUN });
    drawText(ctx, formatTime(next.duration), 472, 7, { align: 'right', color: DIM });
  } else if (climb) {
    const span = Math.min(500, climb.length - ride.distance);
    const average = span > 1 ? ((climbAltitude(climb, ride.distance + span) - climbAltitude(climb, ride.distance)) / span) * 100 : 0;
    drawText(ctx, span > 1 ? `${average.toFixed(1)}%` : 'SUMMIT!', 384, 22, { scale: 2, color: gradeColor(average) });
  } else {
    drawText(ctx, openEnded ? '--' : 'FINISH!', 384, 22, { color: SUN });
  }

  // Bottom
  panel(ctx, 0, 222, W, 48);
  drawText(ctx, 'CADENCE', 8, 228, { color: DIM });
  drawText(ctx, ride.cadence === null ? '--' : String(ride.cadence), 8, 240, { scale: 3 });
  drawText(ctx, 'RPM', 8, 262, { color: DIM });
  drawText(ctx, 'HEART', 82, 228, { color: DIM });
  drawText(ctx, reading.heartRate === null ? '--' : String(reading.heartRate), 82, 240, { scale: 3, color: '#ff7a90' });
  drawText(ctx, 'BPM', 82, 262, { color: DIM });
  if (info.hrZones && reading.heartRate !== null) drawText(ctx, `ZONE ${hrZone(reading.heartRate, info.hrZones)}`, 106, 262, { color: '#ff7a90' });

  const color = ZONES[zoneIndex(fraction)].color;
  const watts = reading.power === null ? '--' : String(power);
  drawText(ctx, watts, W / 2, 224, { scale: 4, align: 'center', color });
  drawText(ctx, 'W', W / 2 + textWidth(watts, 4) / 2 + 6, 246, { color: DIM });
  const scorer = ride.scorer;
  let goal = target === null ? 'NO TARGET' : `TARGET ${target}W`;
  let goalColor = SUN;
  if (scorer && target !== null) {
    // What counts as on target right now.
    const [low, high] = scorer.control === 'erg' ? scorer.cadenceWindow(engine.current) : Scorer.powerBand(target);
    goal = scorer.control === 'erg' ? `SPIN ${low}-${high} RPM` : `HOLD ${low}-${high} W`;
    if (ride.phase === 'riding' && scorer.scoredSeconds) goalColor = scorer.onTarget ? '#3ddc97' : '#ff7a90';
  }
  drawText(ctx, goal, W / 2, 255, { align: 'center', color: goalColor });
  zoneBar(ctx, 160, 265, 160, fraction, target === null ? null : target / config.ftp);

  drawText(ctx, 'KM/H', 332, 228, { color: DIM });
  drawText(ctx, (ride.speed * 3.6).toFixed(1), 332, 238, { scale: 2 });
  drawText(ctx, 'W/KG', 388, 228, { color: DIM });
  drawText(ctx, reading.power === null ? '--' : (ride.smoothPower / info.kg).toFixed(1), 388, 238, { scale: 2, color });
  drawText(ctx, '% FTP', 436, 228, { color: DIM });
  drawText(ctx, String(Math.round(fraction * 100)), 436, 238, { scale: 2, color });
  const mode = !info.control
    ? 'NO ERG CONTROL'
    : target === null
      // The grade has its own panel.
      ? ''
      : `${ride.holdsPower ? 'ERG OFF' : 'ERG ON'}${ride.flex ? ` ${ride.flex > 0 ? '+' : ''}${ride.flex}%` : ''}`;
  drawText(ctx, mode, 332, 259, { color: CYAN });
  if (ride.easing < 1) drawText(ctx, `HR -${Math.round((1 - ride.easing) * 100)}%`, 436, 259, { color: HOT });

  if (info.ghost) {
    const { name, metres, seconds, watts: theirs } = info.ghost;
    const top = 46;
    const ahead = metres >= 0;
    panel(ctx, 3, top, 98, 40);
    drawText(ctx, clip(`${name.toUpperCase()} ${theirs}W`, 16), 8, top + 5, { color: DIM });
    drawText(ctx, `${ahead ? '+' : '-'}${Math.abs(metres).toFixed(0)} M`, 8, top + 17, { color: ahead ? '#3ddc97' : '#ff7a90' });
    if (seconds !== null) drawText(ctx, `${ahead ? '+' : '-'}${Math.abs(seconds).toFixed(1)}S`, 96, top + 17, { align: 'right' });
    drawText(ctx, ahead ? 'AHEAD' : 'BEHIND', 8, top + 29, { color: ahead ? '#3ddc97' : '#ff7a90' });
  }

  if (info.level) drawLevelMeter(ctx, info.level, info.ghost ? 90 : 47, ride.phase === 'paused' ? 0 : ride.elapsed);

  // Workout text messages
  const message = openEnded ? null : engine.message();
  const failing = ride.config.mode === 'ramp' && ride.failure.countdown !== null && ride.phase === 'riding';
  if (message && ride.phase === 'riding') banner(ctx, wrapText(message.text, 46).slice(0, 3), failing ? 82 : 62, '#fff');

  if (failing) banner(ctx, [`HOLD THE POWER! ${Math.ceil(ride.failure.countdown!)}`], 62, HOT);

  // Below any message of the workout's own: what comes next, or a word of encouragement.
  if (ride.phase === 'riding' && !failing) {
    const below = message ? 70 + wrapText(message.text, 46).slice(0, 3).length * 10 : 63;
    const coming = nextUp(ride);
    const cheer = ride.cheers.cheer;
    if (coming) banner(ctx, coming, below, SUN);
    else if (cheer) big(ctx, wrapText(cheer.text, 22), below, cheer.praise ? '#3ddc97' : SUN);
  }

  const guard = ride.guard;
  if (guard && (ride.phase === 'riding' || ride.phase === 'paused')) {
    if (guard.state === 'over') {
      big(ctx, ['HEART RATE ALARM'], 140, Math.floor(ride.elapsed * 2) % 2 ? HOT : '#ffffff');
      banner(ctx, [ride.isTest ? 'EASE OFF. STOP IF YOU FEEL UNWELL' : 'POWER REDUCED. EASE OFF, STOP IF UNWELL'], 166, '#fff');
    } else if (guard.state === 'near') banner(ctx, [ride.isTest ? 'NEAR YOUR HEART RATE LIMIT' : 'NEAR YOUR HEART RATE LIMIT: EASING'], 190, SUN);
    else if (guard.state === 'no signal') banner(ctx, ['PROTECTION IDLE: NO HEART RATE'], 190, HOT);
  }
  if (info.alert) banner(ctx, wrapText(info.alert, 56).slice(0, 3), 190, HOT);

  if (ride.phase === 'countdown') {
    drawText(ctx, String(Math.max(1, Math.ceil(ride.countdown))), W / 2, 70, { scale: 10, align: 'center', color: SUN });
  } else if (ride.phase === 'riding' && ride.elapsed < 1) {
    drawText(ctx, 'GO!', W / 2, 74, { scale: 8, align: 'center', color: CYAN });
  } else if (ride.phase === 'paused') {
    rect(ctx, 0, 62, W, 158, 'rgba(20,10,46,0.65)');
    drawText(ctx, 'PAUSED', W / 2, 100, { scale: 5, align: 'center', color: SUN });
    drawText(ctx, ride.pauseReason || 'SPACE TO RESUME', W / 2, 146, { align: 'center' });
  }

  if (info.debug) {
    drawText(ctx, `FPS ${info.fps.toFixed(0)}`, 20, 202, { color: CYAN });
    drawText(ctx, `SEG ${engine.index} POS ${engine.position.toFixed(0)}`, 20, 212, { color: CYAN });
  }
}

/** The same in letters twice the size, for what is read at a glance. */
function big(ctx: Ctx, lines: string[], y: number, color: string): void {
  const width = Math.max(...lines.map((l) => textWidth(l, 2))) + 16;
  panel(ctx, (W - width) / 2, y, width, lines.length * 18 + 7);
  lines.forEach((l, i) => drawText(ctx, l, W / 2, y + 6 + i * 18, { scale: 2, align: 'center', color }));
}

function banner(ctx: Ctx, lines: string[], y: number, color: string): void {
  const width = Math.min(H * 1.7, Math.max(...lines.map((l) => textWidth(l))) + 16);
  panel(ctx, (W - width) / 2, y, width, lines.length * 10 + 7);
  lines.forEach((l, i) => drawText(ctx, l, W / 2, y + 5 + i * 10, { align: 'center', color }));
}
