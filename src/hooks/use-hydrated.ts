import { useEffect, useState } from 'react';

/** False during SSR and the first client render; controls that need React stay disabled until then. */
export function useHydrated(): boolean {
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated;
}
