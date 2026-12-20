/** Umlauts and ß spelled out, as a keyboard without them writes them. */
export const SPELLED_OUT: Readonly<Record<string, string>> = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' };

/** Lower case with umlauts spelled out, so "kaese", "Käse" and "KÄSE" meet. */
export function foldUmlauts(text: string): string {
  return text.toLowerCase().replace(/[äöüß]/g, (char) => SPELLED_OUT[char] ?? char);
}
