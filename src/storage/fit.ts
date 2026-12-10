/** Minimal FIT activity file encoder (indoor cycling). */
import type { Ride, Sample } from '../workout/types';

/** Seconds between the Unix epoch and the FIT epoch (1989-12-31 UTC). */
const FIT_EPOCH = 631065600;

const TYPES = {
  enum: { code: 0x00, size: 1, invalid: 0xff },
  uint8: { code: 0x02, size: 1, invalid: 0xff },
  uint16: { code: 0x84, size: 2, invalid: 0xffff },
  uint32: { code: 0x86, size: 4, invalid: 0xffffffff },
  uint32z: { code: 0x8c, size: 4, invalid: 0 },
} as const;

type TypeName = keyof typeof TYPES;
/** [field number, base type, value]; null is written as the type's "invalid". */
type Field = [number, TypeName, number | null];

class Writer {
  private readonly bytes: number[] = [];
  private readonly defined = new Map<number, string>();

  private put(value: number, size: number): void {
    for (let i = 0; i < size; i++) this.bytes.push(Math.floor(value / 2 ** (8 * i)) & 0xff);
  }

  /** Writes a data message, preceded by its definition when the layout is new. */
  message(local: number, global: number, fields: Field[]): void {
    const layout = `${global}:${fields.map((f) => `${f[0]}${f[1]}`).join()}`;
    if (this.defined.get(local) !== layout) {
      this.defined.set(local, layout);
      this.put(0x40 | local, 1);
      this.put(0, 1); // reserved
      this.put(0, 1); // little endian
      this.put(global, 2);
      this.put(fields.length, 1);
      for (const [num, type] of fields) {
        this.put(num, 1);
        this.put(TYPES[type].size, 1);
        this.put(TYPES[type].code, 1);
      }
    }
    this.put(local, 1);
    for (const [, type, value] of fields) {
      const t = TYPES[type];
      const max = t.size === 4 ? 0xfffffffe : 2 ** (8 * t.size) - 2;
      this.put(value === null ? t.invalid : Math.min(max, Math.max(0, Math.round(value))), t.size);
    }
  }

  file(): Uint8Array<ArrayBuffer> {
    const header = [14, 0x20, 0x54, 0x08, 0, 0, 0, 0, 0x2e, 0x46, 0x49, 0x54];
    for (let i = 0; i < 4; i++) header[4 + i] = Math.floor(this.bytes.length / 2 ** (8 * i)) & 0xff;
    const headerCrc = crc16(header);
    header.push(headerCrc & 0xff, headerCrc >> 8);
    const all = header.concat(this.bytes);
    const crc = crc16(all);
    all.push(crc & 0xff, crc >> 8);
    return new Uint8Array(all);
  }
}

const CRC_TABLE = [
  0x0000, 0xcc01, 0xd801, 0x1400, 0xf001, 0x3c00, 0x2800, 0xe401, 0xa001, 0x6c00, 0x7800, 0xb401, 0x5000, 0x9c01,
  0x8801, 0x4400,
];

export function crc16(bytes: ArrayLike<number>): number {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) {
    for (const nibble of [bytes[i] & 0xf, bytes[i] >> 4]) {
      const tmp = CRC_TABLE[crc & 0xf];
      crc = (crc >> 4) & 0x0fff;
      crc ^= tmp ^ CRC_TABLE[nibble];
    }
  }
  return crc;
}

const fitTime = (ms: number) => Math.round(ms / 1000) - FIT_EPOCH;
const maxOf = (samples: Sample[], pick: (s: Sample) => number) => samples.reduce((m, s) => Math.max(m, pick(s)), 0);

export function encodeFit(ride: Ride): Uint8Array<ArrayBuffer> {
  const { samples, summary } = ride;
  if (!samples.length) throw new Error('The ride has no data to export');
  const w = new Writer();
  const start = fitTime(ride.startTime);
  const end = fitTime(samples[samples.length - 1].time);
  const elapsedMs = Math.max(summary.duration, end - start) * 1000;
  const timerMs = summary.duration * 1000;
  const distance = summary.distance * 100;
  const maxSpeed = maxOf(samples, (s) => s.speed) * 1000;
  const avgSpeed = (summary.distance / summary.duration) * 1000;
  const maxCadence = maxOf(samples, (s) => s.cadence);
  const calories = summary.kilojoules; // ~1 kcal per kJ of work at 24 % efficiency

  // file_id
  w.message(0, 0, [[0, 'enum', 4], [1, 'uint16', 255], [2, 'uint16', 1], [3, 'uint32z', 1], [4, 'uint32', start]]);
  // event: timer start
  w.message(1, 21, [[253, 'uint32', start], [0, 'enum', 0], [1, 'enum', 0]]);

  // Height gained, wherever the ride had a road that climbs. FIT stores altitude as (metres + 500) * 5.
  let ascent = 0;
  for (let i = 1; i < samples.length; i++) {
    ascent += Math.max(0, (samples[i].altitude ?? 0) - (samples[i - 1].altitude ?? samples[i].altitude ?? 0));
  }
  const climbed = samples[0].altitude !== undefined;
  // A ride with height is a virtual one; sites may drop the height of a plain indoor ride.
  const subSport = ascent >= 1 ? 58 : 6;
  const ascentField = (num: number): Field[] => (climbed ? [[num, 'uint16', ascent]] : []);

  for (const s of samples) {
    const altitude: Field[] = s.altitude === undefined ? [] : [[2, 'uint16', (s.altitude + 500) * 5]];
    w.message(2, 20, [
      ...altitude,
      [253, 'uint32', fitTime(s.time)],
      [5, 'uint32', s.distance * 100],
      [6, 'uint16', s.speed * 1000],
      [7, 'uint16', s.power],
      [4, 'uint8', s.cadence],
      [3, 'uint8', s.heartRate],
    ]);
  }

  // event: timer stop
  w.message(1, 21, [[253, 'uint32', end], [0, 'enum', 0], [1, 'enum', 4]]);

  // lap
  w.message(3, 19, [
    [253, 'uint32', end], [2, 'uint32', start], [0, 'enum', 9], [1, 'enum', 1],
    [7, 'uint32', elapsedMs], [8, 'uint32', timerMs], [9, 'uint32', distance], [11, 'uint16', calories],
    [13, 'uint16', avgSpeed], [14, 'uint16', maxSpeed],
    [15, 'uint8', summary.avgHeartRate], [16, 'uint8', summary.maxHeartRate],
    [17, 'uint8', summary.avgCadence], [18, 'uint8', maxCadence],
    [19, 'uint16', summary.avgPower], [20, 'uint16', summary.maxPower],
    [25, 'enum', 2], [39, 'enum', subSport],
    ...ascentField(21),
  ]);
  // session
  w.message(4, 18, [
    [253, 'uint32', end], [2, 'uint32', start], [0, 'enum', 8], [1, 'enum', 1],
    [5, 'enum', 2], [6, 'enum', subSport],
    [7, 'uint32', elapsedMs], [8, 'uint32', timerMs], [9, 'uint32', distance], [11, 'uint16', calories],
    [14, 'uint16', avgSpeed], [15, 'uint16', maxSpeed],
    [16, 'uint8', summary.avgHeartRate], [17, 'uint8', summary.maxHeartRate],
    [18, 'uint8', summary.avgCadence], [19, 'uint8', maxCadence],
    [20, 'uint16', summary.avgPower], [21, 'uint16', summary.maxPower],
    [25, 'uint16', 0], [26, 'uint16', 1],
    [34, 'uint16', summary.normalizedPower], [35, 'uint16', summary.tss * 10],
    [36, 'uint16', summary.intensity * 1000], [45, 'uint16', ride.ftp],
    [48, 'uint32', summary.kilojoules * 1000],
    ...ascentField(22),
  ]);
  // activity
  w.message(5, 34, [
    [253, 'uint32', end], [0, 'uint32', timerMs], [1, 'uint16', 1], [2, 'enum', 0], [3, 'enum', 26], [4, 'enum', 1],
  ]);

  return w.file();
}
