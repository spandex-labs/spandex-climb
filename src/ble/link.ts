/** One GATT connection with automatic reconnect. */
import type { LinkState, StatusEvent } from './types';

export const RECONNECT_DELAYS = [1000, 2000, 4000, 8000, 8000, 10000, 10000, 10000];
const CONNECT_TIMEOUT = 15000;

export class GattLink {
  state: LinkState = 'disconnected';
  onStatus: ((e: StatusEvent) => void) | null = null;
  /** Bumped on every connect/disconnect so stale reconnect loops stop. */
  private generation = 0;
  private listening = false;
  private readonly device: BluetoothDevice;
  private readonly label: string;
  private readonly setup: (server: BluetoothRemoteGATTServer) => Promise<void>;
  private readonly delays: number[];

  constructor(
    device: BluetoothDevice,
    label: string,
    setup: (server: BluetoothRemoteGATTServer) => Promise<void>,
    delays = RECONNECT_DELAYS,
  ) {
    this.device = device;
    this.label = label;
    this.setup = setup;
    this.delays = delays;
  }

  get name(): string {
    return this.device.name || this.label;
  }

  async connect(): Promise<void> {
    const generation = ++this.generation;
    if (!this.listening) {
      this.device.addEventListener('gattserverdisconnected', () => void this.lost());
      this.listening = true;
    }
    this.emit('connecting', `Connecting to ${this.name}...`);
    try {
      await this.open(generation);
    } catch (e) {
      if (generation === this.generation) {
        this.device.gatt?.disconnect();
        this.emit('disconnected', `Could not connect to ${this.name}`);
      }
      throw e;
    }
  }

  disconnect(): void {
    this.generation++;
    const was = this.state;
    this.state = 'disconnected';
    this.device.gatt?.disconnect();
    if (was !== 'disconnected') this.emit('disconnected', `${this.name} disconnected`);
  }

  private async open(generation: number): Promise<void> {
    const gatt = this.device.gatt;
    if (!gatt) throw new Error('This device does not offer a GATT connection');
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new DOMException('Connection timed out', 'NetworkError')), CONNECT_TIMEOUT);
    });
    try {
      const server = await Promise.race([gatt.connect(), timeout]);
      await Promise.race([this.setup(server), timeout]);
    } finally {
      clearTimeout(timer);
    }
    if (generation !== this.generation) {
      if (this.state === 'disconnected') gatt.disconnect();
      return;
    }
    this.emit('connected', `${this.name} connected`);
  }

  private async lost(): Promise<void> {
    if (this.state !== 'connected') return;
    const generation = ++this.generation;
    this.emit('reconnecting', `Lost ${this.name}. Reconnecting...`);
    for (const delay of this.delays) {
      await new Promise((r) => setTimeout(r, delay));
      if (generation !== this.generation) return;
      try {
        await this.open(generation);
        return;
      } catch {
        // Try again after the next delay.
      }
    }
    if (generation === this.generation) {
      this.emit('disconnected', `${this.name} is gone. Wake it up and press RECONNECT.`);
    }
  }

  private emit(state: LinkState, message: string): void {
    this.state = state;
    this.onStatus?.({ state, message });
  }
}
