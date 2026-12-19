import { createFileRoute } from '@tanstack/react-router';

// Placeholder start page of the author's area; the recipe tickets fill it.
export const Route = createFileRoute('/_author/verwaltung/')({
  head: () => ({ meta: [{ title: 'Verwaltung | JulsKitchen' }] }),
  component: AuthorHomePage,
});

function AuthorHomePage() {
  return <h1>Verwaltung</h1>;
}
