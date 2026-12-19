/**
 * Plain hrefs, not router links: the target routes arrive with later tickets
 * (#10 for /rezepte, #13 for the legal pages), and a typed `<Link>` only
 * compiles once its route exists.
 */
export const MAIN_NAV = [{ href: '/rezepte', label: 'Rezepte' }] as const;

export const FOOTER_NAV = [
  { href: '/ueber-mich', label: 'Über mich' },
  { href: '/impressum', label: 'Impressum' },
  { href: '/datenschutz', label: 'Datenschutz' },
] as const;
