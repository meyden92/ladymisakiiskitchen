import { useQuery } from '@tanstack/react-query';
import { Link, useRouteContext, useRouterState } from '@tanstack/react-router';
import { ChevronDownIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { categoriesQuery } from '@/components/recipe/recipe-queries';
import { SavedRecipesNavLink } from '@/components/saved/SavedRecipesNavLink';
import styles from './SiteNav.module.css';
import { SocialLinks } from './SocialLinks';

/**
 * The main navigation as a column: „Rezepte“ folds out to every Kategorie, members also get
 * Merkliste and Einkaufsliste; the links to the social channels follow the list. The left sidebar
 * on the desktop and the menu sheet on a phone both render it.
 */
function SiteNav() {
  const { session } = useRouteContext({ from: '__root__' });
  const onRecipes = useRouterState({ select: (state) => state.location.pathname.startsWith('/rezepte') });
  const [recipesOpen, setRecipesOpen] = useState(onRecipes);
  const { data: categories } = useQuery(categoriesQuery);
  const listId = useId();

  return (
    <nav aria-label="Hauptnavigation">
      <ul className={styles.list}>
        <li>
          <button
            type="button"
            className={styles.item}
            aria-expanded={recipesOpen}
            aria-controls={recipesOpen ? listId : undefined}
            onClick={() => setRecipesOpen((open) => !open)}
          >
            Rezepte
            <ChevronDownIcon
              aria-hidden
              className={styles.chevron}
            />
          </button>
          {recipesOpen && (
            <ul
              id={listId}
              className={styles.sublist}
            >
              <li>
                <Link
                  to="/rezepte"
                  activeOptions={{ exact: true }}
                  className={styles.item}
                >
                  Alle Rezepte
                </Link>
              </li>
              {categories?.map((category) => (
                <li key={category.slug}>
                  <Link
                    to="/rezepte"
                    search={{ kategorie: category.slug }}
                    className={styles.item}
                  >
                    {category.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </li>
        {session && (
          <>
            <li>
              <SavedRecipesNavLink className={styles.item} />
            </li>
            <li>
              <Link
                to="/einkaufsliste"
                className={styles.item}
              >
                Einkaufsliste
              </Link>
            </li>
          </>
        )}
      </ul>
      <div className={styles.social}>
        <SocialLinks />
      </div>
    </nav>
  );
}

export { SiteNav };
