import type { RecipeView } from '@/db/queries/recipes';
import { formatQuantity, scaleQuantity } from '@/libs/kitchen';
import styles from './IngredientList.module.css';

/** The recipe ingredients by group, their quantities scaled from `baseServings` to `servings`. */
export function IngredientList({
  groups,
  baseServings,
  servings,
}: {
  groups: RecipeView['groups'];
  baseServings: number;
  servings: number;
}) {
  return groups.map((group) => (
    <div key={group.id}>
      {group.name && <h3 className={styles.groupName}>{group.name}</h3>}
      <ul className={styles.lines}>
        {group.lines.map((line) => (
          <li key={line.id}>
            {line.quantity && (
              <>
                <span className={styles.quantity}>{formatQuantity(scaleQuantity(line.quantity, baseServings, servings))}</span>{' '}
              </>
            )}
            <span>
              {line.ingredient.name}
              {line.note && `, ${line.note}`}
            </span>
            {!line.quantity && <span className={styles.toTaste}> nach Geschmack</span>}
          </li>
        ))}
      </ul>
    </div>
  ));
}
