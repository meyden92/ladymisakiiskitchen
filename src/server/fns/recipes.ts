import { createServerFn } from '@tanstack/react-start';
import { getRequestHeaders } from '@tanstack/react-start/server';
import { z } from 'zod';
import { insertIngredient } from '@/db/queries/ingredients';
import * as recipes from '@/db/queries/recipes';
import { getOptionalUser } from '@/libs/auth/guards';
import { env } from '@/libs/env';
import { UserFacingError } from '@/libs/errors';
import { recipeJsonLd, recipeJsonLdExtras } from '@/libs/recipe-json-ld';
import { idOnlySchema } from '@/schemas/catalog-schema';
import { createIngredientInlineSchema, recipeInputSchema } from '@/schemas/recipe-schema';
import { appMiddleware } from '@/server/server-fn';

/** The home page's newest published recipes. */
export const listNewestRecipes = createServerFn({ method: 'GET' })
  .middleware(appMiddleware({ auth: 'none' }))
  .validator(z.object({ limit: z.number().int().min(1).max(48) }))
  .handler(({ data }) => recipes.listPublishedRecipeCards({ limit: data.limit, offset: 0 }));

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
