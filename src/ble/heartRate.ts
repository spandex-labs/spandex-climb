/** Optional heart-rate strap (service 0x180D). */
import { GattLink } from './link';
import { parseHeartRate } from './parsers';
import type { LinkState, StatusEvent } from './types';

export class HeartRateSensor {
  onStatus: ((e: StatusEvent) => void) | null = null;
  private readonly link: GattLink;
  private value = 0;
  private at = 0;

  constructor(device: BluetoothDevice) {
    this.link = new GattLink(device, 'Heart rate strap', async (server) => {
      const service = await server.getPrimaryService('heart_rate');
      const measurement = await service.getCharacteristic('heart_rate_measurement');
      measurement.oncharacteristicvaluechanged = () => {
        this.value = parseHeartRate(measurement.value!);
        this.at = performance.now();
      };
      await measurement.startNotifications();
    });
    this.link.onStatus = (e) => this.onStatus?.(e);
  }

  static async request(): Promise<HeartRateSensor> {
    const device = await navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] });
    return new HeartRateSensor(device);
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

  read(): number | null {
    return this.value > 0 && performance.now() - this.at < 5000 ? this.value : null;
  }
}
