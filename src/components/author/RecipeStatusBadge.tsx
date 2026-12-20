import type { RecipeStatus } from '@/libs/recipe';
import styles from './RecipeStatusBadge.module.css';

const LABELS = { draft: 'Entwurf', published: 'Veröffentlicht' } as const satisfies Record<RecipeStatus, string>;

export function RecipeStatusBadge({ status }: { status: RecipeStatus }) {
  return (
    <span
      className={styles.root}
      data-status={status}
    >
      {LABELS[status]}
    </span>
  );
}
