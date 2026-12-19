import { createServerFn } from '@tanstack/react-start';
import {
  listCategoryEntries,
  listTagEntries,
  removeCategory,
  removeTag,
  reorderCategoryEntries,
  saveCategoryEntry,
  saveTagEntry,
} from '@/db/queries/taxonomy';
import { idOnlySchema, reorderCategoriesSchema, saveNamedSchema } from '@/schemas/catalog-schema';
import { appMiddleware } from '@/server/server-fn';

/** Every category in the author's order. */
export const listCategories = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .handler(() => listCategoryEntries());

/** Every tag, alphabetical. */
export const listTags = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .handler(() => listTagEntries());

/** The categories for the author's page; the same list, behind the author check. */
export const listCategoriesForAuthor = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .handler(() => listCategoryEntries());

export const saveCategory = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(saveNamedSchema)
  .handler(({ data }) => saveCategoryEntry(data));

export const reorderCategories = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(reorderCategoriesSchema)
  .handler(({ data }) => reorderCategoryEntries(data.ids));

export const deleteCategory = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(({ data }) => removeCategory(data.id));

export const saveTag = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(saveNamedSchema)
  .handler(({ data }) => saveTagEntry(data));

export const deleteTag = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(({ data }) => removeTag(data.id));
