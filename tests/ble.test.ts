import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CrankCadence,
  encodeSimulation,
  encodeTargetPower,
  encodeWahooErg,
  encodeWahooGrade,
  encodeWahooSim,
  parseCyclingPower,
  parseHeartRate,
  parseIndoorBikeData,
} from '../src/ble/parsers';
import { BluetoothTrainer, CPS_SERVICE, FTMS_SERVICE, WAHOO_CONTROL } from '../src/ble/trainer';

const view = (...bytes: number[]) => new DataView(new Uint8Array(bytes).buffer);
const le16 = (n: number) => [n & 0xff, (n >> 8) & 0xff];

describe('packet parsing', () => {
  it('reads speed, cadence and power from Indoor Bike Data', () => {
    // flags: cadence (bit 2) + power (bit 6); speed is present because bit 0 is clear
    expect(parseIndoorBikeData(view(...le16(0x0044), ...le16(3250), ...le16(180), ...le16(231)))).toEqual({
      speed: 32.5,
      cadence: 90,
      power: 231,
    });
  });

  it('skips the optional fields in front of power and heart rate', () => {
    const flags = 0x0001 | 0x0010 | 0x0020 | 0x0040 | 0x0100 | 0x0200;
    const packet = view(...le16(flags), 1, 2, 3, ...le16(5), ...le16(200), 0, 0, 0, 0, 0, 142);
    expect(parseIndoorBikeData(packet)).toEqual({ power: 200, heartRate: 142 });
  });

  it('reads Cycling Power with crank data', () => {
    const packet = view(...le16(0x0021), ...le16(250), 50, ...le16(10), ...le16(2048));
    expect(parseCyclingPower(packet)).toEqual({ power: 250, crank: { revolutions: 10, eventTime: 2048 } });
  });

  it('derives cadence across 16 bit wrap-around and drops to zero', () => {
    const crank = new CrankCadence();
    expect(crank.update({ revolutions: 0xffff, eventTime: 65024 }, 0)).toBeNull();
    // 1 revolution in 683/1024 s is 90 rpm
    expect(crank.update({ revolutions: 0, eventTime: (65024 + 683) & 0xffff }, 700)).toBeCloseTo(90, 0);
    expect(crank.update({ revolutions: 0, eventTime: 171 }, 4000)).toBe(0);
  });

  it('reads both heart rate formats', () => {
    expect(parseHeartRate(view(0, 151))).toBe(151);
    expect(parseHeartRate(view(1, ...le16(260)))).toBe(260);
  });

  it('encodes Wahoo control commands', () => {
    expect([...encodeWahooErg(250)]).toEqual([0x42, 250, 0]);
    expect([...encodeWahooErg(300)]).toEqual([0x42, 0x2c, 0x01]);
    expect([...encodeWahooSim(83, 0.004, 0.2)]).toEqual([0x43, ...le16(8300), ...le16(40), ...le16(200)]);
    expect([...encodeWahooGrade(0)]).toEqual([0x46, ...le16(32768)]);
    expect([...encodeWahooGrade(5)]).toEqual([0x46, ...le16(34406)]);
  });

  it('encodes control point commands', () => {
    expect([...encodeTargetPower(250)]).toEqual([0x05, 250, 0]);
    expect([...encodeSimulation(-2.5, 0.004, 0.2)]).toEqual([0x11, 0, 0, 0x06, 0xff, 40, 20]);
  });
});

class FakeCharacteristic {
  value?: DataView;
  oncharacteristicvaluechanged: (() => void) | null = null;
  writes: number[][] = [];
  /** Result codes to answer with, in order; success when empty. */
  results: number[] = [];
  wahoo = false;
  async startNotifications() {}
  emit(v: DataView) {
    this.value = v;
    this.oncharacteristicvaluechanged?.();
  }
  async writeValueWithResponse(data: Uint8Array) {
    this.writes.push([...data]);
    const result = this.results.shift() ?? 1;
    const reply = this.wahoo ? view(0x01, data[0], result, 0) : view(0x80, data[0], result);
    queueMicrotask(() => this.emit(reply));
  }
}

function fakeDevice(services: number[], wahoo = false) {
  const chars = new Map<number | string, FakeCharacteristic>();
  const characteristic = (id: number | string) => {
    if (!chars.has(id)) chars.set(id, Object.assign(new FakeCharacteristic(), { wahoo: id === WAHOO_CONTROL }));
    return chars.get(id)!;
  };
  const device = Object.assign(new EventTarget(), {
    name: 'KICKR TEST',
    failConnects: 0,
    gatt: {
      async connect() {
        if (device.failConnects > 0) {
          device.failConnects--;
          throw new DOMException('nope', 'NetworkError');
        }
        return {
          async getPrimaryService(id: number) {
            if (!services.includes(id)) throw new DOMException('missing', 'NotFoundError');
            return {
              getCharacteristic: async (c: number | string) => {
                if (c === WAHOO_CONTROL && !(wahoo && id === CPS_SERVICE)) {
                  throw new DOMException('missing', 'NotFoundError');
                }
                return characteristic(c);
              },
            };
          },
        };
      },
      disconnect() {},
    },
  });
  return { device, characteristic };
}

const asDevice = (d: unknown) => d as BluetoothDevice;
const flush = () => vi.advanceTimersByTimeAsync(10);

describe('BluetoothTrainer', () => {
  afterEach(() => vi.useRealTimers());

  it('requests control, writes ERG targets and reads data', async () => {
    const { device, characteristic } = fakeDevice([FTMS_SERVICE]);
    const trainer = new BluetoothTrainer(asDevice(device), { now: () => 1000 });
    await trainer.connect();
    const control = characteristic(0x2ad9);
    expect(trainer.canControl).toBe(true);
    expect(control.writes).toEqual([[0x00], [0x07]]);

    trainer.setTargetPower(200);
    await new Promise((r) => setTimeout(r, 10));
    expect(control.writes.at(-1)).toEqual([0x05, 200, 0]);

    characteristic(0x2ad2).emit(view(...le16(0x0044), ...le16(3000), ...le16(170), ...le16(199)));
    expect(trainer.read()).toEqual({ power: 199, cadence: 85, heartRate: null, wheelSpeed: expect.any(Number) });
  });

  it('takes control again when the trainer says it was lost', async () => {
    const { device, characteristic } = fakeDevice([FTMS_SERVICE]);
    const trainer = new BluetoothTrainer(asDevice(device));
    await trainer.connect();
    const control = characteristic(0x2ad9);
    control.writes.length = 0;
    control.results.push(5);
    trainer.setTargetPower(150);
    await new Promise((r) => setTimeout(r, 10));
    expect(control.writes).toEqual([[0x05, 150, 0], [0x00], [0x05, 150, 0]]);
  });

  it('says what became of each command', async () => {
    const { device, characteristic } = fakeDevice([FTMS_SERVICE]);
    const trainer = new BluetoothTrainer(asDevice(device), { delays: [] });
    await trainer.connect();
    const control = characteristic(0x2ad9);
    expect(await trainer.setTargetPower(200)).toBe('applied');
    control.results.push(4, 4, 4);
    expect(await trainer.setTargetPower(100)).toBe('failed');
    control.results.push(2);
    const writes = control.writes.length;
    expect(await trainer.setSimulation(0, 0.004)).toBe('unsupported');
    expect(control.writes).toHaveLength(writes + 1);
    const first = trainer.setTargetPower(150);
    const second = trainer.setTargetPower(160);
    const third = trainer.setTargetPower(170);
    expect(await Promise.all([first, second, third])).toEqual(['applied', 'superseded', 'applied']);
    trainer.disconnect();
    expect(await trainer.setTargetPower(200)).toBe('failed');
  });

  it('does not wait for ever on a write that never returns', async () => {
    vi.useFakeTimers();
    const { device, characteristic } = fakeDevice([FTMS_SERVICE]);
    const trainer = new BluetoothTrainer(asDevice(device), { delays: [] });
    const connected = trainer.connect();
    await vi.runAllTimersAsync();
    await connected;
    characteristic(0x2ad9).writeValueWithResponse = () => new Promise<void>(() => {});
    const outcome = trainer.setTargetPower(200);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await outcome).toBe('failed');
  });

  it('falls back to Cycling Power without ERG', async () => {
    const { device, characteristic } = fakeDevice([CPS_SERVICE]);
    const trainer = new BluetoothTrainer(asDevice(device), { now: () => 0 });
    await trainer.connect();
    expect(trainer.kind).toBe('cps');
    expect(trainer.canControl).toBe(false);
    characteristic(0x2a63).emit(view(...le16(0), ...le16(180)));
    expect(trainer.read().power).toBe(180);
  });

  it('uses Cycling Power when an FTMS trainer sends no bike data', async () => {
    const { device, characteristic } = fakeDevice([FTMS_SERVICE, CPS_SERVICE]);
    let time = 0;
    const trainer = new BluetoothTrainer(asDevice(device), { now: () => time });
    await trainer.connect();
    characteristic(0x2a63).emit(view(...le16(0), ...le16(180)));
    expect(trainer.read().power).toBe(180);
    expect(trainer.diagnostics()).toContain('FTMS data: 0 packets');
    expect(trainer.diagnostics()).toContain('Cycling Power data: 1 packets, last 00 00 b4 00');

    // FTMS wins while it is fresh, Cycling Power takes over when it stops.
    characteristic(0x2ad2).emit(view(...le16(0x0041), ...le16(200)));
    characteristic(0x2a63).emit(view(...le16(0), ...le16(190)));
    expect(trainer.read().power).toBe(200);
    time = 4000;
    characteristic(0x2a63).emit(view(...le16(0), ...le16(190)));
    expect(trainer.read().power).toBe(190);
  });

  it('controls a KICKR without FTMS through Wahoo control', async () => {
    const { device, characteristic } = fakeDevice([CPS_SERVICE], true);
    const trainer = new BluetoothTrainer(asDevice(device));
    await trainer.connect();
    const control = characteristic(WAHOO_CONTROL);
    expect(trainer.canControl).toBe(true);
    expect(control.writes).toEqual([[0x20, 0xee, 0xfc]]);
    expect(trainer.diagnostics()).toContain('ERG control: yes (vendor protocol)');

    control.writes.length = 0;
    trainer.setTargetPower(200);
    await new Promise((r) => setTimeout(r, 10));
    trainer.setSimulation(0, 0.004, 83);
    await new Promise((r) => setTimeout(r, 10));
    expect(control.writes.map((w) => w[0])).toEqual([0x42, 0x43, 0x46]);
    expect(control.writes[0]).toEqual([0x42, 200, 0]);
  });

  it('prefers FTMS control when the trainer has both', async () => {
    const { device, characteristic } = fakeDevice([FTMS_SERVICE, CPS_SERVICE], true);
    const trainer = new BluetoothTrainer(asDevice(device));
    await trainer.connect();
    expect(trainer.diagnostics()).toContain('ERG control: yes (FTMS)');
    expect(characteristic(WAHOO_CONTROL).writes).toEqual([]);
  });

  it('reconnects after a dropped link', async () => {
    vi.useFakeTimers();
    const { device } = fakeDevice([FTMS_SERVICE]);
    const trainer = new BluetoothTrainer(asDevice(device), { delays: [100, 100] });
    const states: string[] = [];
    trainer.onStatus = (e) => states.push(e.state);
    const connected = trainer.connect();
    await flush();
    await connected;

    device.failConnects = 1;
    device.dispatchEvent(new Event('gattserverdisconnected'));
    await vi.advanceTimersByTimeAsync(500);
    expect(states).toEqual(['connecting', 'connected', 'reconnecting', 'connected']);
  });

  it('gives up after the last retry', async () => {
    vi.useFakeTimers();
    const { device } = fakeDevice([FTMS_SERVICE]);
    const trainer = new BluetoothTrainer(asDevice(device), { delays: [100] });
    const connected = trainer.connect();
    await flush();
    await connected;
    device.failConnects = 5;
    device.dispatchEvent(new Event('gattserverdisconnected'));
    await vi.advanceTimersByTimeAsync(500);
    expect(trainer.state).toBe('disconnected');
  });
});
