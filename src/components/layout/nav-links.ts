export const FOOTER_NAV = [
  { to: '/ueber-mich', label: 'Über mich' },
  { to: '/impressum', label: 'Impressum' },
  { to: '/datenschutz', label: 'Datenschutz' },
] as const;

// Placeholder addresses until the real channel URLs are known (#25).
export const SOCIAL_LINKS = [
  { platform: 'instagram', label: 'Instagram', href: 'https://www.instagram.com/' },
  { platform: 'youtube', label: 'YouTube', href: 'https://www.youtube.com/' },
  { platform: 'pinterest', label: 'Pinterest', href: 'https://www.pinterest.com/' },
] as const;
