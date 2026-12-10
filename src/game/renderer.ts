/** Pseudo-3D road renderer: sky, ground scan-lines, roadside sprites, rider. */
import { Antics, type Project } from './antics';
import { DEFAULT_LOOK, type Look } from './wardrobe';
import { drawNightfall } from './nightfall';
import { Runners } from './crowd';
import { drawOthers, type Other } from './others';
import { nextStanding } from './posture';
import type { Ctx } from './pixel';
import { H, W, makeSprite, rect } from './pixel';
import { drawRider } from './rider';
import { banking, cornerBend, FINALE, SPRINT_SPEED, type Finale } from './finale';
import type { Scenery } from './scenery/types';
import { createVelodrome, drawArch, drawEntry, drawMarkers, drawStadium, type Velodrome } from './scenery/velodrome';
import { drawRain, drawSpray, spatter, Weather } from './weather';
import { shakeAmplitude } from './shake';

const FOCAL = 240;
/** Metres from the camera to the rider. */
const RIDER_Z = 5;
const CAM_HEIGHT = 2.2;
/** Low enough that banners under the HUD stay clear of the road. */
const HORIZON = 114;
/** Screen row where the rear tyre meets the road. */
const RIDER_Y = 220;
const DRAW_DISTANCE = 140;
/** Screen pixels between the ramp's far end and the level horizon, per percent of gradient. */
const RISE_PER_PERCENT = 7;
/** Metres of asphalt, walled in, before the way into the velodrome. */
const ENTRY = 45;
const MAX_RISE = 70;

export interface SceneInput {
  speed: number;
  cadence: number;
  /** Smoothed power divided by FTP, decides seated or standing. */
  ftpFraction: number;
  /** Road gradient in percent. */
  grade: number;
  /** Finish-line celebration. */
  cheer?: boolean;
  /** The rider may start a drink, a snack and the like unasked. */
  antics?: boolean;
  /** Menu backdrop: routines come round more often. */
  showcase?: boolean;
  /** 0 = start of the ride, 1 = end; null or absent keeps it daytime. */
  daylight?: number | null;
  /** The ghost, and the sprinters at the velodrome. */
  others?: Other[];
  /** The Roubaix finish, when it is in sight. */
  finale?: Finale | null;
}

export class SceneRenderer {
  scenery: Scenery;
  private finale: Finale | null = null;
  private velodrome: Velodrome | null = null;
  standing = false;
  /** What the rider is wearing and riding. */
  look: Look = DEFAULT_LOOK;
  readonly antics = new Antics();
  /** Behind the main menu, where the name of the game covers the sky. */
  private menu = false;
  readonly runners = new Runners();
  readonly weather = new Weather();
  /** The rider is drawn here first when there is mud to throw over them. */
  private muddy: HTMLCanvasElement | null = null;
  private daylight: number | null = null;
  private others: Other[] = [];
  /** Rider's offset from the middle of the screen: the line through corners. */
  private offset = 0;
  private lean = 0;
  private tuck = 0;
  private grade = 0;
  private distance = 0;
  private phase = 0;
  private stand = 0;
  private cheer = 0;
  /** Seconds left of a celebration asked for by a click. */
  private cheerLeft = 0;
  private time = 0;
  private bgShift = 0;
  private speed = 0;
  private shakeY = 0;
  private shakeTick = -1;
  /** Far end of the road, and the level horizon of the landscape beyond it. */
  private horizon = HORIZON;
  private level = HORIZON;

  constructor(scenery: Scenery) {
    this.scenery = scenery;
  }

  /** Puts the rider at a distance along the road, e.g. at the foot of a climb. */
  reset(distance = 0): void {
    this.distance = distance;
    this.bgShift = 0;
    this.speed = 0;
    this.cheer = this.cheerLeft = 0;
    this.offset = this.lean = this.tuck = 0;
    this.antics.reset();
    this.runners.reset();
    this.weather.reset();
    this.finale = null;
    this.horizon = this.level = HORIZON;
  }

  /** Metres along the road. */
  get travelled(): number {
    return this.distance;
  }

  /** Inside the velodrome, whatever scenery was picked outside. */
  get inside(): boolean {
    return this.finale?.toLine !== undefined;
  }

  /** A click on the rider: something from the racer's repertoire, or (when allowed) both arms up. */
  poke(mayCheer: boolean): void {
    if (this.celebrating || this.antics.current) return;
    if (mayCheer && Math.random() < 0.25) this.celebrate(3.5);
    else this.antics.start(undefined, { grade: this.grade });
  }

  celebrate(seconds: number): void {
    this.cheerLeft = seconds;
  }

  get celebrating(): boolean {
    return this.cheerLeft > 0;
  }

  /** Whether a point on the low-resolution canvas is on the rider. */
  hitsRider(x: number, y: number): boolean {
    return Math.abs(x - this.riderX) <= 26 && y >= RIDER_Y - 105 && y <= RIDER_Y + 4;
  }

  /** Screen x of the rider's rear wheel. */
  get riderX(): number {
    return Math.round(W / 2 + this.offset);
  }

  update(dt: number, input: SceneInput): void {
    this.grade = input.grade;
    this.finale = input.finale ?? null;
    if (this.inside) {
      this.velodrome ??= createVelodrome();
      this.velodrome.toLine = this.finale!.toLine!;
      this.velodrome.riderAt = this.offset / (FOCAL / 5);
      this.runners.reset();
    }
    if (this.scenery.wet !== undefined) {
      this.weather.update(dt, !!input.showcase, input.speed > 1);
      this.scenery.wet = this.weather.wet;
      if (this.velodrome) this.velodrome.wet = this.weather.wet;
    }
    this.daylight = input.daylight ?? null;
    this.others = input.others ?? [];
    this.time += dt;
    // A sticky bottle hurries the scenery along; the ride's own speed and distance are untouched.
    this.speed = input.speed * (1 + 0.45 * this.antics.boost);
    this.distance += this.speed * dt;
    this.cheerLeft = Math.max(0, this.cheerLeft - dt);
    const cheering = input.cheer || this.cheerLeft > 0;
    // Legs coast while the arms are up.
    const cadence = cheering ? 0 : input.cadence;
    this.cheer += ((cheering ? 1 : 0) - this.cheer) * Math.min(1, dt * 6);
    this.phase = (this.phase + (cadence / 60) * Math.PI * 2 * dt) % (Math.PI * 2);
    this.standing = cadence > 20 && nextStanding(this.standing, input.ftpFraction);
    // Nobody takes a hand off the bars while sprinting.
    this.menu = !!input.showcase;
    this.antics.update(dt, !!input.antics && !cheering && !this.standing, { grade: input.grade, showcase: !!input.showcase });
    this.runners.update(dt, !this.inside && (this.scenery.busy?.(this.distance) ?? false), input.speed);
    // Right-hand side through right-handers, left through left; over to the verge for a bottle.
    const corner = Math.max(-1, Math.min(1, this.curve() / 55));
    const side = this.antics.roadside;
    // On the track the rider holds the middle of it.
    const target = this.inside ? 0 : side === null ? corner * 80 : side * 68;
    this.offset += (target - this.offset) * Math.min(1, dt * 1.6);
    // Lean with the corner, and against the slope of a banked track.
    const lean = this.inside ? -0.16 * banking(this.finale!.toLine!) : corner * 0.11 * Math.min(1, input.speed / 8);
    this.lean += (lean - this.lean) * Math.min(1, dt * 3);
    const tucked = input.grade <= -3 && !this.standing && !cheering;
    this.tuck += ((tucked ? 1 : 0) - this.tuck) * Math.min(1, dt * 3);
    this.stand += ((this.standing ? 1 : 0) - this.stand) * Math.min(1, dt * 5);
    this.bgShift += (this.curve() * input.speed * dt) / 60;
    // Uphill the road ramps up above the landscape; downhill it dips below it.
    const rise = Math.max(-25, Math.min(MAX_RISE, input.grade * RISE_PER_PERCENT));
    const ease = Math.min(1, dt * 2);
    this.horizon += (HORIZON - rise * 0.5 - this.horizon) * ease;
    this.level += (HORIZON + rise * 0.5 - this.level) * ease;
  }

  /** Current bend of the road, in pixels of offset at the horizon. */
  private curve(): number {
    if (this.inside) return cornerBend(this.finale!.toLine!);
    // The road straightens out as it runs up to the velodrome.
    const gate = this.finale?.toGate;
    const straighten = gate === undefined ? 1 : Math.max(0, Math.min(1, (gate - 20) / 120));
    if (this.scenery.bend) return this.scenery.bend(this.distance) * straighten;
    return 90 * Math.sin(this.distance / 190) * Math.sin(this.distance / 531 + 1) * straighten;
  }

  private corridor(distance: number): [number, number] {
    return this.scenery.corridor?.(distance) ?? [-9, 9];
  }

  private centreX(y: number, horizon: number): number {
    const far = Math.max(0, 1 - (y - horizon) / (RIDER_Y - horizon));
    return W / 2 + this.curve() * far * far;
  }

  draw(ctx: Ctx): void {
    const { time } = this;
    const scenery = this.inside ? this.velodrome! : this.scenery;
    const horizon = Math.round(this.horizon);
    const level = Math.round(this.level);
    // Vertical rattle only, changed 15 times a second whatever the screen's refresh rate.
    const tick = Math.floor(time * 15);
    if (tick !== this.shakeTick) {
      this.shakeTick = tick;
      this.shakeY = Math.round((Math.random() - 0.5) * shakeAmplitude(this.speed, scenery.shake) * 2);
    }

    rect(ctx, 0, 0, W, H, '#140a2e');
    ctx.save();
    ctx.translate(0, this.shakeY);

    scenery.drawSky(ctx, Math.max(horizon, level), this.bgShift, time, this.distance);

    const camDist = this.distance;
    const track = this.inside ? this.velodrome! : null;
    track?.drawGround(ctx, horizon, camDist, (y) => this.centreX(y, horizon));
    for (let y = horizon; !track && y < H + 4; y++) {
      const scale = (y - horizon + 0.5) / CAM_HEIGHT;
      const z = FOCAL / scale;
      const row = { y, z, worldZ: camDist + z, scale, cx: this.centreX(y, horizon) };
      if (y >= level) {
        scenery.drawRow(ctx, row, time);
        const gateAt = this.finale?.toGate === undefined ? null : RIDER_Z + this.finale.toGate;
        if (gateAt !== null && z > gateAt - ENTRY) {
          rect(ctx, row.cx - 4.2 * scale, y, 8.4 * scale, 1, '#45434c');
          for (const edge of [-3.5, 3.4]) rect(ctx, row.cx + edge * scale, y, Math.max(1, 0.1 * scale), 1, '#d9d5cc');
        }
        continue;
      }
      // Above the level horizon only the ramp itself exists: the landscape shows around it.
      const [left, right] = this.corridor(row.worldZ);
      const x0 = Math.round(row.cx + left * scale);
      const x1 = Math.round(row.cx + right * scale);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y, x1 - x0, 1);
      ctx.clip();
      scenery.drawRow(ctx, row, time);
      ctx.restore();
      // A shaded edge makes the drop readable.
      const edge = Math.max(2, Math.round(scale * 0.7));
      rect(ctx, x0, y, edge, 1, 'rgba(20,10,46,0.55)');
      rect(ctx, x1 - edge, y, edge, 1, 'rgba(20,10,46,0.55)');
    }

    const first = Math.ceil((camDist + 3) / scenery.spacing);
    const last = Math.floor((camDist + DRAW_DISTANCE) / scenery.spacing);
    // The velodrome up ahead takes its place in depth among the roadside things.
    let gate = this.finale?.toGate === undefined ? null : RIDER_Z + this.finale.toGate;
    const stadium = () => {
      const scale = FOCAL / gate!;
      const y = horizon + CAM_HEIGHT * scale;
      // Out of the haze as it first appears.
      ctx.globalAlpha = Math.max(0.15, Math.min(1, (215 - gate!) / 60));
      drawStadium(ctx, this.centreX(y, horizon), y, scale);
      ctx.globalAlpha = 1;
      const entry: Project = (z, lateral) => {
        const s = FOCAL / z;
        const row = horizon + CAM_HEIGHT * s;
        return { x: this.centreX(row, horizon) + lateral * s, y: row };
      };
      if (gate! - 3 > 3) drawEntry(ctx, entry, Math.max(3, gate! - ENTRY), gate!);
      gate = null;
    };
    for (let slot = last; slot >= first; slot--) {
      const z = slot * scenery.spacing - camDist;
      if (gate !== null && z <= gate) stadium();
      const scale = FOCAL / z;
      const y = horizon + CAM_HEIGHT * scale;
      const corridor = y < level ? this.corridor(slot * scenery.spacing) : null;
      for (const prop of scenery.props(slot)) {
        // The walled way into the velodrome is kept clear.
        const toGate = this.finale?.toGate;
        if (toGate !== undefined && z > RIDER_Z + toGate - ENTRY - 4 && z <= RIDER_Z + toGate && Math.abs(prop.lateral) < 9) continue;
        // Nothing may float beside the ramp.
        if (corridor && (prop.lateral < corridor[0] || prop.lateral > corridor[1])) continue;
        const w = prop.width * scale;
        const h = prop.height * scale;
        const x = this.centreX(y, horizon) + prop.lateral * scale;
        if (x + w < 0 || x - w > W) continue;
        // On the track, things stand on the surface, not on level ground.
        const base = track ? y - track.lift(z - RIDER_Z, Math.min(6, prop.lateral)) * scale : y;
        ctx.drawImage(prop.sprite, Math.round(x - w / 2), Math.round(base - h), Math.round(w), Math.round(h));
        prop.animate?.(ctx, x, base, scale, time);
      }
    }
    if (gate !== null) stadium();

    if (this.daylight !== null) drawNightfall(ctx, this.daylight, level, this.bgShift);

    const riderX = this.riderX;
    // Roadside people and the team car sit on the road, so they follow its bends.
    const project: Project = (z, lateral) => {
      const scale = FOCAL / z;
      const y = horizon + CAM_HEIGHT * scale;
      const lift = track ? track.lift(z - RIDER_Z, lateral) * scale : 0;
      return { x: this.centreX(y, horizon) + lateral * scale, y: y - lift };
    };
    if (this.inside) {
      drawMarkers(ctx, project, this.finale!.toLine!);
      drawArch(ctx, project, this.finale!.toLine!, 'FINISH');
    }
    const mud = this.scenery.wet === undefined ? 0 : this.weather.mud;
    // Metres right of the road centre where the rider is.
    const across = this.offset / (FOCAL / 5);
    drawOthers(ctx, this.others, across, project, time, true, mud);
    this.runners.draw(ctx, across, project, time, true);
    this.antics.drawBehind(ctx, riderX, project);
    const pose = {
      phase: this.phase,
      stand: this.stand,
      speed: this.speed,
      time,
      cheer: this.cheer,
      act: this.antics.pose(),
      kit: this.antics.kit,
      lean: this.lean,
      tuck: this.tuck,
      look: this.look,
    };
    if (mud > 0.02) {
      this.muddy ??= makeSprite(W, H, () => {});
      const layer = this.muddy.getContext('2d')!;
      layer.clearRect(0, 0, W, H);
      drawRider(layer, riderX, RIDER_Y, pose);
      spatter(layer, riderX, RIDER_Y, mud);
      ctx.drawImage(this.muddy, 0, 0);
    } else {
      drawRider(ctx, riderX, RIDER_Y, pose);
    }
    // Out on the cobbles the back wheel throws things up, and it may be raining.
    if (this.scenery.wet !== undefined && !this.inside) drawSpray(ctx, riderX, RIDER_Y, this.weather.wet, this.speed, time);
    drawOthers(ctx, this.others, across, project, time, false, mud);
    this.runners.draw(ctx, across, project, time, false);
    this.antics.drawFront(ctx, riderX, project, this.menu);
    // Streaks off the shoulders while being towed.
    if (this.antics.boost > 0.25) {
      for (let i = 0; i < 6; i++) {
        const k = (time * 3 + i * 0.37) % 1;
        const side = i % 2 ? 1 : -1;
        rect(ctx, riderX + side * (20 + (i % 3) * 6 + k * 8), RIDER_Y - 78 + (i % 3) * 14 + k * 22, 1, 4 + 8 * this.antics.boost, 'rgba(255,255,255,0.65)');
      }
    }
    if (this.scenery.wet !== undefined) drawRain(ctx, this.weather.wet, time);
    // A blink of the tunnel on the way in.
    const entered = track ? FINALE * SPRINT_SPEED - this.finale!.toLine! : Infinity;
    if (entered < 7) {
      ctx.globalAlpha = Math.max(0, 1 - entered / 7);
      rect(ctx, 0, 0, W, H, '#140a2e');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
}
