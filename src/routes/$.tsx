import { createFileRoute, notFound } from '@tanstack/react-router';
import { NotFoundPage } from '@/components/layout/NotFoundPage';

// The catch-all throws notFound() instead of rendering the page as its component,
// so the server answers 404 rather than 200 for a URL no route matches.
export const Route = createFileRoute('/$')({
  loader: () => {
    throw notFound();
  },
  head: () => ({ meta: [{ title: 'Seite nicht gefunden | JulsKitchen' }] }),
  notFoundComponent: NotFoundPage,
});
