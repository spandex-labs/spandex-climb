/** Pure encoders and decoders for the Bluetooth GATT packets we use. */

export interface BikeData {
  /** km/h */
  speed?: number;
  /** rpm */
  cadence?: number;
  /** watts */
  power?: number;
  heartRate?: number;
}

/** FTMS Indoor Bike Data (0x2AD2). Only the fields flagged as present are returned. */
export function parseIndoorBikeData(v: DataView): BikeData {
  const out: BikeData = {};
  if (v.byteLength < 2) return out;
  const flags = v.getUint16(0, true);
  let at = 2;
  const has = (bit: number) => (flags & (1 << bit)) !== 0;
  const fits = (bytes: number) => at + bytes <= v.byteLength;
  const skip = (bit: number, bytes: number) => {
    if (has(bit)) at += bytes;
  };

  // Bit 0 is "More Data": instantaneous speed is present when it is CLEAR.
  if (!has(0) && fits(2)) {
    out.speed = v.getUint16(at, true) / 100;
    at += 2;
  }
  skip(1, 2); // average speed
  if (has(2) && fits(2)) {
    out.cadence = v.getUint16(at, true) / 2;
    at += 2;
  }
  skip(3, 2); // average cadence
  skip(4, 3); // total distance
  skip(5, 2); // resistance level
  if (has(6) && fits(2)) {
    out.power = v.getInt16(at, true);
    at += 2;
  }
  skip(7, 2); // average power
  skip(8, 5); // expended energy
  if (has(9) && fits(1)) out.heartRate = v.getUint8(at);
  return out;
}

export interface CrankSample {
  revolutions: number;
  /** Last crank event time in 1/1024 s. */
  eventTime: number;
}

/** Cycling Power Measurement (0x2A63). */
export function parseCyclingPower(v: DataView): { power: number; crank?: CrankSample } {
  const flags = v.getUint16(0, true);
  const power = v.getInt16(2, true);
  let at = 4;
  if (flags & 0x01) at += 1; // pedal power balance
  if (flags & 0x04) at += 2; // accumulated torque
  if (flags & 0x10) at += 6; // wheel revolution data
  if (!(flags & 0x20) || at + 4 > v.byteLength) return { power };
  return { power, crank: { revolutions: v.getUint16(at, true), eventTime: v.getUint16(at + 2, true) } };
}

/** Turns cumulative crank data into rpm. */
export class CrankCadence {
  private last: CrankSample | null = null;
  private lastChange = 0;
  private rpm: number | null = null;

  update(sample: CrankSample, nowMs: number): number | null {
    const prev = this.last;
    if (prev) {
      // Both counters are 16 bit and wrap around.
      const revs = (sample.revolutions - prev.revolutions) & 0xffff;
      const ticks = (sample.eventTime - prev.eventTime) & 0xffff;
      if (revs > 0 && ticks > 0) {
        const rpm = (revs * 1024 * 60) / ticks;
        if (rpm < 250) this.rpm = rpm;
        this.lastChange = nowMs;
      } else if (nowMs - this.lastChange > 2500) {
        this.rpm = 0;
      }
    } else {
      this.lastChange = nowMs;
    }
    this.last = sample;
    return this.rpm;
  }
}

/** Heart Rate Measurement (0x2A37). */
export function parseHeartRate(v: DataView): number {
  return v.getUint8(0) & 0x01 ? v.getUint16(1, true) : v.getUint8(1);
}

// FTMS Control Point (0x2AD9)
export const OP = {
  requestControl: 0x00,
  setTargetPower: 0x05,
  start: 0x07,
  setSimulation: 0x11,
  response: 0x80,
} as const;

export const RESULT_SUCCESS = 0x01;
export const RESULT_NOT_SUPPORTED = 0x02;
export const RESULT_NOT_PERMITTED = 0x05;

export function encodeTargetPower(watts: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(3);
  out[0] = OP.setTargetPower;
  new DataView(out.buffer).setInt16(1, Math.round(Math.max(0, Math.min(2000, watts))), true);
  return out;
}

/** Wind 0 m/s, grade in percent, rolling resistance, wind drag coefficient (kg/m). */
export function encodeSimulation(gradePercent: number, crr: number, cw = 0.2): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(7);
  const v = new DataView(out.buffer);
  v.setUint8(0, OP.setSimulation);
  v.setInt16(1, 0, true);
  v.setInt16(3, Math.round(Math.max(-40, Math.min(40, gradePercent)) * 100), true);
  v.setUint8(5, Math.min(255, Math.round(crr * 10000)));
  v.setUint8(6, Math.min(255, Math.round(cw * 100)));
  return out;
}

export function parseControlResponse(v: DataView): { op: number; result: number } | null {
  if (v.byteLength < 3 || v.getUint8(0) !== OP.response) return null;
  return { op: v.getUint8(1), result: v.getUint8(2) };
}

// Wahoo's own trainer control, for KICKRs that offer no FTMS control. It is not
// published by Wahoo; the format follows GoldenCheetah and QDomyos-Zwift.
export const WAHOO_OP = { unlock: 0x20, erg: 0x42, sim: 0x43, grade: 0x46 } as const;

function wahooPacket(op: number, ...values: number[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(1 + values.length * 2);
  const v = new DataView(out.buffer);
  v.setUint8(0, op);
  values.forEach((n, i) => v.setUint16(1 + i * 2, Math.round(Math.max(0, Math.min(65535, n))), true));
  return out;
}

export const wahooUnlock = (): Uint8Array<ArrayBuffer> => new Uint8Array([WAHOO_OP.unlock, 0xee, 0xfc]);

export const encodeWahooErg = (watts: number) => wahooPacket(WAHOO_OP.erg, Math.min(2000, watts));

/** Rider plus bike in kg, rolling resistance, wind drag coefficient (kg/m). */
export const encodeWahooSim = (massKg: number, crr: number, cw = 0.2) =>
  wahooPacket(WAHOO_OP.sim, massKg * 100, crr * 10000, cw * 1000);

/** Gradient in percent, mapped from -100..100 % onto the 16 bit range. */
export const encodeWahooGrade = (percent: number) =>
  wahooPacket(WAHOO_OP.grade, ((Math.max(-100, Math.min(100, percent)) / 100 + 1) * 65535) / 2);
