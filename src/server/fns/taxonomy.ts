import { createServerFn } from '@tanstack/react-start';
import {
  listCategoryEntries,
  listTagEntries,
  removeCategory,
  removeTag,
  reorderCategoryEntries,
  replaceCategoryImage,
  saveCategoryEntry,
  saveTagEntry,
} from '@/db/queries/taxonomy';
import { reorderCategoriesSchema, saveNamedSchema } from '@/schemas/catalog-schema';
import { idOnlySchema } from '@/schemas/id-schema';
import { appMiddleware } from '@/server/server-fn';

/** Every category in the author's order. */
export const listCategories = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .handler(() => listCategoryEntries());

/** Every tag, alphabetical. */
export const listTags = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .handler(() => listTagEntries());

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

/** Removes the category's Kategoriebild; uploading one goes through `/api/upload/category-image`. */
export const removeCategoryImage = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(({ data }) => replaceCategoryImage(data.id, null));

export const saveTag = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(saveNamedSchema)
  .handler(({ data }) => saveTagEntry(data));

export const deleteTag = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(({ data }) => removeTag(data.id));
