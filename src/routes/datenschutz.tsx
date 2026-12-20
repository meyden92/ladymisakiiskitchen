import { createFileRoute } from '@tanstack/react-router';
import { NotFoundPage } from '@/components/layout/NotFoundPage';
import { PublicPage } from '@/components/pages/PageView';
import { loadPage } from '@/components/pages/page-queries';

export const Route = createFileRoute('/datenschutz')({
  loader: ({ context }) => loadPage(context.queryClient, 'datenschutz'),
  head: ({ loaderData }) => ({ meta: [{ title: `${loaderData?.title ?? 'Seite nicht gefunden'} | JulsKitchen` }] }),
  notFoundComponent: NotFoundPage,
  component: () => <PublicPage slug="datenschutz" />,
});
