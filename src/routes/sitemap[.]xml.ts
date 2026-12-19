import { createFileRoute } from '@tanstack/react-router';
import { listPublishedRecipeSlugs } from '@/db/queries/recipes';
import { env } from '@/libs/env';

/** Public pages without a recipe; `/ueber-mich`, `/impressum` and `/datenschutz` are listed ahead of their routes. */
const STATIC_PATHS = ['/', '/rezepte', '/ueber-mich', '/impressum', '/datenschutz'];

function urlEntry(path: string, lastmod?: Date): string {
  const loc = new URL(path, env.BETTER_AUTH_URL).toString();
  return `  <url><loc>${loc}</loc>${lastmod ? `<lastmod>${lastmod.toISOString()}</lastmod>` : ''}</url>`;
}

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => {
        const recipes = await listPublishedRecipeSlugs();
        // Slugs are lowercase letters, digits and dashes, so nothing in a <loc> needs XML escaping.
        const entries = [
          ...STATIC_PATHS.map((path) => urlEntry(path)),
          ...recipes.map((recipe) => urlEntry(`/rezepte/${recipe.slug}`, recipe.updatedAt)),
        ];
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;
        return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
      },
    },
  },
});
