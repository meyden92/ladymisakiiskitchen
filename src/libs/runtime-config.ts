import { createIsomorphicFn } from '@tanstack/react-start';
import { env } from './env';

/**
 * Deployment configuration resolved at RUNTIME rather than build time.
 *
 * Values read through `import.meta.env` are inlined by Vite, which would bake
 * one deployment's domains into the image. The server reads them from `env`;
 * the browser gets them as a snapshot the document injects during SSR.
 */

export interface RuntimeConfig {
  /** Public base URL of the media bucket. */
  cdnUrl: string;
  /** Public base URL of the site, for absolute links in meta tags. */
  siteUrl: string;
}

declare global {
  interface Window {
    __JULSKITCHEN_RUNTIME_CONFIG__?: RuntimeConfig;
  }
}

/** The Start compiler drops the server branch, and with it the `env` import, from the browser bundle. */
export const getRuntimeConfig = createIsomorphicFn()
  .server((): RuntimeConfig => ({ cdnUrl: env.CDN_URL, siteUrl: env.BETTER_AUTH_URL }))
  .client((): RuntimeConfig => {
    const config = window.__JULSKITCHEN_RUNTIME_CONFIG__;
    if (!config) throw new Error('Runtime config snapshot missing: the root document injects it before any bundle runs.');
    return config;
  });

/**
 * Inline script that publishes the snapshot before any bundle executes.
 * `<` is escaped so a hostile value cannot terminate the script element.
 */
export function runtimeConfigScript(config: RuntimeConfig): string {
  return `window.__JULSKITCHEN_RUNTIME_CONFIG__=${JSON.stringify(config).replace(/</g, '\\u003c')};`;
}
