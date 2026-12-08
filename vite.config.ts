import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { strava } from './server/vitePlugin.ts';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
// Fixed, because the Strava redirect address in .env names the port.
const address = { host: 'localhost', port: 5173, strictPort: true };

export default defineConfig({
  // Served from the root unless BASE_PATH says otherwise; the Pages workflow sets it.
  base: process.env.BASE_PATH || '/',
  // Never put STRAVA_ values in `define` or give them a VITE_ prefix: that ships them to the browser.
  plugins: [strava(ROOT)],
  server: address,
  preview: address,
});
