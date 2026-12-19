import { createServerFn } from '@tanstack/react-start';
import {
  getIngredientFacts,
  INGREDIENTS_PAGE_SIZE,
  insertIngredient,
  listIngredientsPage,
  mergeIngredientRecords,
  removeIngredient,
  searchIngredients,
  updateIngredientDetails,
} from '@/db/queries/ingredients';
import { UserFacingError } from '@/libs/errors';
import {
  idOnlySchema,
  ingredientInputSchema,
  listIngredientsSchema,
  mergeIngredientsSchema,
  suggestIngredientsSchema,
  updateIngredientSchema,
} from '@/schemas/catalog-schema';
import { appMiddleware } from '@/server/server-fn';

/** The autocomplete: at most 10 catalogue matches, names starting with `q` first. */
export const suggestIngredients = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .validator(suggestIngredientsSchema)
  .handler(({ data }) => searchIngredients(data.q));

/** One page of the catalogue with recipe usage, for the author's table. */
export const listIngredients = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(listIngredientsSchema)
  .handler(async ({ data }) => {
    const { rows, total } = await listIngredientsPage(data);
    return { rows, total, pageCount: Math.max(1, Math.ceil(total / INGREDIENTS_PAGE_SIZE)) };
  });

/** Everything the edit dialog shows. */
export const getIngredient = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(async ({ data }) => {
    const facts = (await getIngredientFacts([data.id])).get(data.id);
    if (!facts) throw new UserFacingError('Diese Zutat gibt es nicht mehr.', 404);
    return facts;
  });

export const createIngredient = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(ingredientInputSchema)
  .handler(({ data }) => insertIngredient(data));

export const updateIngredient = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(updateIngredientSchema)
  .handler(({ data: { id, ...input } }) => updateIngredientDetails(id, input));

export const mergeIngredients = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(mergeIngredientsSchema)
  .handler(({ data }) => mergeIngredientRecords(data.keepId, data.removeId));

export const deleteIngredient = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(({ data }) => removeIngredient(data.id));
