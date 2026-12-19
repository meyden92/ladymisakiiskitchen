const SPELLED_OUT: Record<string, string> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

/**
 * The URL form of a name: lower case, umlauts spelled out (ä → ae, ß → ss),
 * other accents dropped, everything else between words one hyphen. Empty when
 * nothing usable is left (an emoji-only name); `uniqueSlug` handles that.
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[äöüß]/g, (char) => SPELLED_OUT[char] ?? char)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * `base` (a `slugify` result), or `fallback` when it is empty, made free by
 * appending -2, -3 … while `exists` reports the candidate taken.
 */
export async function uniqueSlug(base: string, fallback: string, exists: (slug: string) => Promise<boolean>): Promise<string> {
  const root = base || fallback;
  let candidate = root;
  for (let n = 2; await exists(candidate); n++) candidate = `${root}-${n}`;
  return candidate;
}
