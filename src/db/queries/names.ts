import { and, eq, ne, sql } from 'drizzle-orm';
import { UserFacingError } from '@/libs/errors';
import type { Db, Tx } from '../client';
import type { category, ingredient, tag } from '../schema';

type NamedTable = typeof ingredient | typeof category | typeof tag;

/** Refuses `name` when another row of `table` (not `exceptId`) has it in any case; `label` names the kind, e.g. „Die Zutat“. */
export async function assertNameFree(
  table: NamedTable,
  name: string,
  exceptId: string | undefined,
  handle: Db | Tx,
  label: string,
): Promise<void> {
  const sameName = eq(sql`lower(${table.name})`, name.toLowerCase());
  const [clash] = await handle
    .select({ id: table.id })
    .from(table)
    .where(exceptId ? and(sameName, ne(table.id, exceptId)) : sameName);
  if (clash) throw new UserFacingError(`${label} „${name}“ gibt es schon.`);
}

/** Refuses a delete with the titles of the recipes that still use the entry; `lead` words it for one recipe or several. */
export function stillUsedError(usage: readonly { title: string }[], lead: (oneRecipe: boolean) => string): UserFacingError {
  return new UserFacingError(`${lead(usage.length === 1)}: ${usage.map((recipe) => recipe.title).join(', ')}.`);
}
