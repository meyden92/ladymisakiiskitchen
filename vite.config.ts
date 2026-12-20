import path from 'node:path';
import { tanstackStart } from '@tanstack/react-start/plugin/vite';
import viteReact from '@vitejs/plugin-react';
import { nitro } from 'nitro/vite';
import { defineConfig, type Plugin } from 'vite';

// Cascade layer order, duplicated from src/styles/globals.css. The first
// stylesheet the browser parses fixes the rank of every layer it names, and in
// dev (route-collected sheet) and chunked builds a component module can come
// before the entry stylesheet; without this the reset would outrank every
// module until hydration. Prepending the statement to each module makes the
// order the same whichever sheet loads first.
const CSS_LAYER_ORDER = '@layer reset, base, components, utilities;\n';

function cssLayerOrder(): Plugin {
  return {
    name: 'julskitchen:css-layer-order',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('.module.css')) return null;
      return { code: CSS_LAYER_ORDER + code, map: null };
    },
  };
}

// Native/node-only packages that must never be bundled into the client and stay
// external in the SSR server build. Without the client exclusion Vite
// pre-bundles a database driver for the client when something transitively
// imports `src/db/client`, which then crashes the browser at runtime.
const SERVER_ONLY_PACKAGES = ['pg', '@aws-sdk/client-s3', '@aws-sdk/lib-storage', 'sharp', 'nodemailer'];

export default defineConfig({
  plugins: [
    cssLayerOrder(),
    tanstackStart(),
    // `preset: 'bun'` emits a server bundle that boots on Bun's HTTP server.
    // The plugin starts the scheduler of the background tasks at boot.
    nitro({ preset: 'bun', plugins: ['./src/server/nitro/scheduler.ts'] }),
    viteReact(),
  ],
  // `better-auth` must be BUNDLED into the SSR server build via `ssr.noExternal`:
  // otherwise its React client resolves a separate external React instance
  // during SSR and the hook dispatcher is null. `resolve.dedupe` keeps a single
  // React instance for good measure.
  optimizeDeps: { exclude: [...SERVER_ONLY_PACKAGES, 'better-auth'] },
  ssr: { external: SERVER_ONLY_PACKAGES, noExternal: ['better-auth'] },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 3000,
    host: process.env.HOSTNAME ?? '0.0.0.0',
  },
});
