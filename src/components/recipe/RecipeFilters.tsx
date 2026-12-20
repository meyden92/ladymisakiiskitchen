import { useId } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { TaxonomyEntry } from '@/db/queries/taxonomy';
import { STARS } from '@/libs/rating';
import { DIFFICULTIES, difficultyLabel, formatMinutes } from '@/libs/recipe';
import { MAX_MINUTES_CHOICES, RECIPE_SORTS, type RecipeSearch, type RecipeSort } from '@/schemas/recipe-search-schema';
import styles from './RecipeFilters.module.css';

/** The option that sets no filter. Select values are strings, so "none" needs a value of its own. */
const ANY = 'alle';
/** The sorting when none is chosen and there is a search term. */
const RELEVANCE = 'relevanz';

const SORT_LABELS = {
  neu: 'Neueste zuerst',
  beliebt: 'Beliebteste zuerst',
  schnell: 'Schnellste zuerst',
} as const satisfies Record<RecipeSort, string>;

export type RecipeFilterChange = Partial<
  Pick<RecipeSearch, 'kategorie' | 'tags' | 'maxMinuten' | 'schwierigkeit' | 'minSterne' | 'sortierung'>
>;

/** How many filters (not the sorting) are set; each tag counts. */
export function activeFilterCount(search: RecipeSearch): number {
  return (
    (search.kategorie ? 1 : 0) +
    (search.tags?.length ?? 0) +
    (search.maxMinuten ? 1 : 0) +
    (search.schwierigkeit ? 1 : 0) +
    (search.minSterne ? 1 : 0)
  );
}

/** The filter bar of `/rezepte`: category, tags, time, difficulty, minimum stars and the sorting. */
export function RecipeFilters({
  search,
  categories,
  tags,
  onChange,
}: {
  search: RecipeSearch;
  categories: TaxonomyEntry[];
  tags: TaxonomyEntry[];
  onChange: (change: RecipeFilterChange) => void;
}) {
  const tagsLabelId = useId();
  const chosenTags = search.tags ?? [];
  const sortOptions = [
    ...(search.q ? [{ value: RELEVANCE, label: 'Beste Treffer zuerst' }] : []),
    ...RECIPE_SORTS.map((sort) => ({ value: sort, label: SORT_LABELS[sort] })),
  ];

  return (
    <div className={styles.root}>
      <FilterSelect
        label="Sortierung"
        value={search.sortierung ?? (search.q ? RELEVANCE : 'neu')}
        options={sortOptions}
        onChange={(value) => onChange({ sortierung: RECIPE_SORTS.find((sort) => sort === value) })}
      />
      <FilterSelect
        label="Kategorie"
        value={search.kategorie ?? ANY}
        options={[{ value: ANY, label: 'Alle Kategorien' }, ...categories.map((entry) => ({ value: entry.slug, label: entry.name }))]}
        onChange={(value) => onChange({ kategorie: value === ANY ? undefined : value })}
      />
      <FilterSelect
        label="Zeit"
        value={String(search.maxMinuten ?? ANY)}
        options={[
          { value: ANY, label: 'Beliebig' },
          ...MAX_MINUTES_CHOICES.map((minutes) => ({ value: String(minutes), label: `bis ${formatMinutes(minutes)}` })),
        ]}
        onChange={(value) => onChange({ maxMinuten: MAX_MINUTES_CHOICES.find((minutes) => String(minutes) === value) })}
      />
      <FilterSelect
        label="Schwierigkeit"
        value={search.schwierigkeit ?? ANY}
        options={[{ value: ANY, label: 'Beliebig' }, ...DIFFICULTIES.map(difficultyLabel).map((label) => ({ value: label, label }))]}
        onChange={(value) => onChange({ schwierigkeit: DIFFICULTIES.map(difficultyLabel).find((label) => label === value) })}
      />
      <FilterSelect
        label="Mindestbewertung"
        value={String(search.minSterne ?? ANY)}
        options={[
          { value: ANY, label: 'Beliebig' },
          ...STARS.map((stars) => ({ value: String(stars), label: stars === 1 ? 'ab 1 Stern' : `ab ${stars} Sternen` })),
        ]}
        onChange={(value) => onChange({ minSterne: STARS.find((stars) => String(stars) === value) })}
      />
      {tags.length > 0 && (
        <div className={styles.field}>
          <span
            id={tagsLabelId}
            className={styles.label}
          >
            Tags
          </span>
          <ul
            className={styles.tags}
            aria-labelledby={tagsLabelId}
          >
            {tags.map((entry) => {
              const pressed = chosenTags.includes(entry.slug);
              return (
                <li key={entry.id}>
                  <button
                    type="button"
                    aria-pressed={pressed}
                    className={styles.tag}
                    onClick={() => {
                      const next = pressed ? chosenTags.filter((slug) => slug !== entry.slug) : [...chosenTags, entry.slug];
                      onChange({ tags: next.length > 0 ? next : undefined });
                    }}
                  >
                    {entry.name}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const labelId = useId();
  return (
    <div className={styles.field}>
      <span
        id={labelId}
        className={styles.label}
      >
        {label}
      </span>
      <Select
        value={value}
        onValueChange={(next) => {
          if (typeof next === 'string') onChange(next);
        }}
        // Without `items` the trigger shows the raw value instead of its label.
        items={options}
      >
        <SelectTrigger aria-labelledby={labelId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
