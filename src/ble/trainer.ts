/**
 * A real smart trainer. Data comes from FTMS or Cycling Power; resistance is set
 * through FTMS, or through Wahoo's own control where FTMS control is missing.
 */
import { GattLink } from './link';
import {
  CrankCadence,
  encodeSimulation,
  encodeTargetPower,
  encodeWahooErg,
  encodeWahooGrade,
  encodeWahooSim,
  OP,
  parseControlResponse,
  parseCyclingPower,
  parseIndoorBikeData,
  RESULT_NOT_PERMITTED,
  RESULT_NOT_SUPPORTED,
  RESULT_SUCCESS,
  wahooUnlock,
} from './parsers';
import type { CommandOutcome, LinkState, Reading, StatusEvent, Trainer } from './types';

export const FTMS_SERVICE = 0x1826;
export const CPS_SERVICE = 0x1818;
const INDOOR_BIKE_DATA = 0x2ad2;
const CONTROL_POINT = 0x2ad9;
const POWER_MEASUREMENT = 0x2a63;
/** Sources differ on where it lives, so both services are searched. */
export const WAHOO_SERVICE = 'a026ee01-0a7d-4ab3-97fa-f1500f9feb8b';
export const WAHOO_CONTROL = 'a026e005-0a7d-4ab3-97fa-f1500f9feb8b';

const STALE_MS = 3000;
const RESPONSE_TIMEOUT = 3000;
const WAHOO_TIMEOUT = 1000;
const WAHOO_SETTLE = 700;
/** A write that never comes back must not hold up everything behind it. */
const WRITE_TIMEOUT = 5000;

type Field = { value: number; at: number };
type Job = { packets: Uint8Array<ArrayBuffer>[]; done: (outcome: CommandOutcome) => void };

/** What has arrived on one data characteristic, for troubleshooting. */
type Feed = { subscribed: boolean; packets: number; last: string; error: string };
const emptyFeed = (): Feed => ({ subscribed: false, packets: 0, last: '', error: '' });

const hex = (v: DataView) =>
  Array.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength), (b) => b.toString(16).padStart(2, '0')).join(' ');

function note(feed: Feed, v: DataView): void {
  feed.packets++;
  feed.last = hex(v);
}

function describe(name: string, feed: Feed): string {
  if (feed.error) return `${name}: failed (${feed.error})`;
  if (!feed.subscribed) return `${name}: not offered`;
  return `${name}: ${feed.packets} packets${feed.last ? `, last ${feed.last}` : ''}`;
}

export class BluetoothTrainer implements Trainer {
  kind: 'ftms' | 'cps' = 'ftms';
  canControl = false;
  onStatus: ((e: StatusEvent) => void) | null = null;

  private readonly link: GattLink;
  private control: BluetoothRemoteGATTCharacteristic | null = null;
  private protocol: 'ftms' | 'vendor' = 'ftms';
  private controlError = '';
  private lastResponse = '';
  /** The newest command not yet sent; it may take more than one packet. */
  private pending: Job | null = null;
  private writing = false;
  private waiting: { op: number; resolve: (result: number) => void } | null = null;
  private ftmsPower: Field | null = null;
  private cpsPower: Field | null = null;
  private ftmsFeed = emptyFeed();
  private cpsFeed = emptyFeed();
  private cadence: Field | null = null;
  private crankCadenceValue: Field | null = null;
  private heartRate: Field | null = null;
  private wheel: Field | null = null;
  private readonly crank = new CrankCadence();
  private readonly now: () => number;

  constructor(device: BluetoothDevice, options: { now?: () => number; delays?: number[] } = {}) {
    this.now = options.now ?? (() => performance.now());
    this.link = new GattLink(device, 'Trainer', (s) => this.setup(s), options.delays);
    this.link.onStatus = (e) => {
      if (e.state !== 'connected') {
        this.pending?.done('failed');
        this.pending = null;
        this.waiting?.resolve(0);
      }
      const note =
        e.state === 'connected' && !this.canControl
          ? `${e.message} (power only: no ERG on this device)`
          : e.message;
      this.onStatus?.({ state: e.state, message: note });
    };
  }

  /** Opens the browser's device chooser. Must be called from a click. */
  static async request(): Promise<BluetoothTrainer> {
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [FTMS_SERVICE] }, { services: [CPS_SERVICE] }],
      optionalServices: [FTMS_SERVICE, CPS_SERVICE, WAHOO_SERVICE],
    });
    return new BluetoothTrainer(device);
  }

  get name(): string {
    return this.link.name;
  }

  get state(): LinkState {
    return this.link.state;
  }

  connect(): Promise<void> {
    return this.link.connect();
  }

  disconnect(): void {
    this.link.disconnect();
  }

  update(): void {}

  read(): Reading {
    const fresh = (f: Field | null) => (f && this.now() - f.at < STALE_MS ? Math.round(f.value) : null);
    if (this.state !== 'connected') return { power: null, cadence: null, heartRate: null };
    const wheel = this.wheel && this.now() - this.wheel.at < STALE_MS ? this.wheel.value / 3.6 : undefined;
    return {
      ...(wheel === undefined ? {} : { wheelSpeed: wheel }),
      power: fresh(this.ftmsPower) ?? fresh(this.cpsPower),
      cadence: fresh(this.cadence) ?? fresh(this.crankCadenceValue),
      heartRate: fresh(this.heartRate) || null,
    };
  }

  diagnostics(): string {
    return [
      describe('FTMS data', this.ftmsFeed),
      describe('Cycling Power data', this.cpsFeed),
      this.canControl
        ? `ERG control: yes (${this.protocol === 'ftms' ? 'FTMS' : 'vendor protocol'})`
        : `ERG control: no${this.controlError ? ` (${this.controlError})` : ''}`,
      this.lastResponse ? `Last control reply: ${this.lastResponse}` : '',
    ].filter(Boolean).join('\n');
  }

  setTargetPower(watts: number): Promise<CommandOutcome> {
    return this.send([this.protocol === 'vendor' ? encodeWahooErg(watts) : encodeTargetPower(watts)]);
  }

  setSimulation(gradePercent: number, crr: number, massKg = 83): Promise<CommandOutcome> {
    return this.send(
      this.protocol === 'vendor'
        ? // Simulation mode has to be restored before each gradient.
          [encodeWahooSim(massKg, crr), encodeWahooGrade(gradePercent)]
        : [encodeSimulation(gradePercent, crr)],
    );
  }

  private async setup(server: BluetoothRemoteGATTServer): Promise<void> {
    this.control = null;
    this.canControl = false;
    this.protocol = 'ftms';
    this.controlError = '';
    this.lastResponse = '';
    this.ftmsFeed = emptyFeed();
    this.cpsFeed = emptyFeed();
    const service = async (uuid: number | string) => {
      try {
        return await server.getPrimaryService(uuid);
      } catch (e) {
        if (e instanceof DOMException && e.name === 'NotFoundError') return null;
        throw e;
      }
    };
    const ftms = await service(FTMS_SERVICE);
    const cps = await service(CPS_SERVICE);
    if (!ftms && !cps) throw new DOMException('No FTMS or Cycling Power service', 'NotSupportedError');
    this.kind = ftms ? 'ftms' : 'cps';

    if (ftms) {
      const data = await ftms.getCharacteristic(INDOOR_BIKE_DATA);
      data.oncharacteristicvaluechanged = () => this.onBikeData(data.value!);
      await data.startNotifications();
      this.ftmsFeed.subscribed = true;
      try {
        const control = await ftms.getCharacteristic(CONTROL_POINT);
        control.oncharacteristicvaluechanged = () => this.onResponse(control.value!);
        await control.startNotifications();
        this.control = control;
        const result = await this.write(new Uint8Array([OP.requestControl]));
        this.canControl = result === RESULT_SUCCESS;
        if (this.canControl) await this.write(new Uint8Array([OP.start]));
        if (!this.canControl) this.controlError = `FTMS refused control, code ${result}`;
      } catch (e) {
        this.controlError = `FTMS control: ${e instanceof Error ? e.message : String(e)}`;
      }
    }
    // Cycling Power: the fallback, and a source of power or cadence for trainers
    // whose FTMS data leaves them out or never arrives.
    if (cps) {
      try {
        const measurement = await cps.getCharacteristic(POWER_MEASUREMENT);
        measurement.oncharacteristicvaluechanged = () => this.onPower(measurement.value!);
        await measurement.startNotifications();
        this.cpsFeed.subscribed = true;
      } catch (e) {
        this.cpsFeed.error = e instanceof Error ? e.message : String(e);
        if (!ftms) throw e;
      }
    }
    if (!this.canControl) await this.setupWahoo([cps, await service(WAHOO_SERVICE).catch(() => null)]);
  }

  private async setupWahoo(services: (BluetoothRemoteGATTService | null)[]): Promise<void> {
    for (const candidate of services) {
      if (!candidate) continue;
      let control: BluetoothRemoteGATTCharacteristic;
      try {
        control = await candidate.getCharacteristic(WAHOO_CONTROL);
      } catch {
        continue;
      }
      try {
        control.oncharacteristicvaluechanged = () => this.onWahooResponse(control.value!);
        await control.startNotifications();
        this.control = control;
        this.protocol = 'vendor';
        await this.write(wahooUnlock());
        await new Promise((r) => setTimeout(r, WAHOO_SETTLE));
        this.canControl = true;
        this.controlError = '';
      } catch (e) {
        this.control = null;
        this.controlError = `Vendor control: ${e instanceof Error ? e.message : String(e)}`;
      }
      return;
    }
    this.controlError ||= 'no control characteristic found';
  }

  private onBikeData(v: DataView): void {
    note(this.ftmsFeed, v);
    const d = parseIndoorBikeData(v);
    const at = this.now();
    if (d.speed !== undefined) this.wheel = { value: d.speed, at };
    if (d.power !== undefined) this.ftmsPower = { value: Math.max(0, d.power), at };
    if (d.cadence !== undefined) this.cadence = { value: d.cadence, at };
    if (d.heartRate !== undefined) this.heartRate = { value: d.heartRate, at };
  }

  private onPower(v: DataView): void {
    note(this.cpsFeed, v);
    const { power, crank } = parseCyclingPower(v);
    const at = this.now();
    this.cpsPower = { value: Math.max(0, power), at };
    if (crank) {
      const rpm = this.crank.update(crank, at);
      if (rpm !== null) this.crankCadenceValue = { value: rpm, at };
    }
  }

  private onResponse(v: DataView): void {
    this.lastResponse = hex(v);
    const response = parseControlResponse(v);
    if (response && this.waiting?.op === response.op) this.waiting.resolve(response.result);
  }

  /** Wahoo replies start with 01 and the command they answer. */
  private onWahooResponse(v: DataView): void {
    this.lastResponse = hex(v);
    if (v.byteLength >= 2 && v.getUint8(0) === 0x01 && this.waiting?.op === v.getUint8(1)) {
      this.waiting.resolve(RESULT_SUCCESS);
    }
  }

  /** Writes one control point command and waits for the trainer's answer (0 = none). */
  private async write(data: Uint8Array<ArrayBuffer>): Promise<number> {
    const control = this.control;
    if (!control) return 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer = new Promise<number>((resolve) => {
      // A Wahoo write is already confirmed by the link, so a missing reply is not a failure.
      timer =
        this.protocol === 'vendor'
          ? setTimeout(() => resolve(RESULT_SUCCESS), WAHOO_TIMEOUT)
          : setTimeout(() => resolve(0), RESPONSE_TIMEOUT);
      this.waiting = { op: data[0], resolve };
    });
    let limit: ReturnType<typeof setTimeout> | undefined;
    const hung = new Promise<number>((resolve) => {
      limit = setTimeout(() => resolve(0), WRITE_TIMEOUT);
    });
    const sent = (async () => {
      await control.writeValueWithResponse(data);
      return answer;
    })();
    try {
      return await Promise.race([sent, hung]);
    } finally {
      clearTimeout(timer);
      clearTimeout(limit);
      this.waiting = null;
    }
  }

  /** Only the newest command matters, so older unsent ones are replaced. */
  private send(packets: Uint8Array<ArrayBuffer>[]): Promise<CommandOutcome> {
    if (!this.control || this.link.state !== 'connected') return Promise.resolve('failed');
    return new Promise((done) => {
      this.pending?.done('superseded');
      this.pending = { packets, done };
      void this.pump();
    });
  }

  private async pump(): Promise<void> {
    if (this.writing) return;
    this.writing = true;
    let failures = 0;
    while (this.pending && this.control) {
      const job = this.pending;
      this.pending = null;
      let result = 0;
      try {
        for (const data of job.packets) {
          result = await this.write(data);
          if (result !== RESULT_SUCCESS) break;
        }
        // Another app or a trainer reset can take control away.
        if (result === RESULT_NOT_PERMITTED) await this.write(new Uint8Array([OP.requestControl]));
        if (result !== RESULT_SUCCESS && this.protocol === 'vendor') await this.write(wahooUnlock());
      } catch (e) {
        console.warn('Trainer write failed', e);
      }
      if (result === RESULT_SUCCESS) {
        failures = 0;
        job.done('applied');
      } else if (result === RESULT_NOT_SUPPORTED) {
        // Asking again will not teach it.
        job.done('unsupported');
      } else if (++failures < 3 && this.link.state === 'connected') {
        if (this.pending) job.done('superseded');
        else this.pending = job;
      } else job.done('failed');
    }
    this.writing = false;
  }
}
