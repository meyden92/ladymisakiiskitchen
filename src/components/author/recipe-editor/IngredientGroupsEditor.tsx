import { arrayMove } from '@dnd-kit/sortable';
import { X } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SortableList } from '@/components/ui/sortable-list';
import { UNITS, type Unit } from '@/libs/kitchen';
import type { FormGroup, FormLine } from '@/schemas/recipe-schema';
import { IngredientPicker } from './IngredientPicker';
import styles from './RecipeEditor.module.css';

/** One sortable list for all groups: each group's header row is followed by its lines. */
type Row = { kind: 'group'; key: string; group: FormGroup; index: number } | { kind: 'line'; key: string; line: FormLine };

/** The Select's value for "no unit"; the form stores it as ''. */
const TO_TASTE = 'nach-geschmack';
const UNIT_OPTIONS = [{ value: TO_TASTE, label: 'nach Geschmack' }, ...UNITS.map((unit) => ({ value: unit, label: unit }))];

export function newLine(): FormLine {
  return { key: crypto.randomUUID(), amount: '', unit: '', ingredient: null, note: '' };
}

export function newGroup(): FormGroup {
  return { key: crypto.randomUUID(), name: '', lines: [] };
}

function rowsOf(groups: FormGroup[]): Row[] {
  return groups.flatMap((group, index): Row[] => [
    { kind: 'group', key: group.key, group, index },
    ...group.lines.map((line): Row => ({ kind: 'line', key: line.key, line })),
  ]);
}

/**
 * The groups after a drag. A moved line belongs to the nearest group header
 * above its new place; a moved header takes its group, lines included, to the
 * place among the groups where it was dropped.
 */
function regroup(groups: FormGroup[], next: Row[], moved: Row): FormGroup[] {
  switch (moved.kind) {
    case 'group': {
      const to = next.slice(0, next.indexOf(moved)).filter((row) => row.kind === 'group').length;
      return arrayMove(groups, moved.index, to);
    }
    case 'line': {
      // Above the first header a line would belong to no group.
      if (next[0]?.kind !== 'group') return groups;
      const result: FormGroup[] = [];
      for (const row of next) {
        if (row.kind === 'group') result.push({ ...row.group, lines: [] });
        else result.at(-1)?.lines.push(row.line);
      }
      return result;
    }
    default: {
      const unreachable: never = moved;
      return unreachable;
    }
  }
}

function rowLabel(row: Row): string {
  if (row.kind === 'group') return row.group.name.trim() ? `Gruppe „${row.group.name.trim()}“` : `Gruppe ${row.index + 1}`;
  return row.line.ingredient?.name ?? 'Neue Rezeptzutat';
}

/** Zutatengruppen and their Rezeptzutaten, sortable by drag and drop within and across groups. */
export function IngredientGroupsEditor({ groups, onChange }: { groups: FormGroup[]; onChange: (groups: FormGroup[]) => void }) {
  const headingId = useId();
  const updateGroup = (key: string, change: (group: FormGroup) => FormGroup) =>
    onChange(groups.map((group) => (group.key === key ? change(group) : group)));
  const updateLine = (key: string, change: Partial<FormLine>) =>
    onChange(groups.map((group) => ({ ...group, lines: group.lines.map((line) => (line.key === key ? { ...line, ...change } : line)) })));

  return (
    <section
      aria-labelledby={headingId}
      className={styles.section}
    >
      <h2 id={headingId}>Zutaten</h2>
      <SortableList
        items={rowsOf(groups)}
        getId={(row) => row.key}
        getLabel={rowLabel}
        onReorder={(next, moved) => onChange(regroup(groups, next, moved))}
        renderItem={(row, handle) =>
          row.kind === 'group' ? (
            <div className={styles.groupRow}>
              {handle}
              <Input
                aria-label={`Name der Gruppe ${row.index + 1}`}
                placeholder="ohne Namen, z. B. „Für den Teig“"
                value={row.group.name}
                onChange={(event) => updateGroup(row.key, (group) => ({ ...group, name: event.target.value }))}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => updateGroup(row.key, (group) => ({ ...group, lines: [...group.lines, newLine()] }))}
              >
                Zutat hinzufügen
              </Button>
              {groups.length > 1 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => onChange(groups.filter((group) => group.key !== row.key))}
                >
                  Gruppe entfernen
                </Button>
              )}
            </div>
          ) : (
            <LineRow
              line={row.line}
              handle={handle}
              onChange={(change) => updateLine(row.key, change)}
              onRemove={() => onChange(groups.map((group) => ({ ...group, lines: group.lines.filter((line) => line.key !== row.key) })))}
            />
          )
        }
      />
      <Button
        type="button"
        variant="secondary"
        className={styles.add}
        onClick={() => onChange([...groups, newGroup()])}
      >
        Gruppe hinzufügen
      </Button>
    </section>
  );
}

function LineRow({
  line,
  handle,
  onChange,
  onRemove,
}: {
  line: FormLine;
  handle: ReactNode;
  onChange: (change: Partial<FormLine>) => void;
  onRemove: () => void;
}) {
  return (
    <div className={styles.lineRow}>
      {handle}
      <Input
        aria-label="Menge"
        inputMode="decimal"
        placeholder="Menge"
        className={styles.amount}
        value={line.amount}
        onChange={(event) => onChange({ amount: event.target.value })}
      />
      <Select
        value={line.unit || TO_TASTE}
        items={UNIT_OPTIONS}
        // A line without a unit is "nach Geschmack", which has no amount either.
        onValueChange={(value) => onChange(value === TO_TASTE || value === null ? { unit: '', amount: '' } : { unit: value as Unit })} // as: every other item value comes from UNITS
      >
        <SelectTrigger
          aria-label="Einheit"
          className={styles.unit}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {UNIT_OPTIONS.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <IngredientPicker
        value={line.ingredient}
        onChange={(ingredient) => onChange({ ingredient })}
      />
      <Input
        aria-label="Zusatz"
        placeholder="Zusatz, z. B. „weich“"
        value={line.note}
        onChange={(event) => onChange({ note: event.target.value })}
      />
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        aria-label="Rezeptzutat entfernen"
        onClick={onRemove}
      >
        <X />
      </Button>
    </div>
  );
}
