/** What the desktop app keeps in the user-data folder: the Strava keys and the port. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readKeys as readKeyFile, writeKeys as writeKeyFile, type Keys } from '../server/keys.ts';

/** Fixed on purpose: saved rides belong to the address http://localhost:<port>. */
export const DEFAULT_PORT = 47800;

const read = (path: string): string => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
};

/** `config.json` may hold another port: {"port": 47801}. */
export function readPort(dir: string): number {
  try {
    const port = Number(JSON.parse(read(join(dir, 'config.json'))).port);
    if (Number.isInteger(port) && port >= 1024 && port <= 65535) return port;
  } catch {
    // No file, or not JSON: the default will do.
  }
  return DEFAULT_PORT;
}

const keyFile = (dir: string) => join(dir, '.env');

export const readKeys = (dir: string): Keys | null => readKeyFile(keyFile(dir));

export const writeKeys = (dir: string, clientId: unknown, clientSecret: unknown): string =>
  writeKeyFile(keyFile(dir), clientId, clientSecret);
