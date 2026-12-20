import type { PageSlug } from '@/schemas/page-schema';
import type { RecipeSearch } from '@/schemas/recipe-search-schema';

/**
 * Centralized cache keys for TanStack Query. Every query and every
 * `useAppMutation({ invalidates })` takes its key from here.
 */
export const queryKeys = {
  session: ['session'],
  ingredients: {
    all: ['ingredients'],
    list: (search: { q: string; page: number }) => ['ingredients', 'list', search],
    detail: (id: string) => ['ingredients', 'detail', id],
    suggest: (q: string) => ['ingredients', 'suggest', q],
  },
  categories: ['categories'],
  recipes: {
    all: ['recipes'],
    forAuthor: ['recipes', 'author'],
    edit: (id: string) => ['recipes', 'edit', id],
    bySlug: (slug: string) => ['recipes', 'slug', slug],
    list: (input: { search: RecipeSearch; limit?: number }) => ['recipes', 'list', input],
  },
  tags: ['tags'],
  ratings: {
    byRecipe: (recipeId: string) => ['ratings', recipeId],
  },
  savedRecipes: ['saved-recipes'],
  memberRecipeState: (recipeId: string) => ['member-recipe-state', recipeId],
  shoppingList: ['shopping-list'],
  members: {
    all: ['members'],
    list: (search: { q: string; page: number }) => ['members', 'list', search],
  },
  pages: {
    all: ['pages'],
    bySlug: (slug: PageSlug) => ['pages', 'slug', slug],
    edit: (slug: PageSlug) => ['pages', 'edit', slug],
  },
} as const;
