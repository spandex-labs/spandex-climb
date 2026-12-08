import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { strava } from './server/vitePlugin.ts';
import { PAGES_BASE } from './src/config.ts';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
// Fixed, because the Strava redirect address in .env names the port.
const address = { host: 'localhost', port: 5173, strictPort: true };

export default defineConfig(({ mode }) => ({
  // `npm run build:pages` is the static web version; everything else is served from the root.
  base: mode === 'pages' ? PAGES_BASE : '/',
  // Never put STRAVA_ values in `define` or give them a VITE_ prefix: that ships them to the browser.
  plugins: [strava(ROOT)],
  server: address,
  preview: address,
}));
