import { type QueryClient, queryOptions } from '@tanstack/react-query';
import { notFound } from '@tanstack/react-router';
import { queryKeys } from '@/libs/query-keys';
import type { PageSlug } from '@/schemas/page-schema';
import { getPage } from '@/server/fns/pages';

export const pageQuery = (slug: PageSlug) =>
  queryOptions({ queryKey: queryKeys.pages.bySlug(slug), queryFn: () => getPage({ data: { slug } }) });

/** The loader of a public page's route; 404 before the first `db:seed` created the page. */
export async function loadPage(queryClient: QueryClient, slug: PageSlug): Promise<{ title: string }> {
  const page = await queryClient.ensureQueryData(pageQuery(slug));
  if (!page) throw notFound();
  return { title: page.title };
}
