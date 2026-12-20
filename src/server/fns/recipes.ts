import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { z } from 'zod';
import { insertIngredient } from '@/db/queries/ingredients';
import { resolveRecipeSearch, searchRecipes } from '@/db/queries/recipe-search';
import * as recipes from '@/db/queries/recipes';
import { getOptionalUser } from '@/libs/auth/guards';
import { env } from '@/libs/env';
import { UserFacingError } from '@/libs/errors';
import { recipeJsonLd, recipeJsonLdExtras } from '@/libs/recipe-json-ld';
import { idOnlySchema } from '@/schemas/catalog-schema';
import { createIngredientInlineSchema, recipeInputSchema } from '@/schemas/recipe-schema';
import {
  conflictingIngredientIds,
  INGREDIENT_CONFLICT_MESSAGE,
  RECIPES_PAGE_SIZE,
  recipeSearchSchema,
} from '@/schemas/recipe-search-schema';
import { appMiddleware } from '@/server/server-fn';

const listRecipesSchema = z.object({
  search: recipeSearchSchema,
  /** Recipes per page; the home page shows fewer. */
  limit: z.number().int().min(1).max(RECIPES_PAGE_SIZE).optional(),
});

/**
 * Published recipes for the home page and `/rezepte`: one page of matches and
 * their count, or the German message why the search cannot have any. Both name
 * what of the search was ignored because it names nothing that exists (or a
 * page past the last), and the chosen ingredients for the chips.
 */
export const listRecipes = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .validator(listRecipesSchema)
  .handler(async ({ data }) => {
    const limit = data.limit ?? RECIPES_PAGE_SIZE;
    const { search, ignored, ingredients } = await resolveRecipeSearch(data.search);
    if (conflictingIngredientIds(search).length > 0) {
      return { status: 'conflict' as const, message: INGREDIENT_CONFLICT_MESSAGE, ignored, ingredients };
    }
    const { items, total, page } = await searchRecipes(search, { limit });
    if (page !== (search.seite ?? 1)) ignored.push('seite');
    return { status: 'ok' as const, items, total, page, pageCount: Math.max(1, Math.ceil(total / limit)), ignored, ingredients };
  });

/** A recipe page's content, JSON-LD and canonical URL; drafts only for the author, everyone else gets null (the page answers 404). */
export const getRecipeBySlug = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .validator(z.object({ slug: z.string().min(1).max(200) }))
  .handler(async ({ data }) => {
    const user = await getOptionalUser(getRequestHeaders());
    const recipe = await recipes.getRecipeView({ slug: data.slug, includeDrafts: user?.role === 'author' });
    if (!recipe) return null;
    return {
      recipe,
      jsonLd: recipeJsonLd(recipe, await recipeJsonLdExtras(recipe)),
      url: new URL(`/rezepte/${recipe.slug}`, env.BETTER_AUTH_URL).toString(),
    };
  });

/** Every recipe for the author's list. */
export const listRecipesForAuthor = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .handler(() => recipes.listRecipesForAuthor());

/** Everything the editor shows of a stored recipe. */
export const getRecipeForEdit = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(async ({ data }) => {
    const view = await recipes.getRecipeViewById(data.id);
    if (!view) throw new UserFacingError('Dieses Rezept gibt es nicht mehr.', 404);
    return view;
  });

/** Stores the whole recipe; answers its id and the slug it got. */
export const saveRecipe = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(recipeInputSchema)
  .handler(({ data }) => recipes.saveRecipe(data));

export const publishRecipe = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(({ data }) => recipes.publishRecipe(data.id));

export const unpublishRecipe = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(({ data }) => recipes.unpublishRecipe(data.id));

export const deleteRecipe = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(idOnlySchema)
  .handler(({ data }) => recipes.deleteRecipe(data.id));

/** A new catalogue ingredient typed in the editor: name and aisle only, the rest is filled in on the Zutaten page. */
export const createIngredientInline = createServerFn({ method: 'POST' })
  .middleware(appMiddleware({ auth: 'author' }))
  .validator(createIngredientInlineSchema)
  .handler(({ data }) => insertIngredient(data));
