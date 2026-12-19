import { useEffect, useState } from 'react';

/**
 * False during SSR and the first client render. Before hydration a form is
 * submitted by the browser itself, as a GET that puts every field, the
 * password too, into the URL; submit buttons stay disabled until then.
 */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}
