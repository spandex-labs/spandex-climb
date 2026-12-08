/** Turns Web Bluetooth failures into advice a rider can act on. */
export function describeBluetoothError(e: unknown): string {
  const name = e instanceof Error ? e.name : '';
  const message = e instanceof Error ? e.message : String(e);
  if (name === 'NotFoundError') {
    if (/adapter/i.test(message)) return 'Bluetooth is off or missing. Turn it on and try again.';
    return 'No device was chosen. Wake the trainer by pedalling, then pair again.';
  }
  if (name === 'SecurityError') return 'The browser blocked Bluetooth. Press the button again and check the site permissions.';
  if (name === 'NotAllowedError') {
    return 'Bluetooth permission was denied. Allow it for the browser in your system privacy settings.';
  }
  if (name === 'NetworkError') {
    return 'The connection failed. Close other apps that may hold the trainer (another training app, perhaps) and retry.';
  }
  if (name === 'NotSupportedError') return 'This device has no supported service (FTMS, Cycling Power or Heart Rate).';
  return `Bluetooth error: ${message}`;
}

/** Null when Web Bluetooth can be used, otherwise the reason it cannot. */
export async function bluetoothProblem(): Promise<string | null> {
  if (!('bluetooth' in navigator)) {
    return 'This browser cannot connect to a trainer. Use Chrome or Edge (Safari and Firefox have no Web Bluetooth).';
  }
  try {
    if (!(await navigator.bluetooth.getAvailability())) return 'No Bluetooth adapter found, or Bluetooth is off.';
  } catch {
    // Availability is unknown; let pairing report the real error.
  }
  return null;
}
