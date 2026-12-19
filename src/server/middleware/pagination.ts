import { createMiddleware } from '@tanstack/react-start';

export type PaginationInput = {
  page: number;
  limit: number;
};

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function parse(url: URL): PaginationInput {
  const rawPage = url.searchParams.get('page');
  const rawLimit = url.searchParams.get('limit');

  const page = rawPage ? Math.max(1, Number.parseInt(rawPage, 10) || 1) : 1;
  const limit = rawLimit ? Math.min(MAX_LIMIT, Math.max(1, Number.parseInt(rawLimit, 10) || DEFAULT_LIMIT)) : DEFAULT_LIMIT;

  return { page, limit };
}

export const paginatedMiddleware = createMiddleware({ type: 'function' }).server(async ({ next }) => {
  const { getRequest } = await import('@tanstack/react-start/server');
  const pagination = parse(new URL(getRequest().url));
  return next({ context: { pagination } });
});
