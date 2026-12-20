import { createFileRoute } from '@tanstack/react-router';
import { env } from '@/libs/env';

/** Areas of members and the author, and the API: nothing a search engine should list. */
const DISALLOWED = ['/verwaltung', '/konto', '/merkliste', '/einkaufsliste', '/api'];

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: () => {
        const body = [
          'User-agent: *',
          ...DISALLOWED.map((path) => `Disallow: ${path}`),
          '',
          `Sitemap: ${new URL('/sitemap.xml', env.BETTER_AUTH_URL).toString()}`,
          '',
        ].join('\n');
        return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      },
    },
  },
});
