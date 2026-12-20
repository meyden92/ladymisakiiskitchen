/**
 * Schema barrel: the single object handed to drizzle-kit and to better-auth's
 * adapter.
 *
 * biome-ignore-all lint/performance/noBarrelFile: both take the schema as one
 * object, so every table has to be reachable from a single import.
 */
export * from './auth';
export * from './catalog';
export * from './images';
export * from './pages';
export * from './recipes';
export * from './shopping-list';
