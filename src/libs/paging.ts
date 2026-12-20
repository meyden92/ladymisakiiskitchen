/** A page of a list paged by `pageSize`. */
export type PageWindow = { page: number; pageCount: number; offset: number };

/** The page to show of `total` items: a page past the last answers the last, and there is always a page 1. */
export function pageWindow(requested: number, total: number, pageSize: number): PageWindow {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, requested), pageCount);
  return { page, pageCount, offset: (page - 1) * pageSize };
}
