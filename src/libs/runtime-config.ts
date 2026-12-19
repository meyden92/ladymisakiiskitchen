/**
 * Deployment configuration resolved at RUNTIME rather than build time.
 *
 * Values read through `import.meta.env` are inlined by Vite, which would bake
 * one deployment's domains into the image. Everything here is read from the
 * process environment on the server and handed to the browser as a snapshot
 * the document injects during SSR.
 *
 * Imported by both server and browser code, so it must NOT import the
 * server-only `env` module.
 */

export interface RuntimeConfig {
  /** Public base URL of the media bucket. */
  cdnUrl: string;
  /** Public origin of the site itself, for canonical and sharing links. */
  siteUrl: string;
}

declare global {
  interface Window {
    __JULSKITCHEN_RUNTIME_CONFIG__?: RuntimeConfig;
  }
}

// Reached through globalThis rather than the bare `process` global: this module
// is bundled for the browser too, where `process` neither exists nor is typed.
function readFromProcessEnv(): RuntimeConfig {
  // `as`: `process` is not in the DOM lib this module is typed against.
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return { cdnUrl: env?.CDN_URL ?? '', siteUrl: env?.BETTER_AUTH_URL ?? '' };
}

export function getRuntimeConfig(): RuntimeConfig {
  if (typeof window === 'undefined') return readFromProcessEnv();
  return window.__JULSKITCHEN_RUNTIME_CONFIG__ ?? { cdnUrl: '', siteUrl: '' };
}

/**
 * Inline script that publishes the snapshot before any bundle executes.
 * `<` is escaped so a hostile value cannot terminate the script element.
 */
export function runtimeConfigScript(config: RuntimeConfig): string {
  return `window.__JULSKITCHEN_RUNTIME_CONFIG__=${JSON.stringify(config).replace(/</g, '\\u003c')};`;
}
