/** Builds the desktop app's own two files into dist-electron/. The page is built by vite.config.ts. */
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  publicDir: false,
  build: {
    ssr: true,
    target: 'node22',
    outDir: 'dist-electron',
    // Two runs, one file each: the sandboxed preload cannot load shared chunks.
    emptyOutDir: mode === 'main',
    rollupOptions: {
      input: `electron/${mode}.ts`,
      external: ['electron', /^node:/],
      output: { format: 'cjs', entryFileNames: '[name].cjs' },
    },
  },
}));
