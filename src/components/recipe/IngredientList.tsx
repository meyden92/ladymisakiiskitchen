import type { RecipeView } from '@/db/queries/recipes';
import { scaleQuantity } from '@/libs/kitchen';
import { ingredientLineParts, TO_TASTE } from '@/libs/recipe';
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
        {group.lines.map((line) => {
          const { amount, name } = ingredientLineParts({ ...line, quantity: scaleQuantity(line.quantity, baseServings, servings) });
          return (
            <li key={line.id}>
              {amount && (
                <>
                  <span className={styles.quantity}>{amount}</span>{' '}
                </>
              )}
              <span>{name}</span>
              {!amount && <span className={styles.toTaste}> {TO_TASTE}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  ));
}
