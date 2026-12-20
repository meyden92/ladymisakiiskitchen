/**
 * Plain hrefs, not router links: the legal pages arrive with #13, and a typed
 * `<Link>` only compiles once its route exists.
 */
export const MAIN_NAV = [{ href: '/rezepte', label: 'Rezepte' }] as const;

export const FOOTER_NAV = [
  { href: '/ueber-mich', label: 'Über mich' },
  { href: '/impressum', label: 'Impressum' },
  { href: '/datenschutz', label: 'Datenschutz' },
] as const;
