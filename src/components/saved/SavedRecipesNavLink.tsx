import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { savedRecipesQuery } from './saved-queries';

/** „Merkliste (n)“ in the header navigation; the count shows once it is loaded. */
export function SavedRecipesNavLink({ className }: { className: string }) {
  const { data: cards } = useQuery(savedRecipesQuery);
  return (
    <Link
      to="/merkliste"
      className={className}
    >
      Merkliste{cards && ` (${cards.length})`}
    </Link>
  );
}
