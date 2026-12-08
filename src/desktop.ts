/** What the desktop app offers the page. Absent in a normal browser. */
export interface FoundDevice {
  id: string;
  name: string;
}

export interface Desktop {
  /** The secret itself is never given to the page. */
  strava(): Promise<{ clientId: string; configured: boolean } | null>;
  /** Resolves to a message if the keys were refused, else ''. */
  saveStrava(clientId: string, clientSecret: string): Promise<string>;
  onDevices(listener: (devices: FoundDevice[]) => void): void;
  /** '' cancels. */
  chooseDevice(id: string): void;
}

export const desktop = (): Desktop | undefined => (globalThis as { desktop?: Desktop }).desktop;
