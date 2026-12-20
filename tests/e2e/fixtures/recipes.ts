import { resolve } from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';

/** Test photos: a 2000×1333 landscape JPEG with a camera tag, and a 400×300 JPEG with EXIF orientation 6. */
export const PHOTO = resolve(import.meta.dirname, '../assets/photo.jpg');
export const SMALL_PORTRAIT = resolve(import.meta.dirname, '../assets/small-portrait.jpg');
/** A 600×400 RGB gradient PNG with far more than 256 colours. */
export const GRADIENT_PNG = resolve(import.meta.dirname, '../assets/gradient.png');

/** What `/api/upload/image` answers. */
export type UploadedImage = { imageId: string; width: number; height: number; urls: { width: number; url: string }[] };

export type LineSpec = {
  /** Typed into the autocomplete and picked, or created inline when `createIn` names an aisle. */
  ingredient: string;
  amount?: string;
  /** An `Einheit` label; absent means "nach Geschmack". */
  unit?: string;
  note?: string;
  createIn?: string;
};

export function ingredientsSection(page: Page): Locator {
  return page.getByRole('region', { name: 'Zutaten' });
}

/** The ingredient rows of the editor, in order, across all groups. */
export function ingredientLines(page: Page): Locator {
  return ingredientsSection(page)
    .getByRole('listitem')
    .filter({ has: page.getByRole('textbox', { name: 'Menge' }) });
}

/**
 * Picks an option of a Select: opens it, then focuses the option and presses
 * Enter. A click on the option can chase it forever: in the lower rows the
 * popup flips as Playwright scrolls the page to reach it. Retried, because a
 * key pressed while the popup is still opening is ignored.
 */
export async function choose(page: Page, scope: Locator, combobox: string, option: string): Promise<void> {
  const trigger = scope.getByRole('combobox', { name: combobox });
  const value = trigger.locator('[data-slot="select-value"]');
  await expect(async () => {
    if ((await trigger.getAttribute('aria-expanded')) !== 'true') await trigger.click();
    // A select opened before keeps its closed popup mounted at zero size; only the open one is visible.
    await page.getByRole('option', { name: option, exact: true }).filter({ visible: true }).press('Enter', { timeout: 2000 });
    await expect(value).toHaveText(option, { timeout: 1000 });
  }).toPass();
}

/** Opens a new recipe and fills what every recipe needs. */
export async function startRecipe(page: Page, title: string, category = 'Hauptgericht'): Promise<void> {
  await page.goto('/verwaltung/rezepte/neu');
  await page.getByLabel('Titel', { exact: true }).fill(title);
  await page.getByLabel('Kurzbeschreibung').fill(`Kurz erzählt: ${title}`);
  await page.getByLabel('Grundportionenzahl').fill('4');
  await page.getByLabel('Arbeitszeit in Minuten').fill('20');
  await page.getByLabel('Koch-/Backzeit in Minuten').fill('30');
  await choose(page, page.locator('main'), 'Schwierigkeit', 'mittel');
  await choose(page, page.locator('main'), 'Kategorie', category);
}

/** Uploads through a file field and returns the route's answer. */
export async function upload(page: Page, field: Locator, file: string): Promise<UploadedImage> {
  const [response] = await Promise.all([page.waitForResponse((r) => r.url().endsWith('/api/upload/image')), field.setInputFiles(file)]);
  expect(response.status()).toBe(200);
  return response.json();
}

/** Adds a group at the end and names it. */
export async function addGroup(page: Page, name: string): Promise<void> {
  const section = ingredientsSection(page);
  const names = section.getByRole('textbox', { name: /^Name der Gruppe/ });
  const before = await names.count();
  await section.getByRole('button', { name: 'Gruppe hinzufügen' }).click();
  await expect(names).toHaveCount(before + 1);
  await names.last().fill(name);
}

/** Names the first group, the one a new recipe starts with. */
export async function nameFirstGroup(page: Page, name: string): Promise<void> {
  await ingredientsSection(page)
    .getByRole('textbox', { name: /^Name der Gruppe/ })
    .first()
    .fill(name);
}

/** Adds a recipe ingredient at the end of the last group. */
export async function addLine(page: Page, line: LineSpec): Promise<void> {
  const section = ingredientsSection(page);
  const lines = ingredientLines(page);
  const before = await lines.count();
  await section.getByRole('button', { name: 'Zutat hinzufügen' }).last().click();
  await expect(lines).toHaveCount(before + 1);
  const row = lines.last();
  if (line.amount) await row.getByRole('textbox', { name: 'Menge' }).fill(line.amount);
  if (line.unit) await choose(page, row, 'Einheit', line.unit);
  await row.getByRole('combobox', { name: 'Zutat' }).fill(line.ingredient);
  if (line.createIn) {
    await row.getByRole('option', { name: `„${line.ingredient}“ neu anlegen` }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Name')).toHaveValue(line.ingredient);
    await choose(page, dialog, 'Abteilung', line.createIn);
    await dialog.getByRole('button', { name: 'Anlegen' }).click();
    await expect(dialog).toBeHidden();
  } else {
    await row.getByRole('option', { name: line.ingredient, exact: true }).click();
  }
  await expect(row.getByRole('combobox', { name: 'Zutat' })).toHaveValue(line.ingredient);
  if (line.note) await row.getByRole('textbox', { name: 'Zusatz' }).fill(line.note);
}

export function stepsSection(page: Page): Locator {
  return page.getByRole('region', { name: 'Zubereitung' });
}

/** Adds a step at the end, optionally with a photo; returns the photo's upload answer. */
export async function addStep(page: Page, text: string, photo?: string): Promise<UploadedImage | null> {
  const section = stepsSection(page);
  const texts = section.getByRole('textbox', { name: /^Schritt \d+$/ });
  const before = await texts.count();
  await section.getByRole('button', { name: 'Schritt hinzufügen' }).click();
  await expect(texts).toHaveCount(before + 1);
  await texts.last().fill(text);
  if (!photo) return null;
  return upload(page, section.getByLabel(`Foto zu Schritt ${before + 1}`), photo);
}

/** Saves as draft and waits for the stored recipe's edit page; returns its id and slug. */
export async function saveDraft(page: Page): Promise<{ id: string; slug: string }> {
  await page.getByRole('button', { name: 'Als Entwurf speichern' }).click();
  await expect(page).toHaveURL(/\/verwaltung\/rezepte\/[0-9a-f-]{36}$/);
  await expect(page.getByText('Gespeichert.')).toBeVisible();
  const id = page.url().split('/').at(-1) ?? '';
  await expect(page.getByLabel('Slug')).not.toHaveValue('');
  return { id, slug: await page.getByLabel('Slug').inputValue() };
}

/** A complete draft: one picked ingredient, one step, no photo. */
export async function createMinimalDraft(page: Page, title: string, lines: LineSpec[] = [{ ingredient: 'Salz' }], category?: string) {
  await startRecipe(page, title, category);
  for (const line of lines) await addLine(page, line);
  await addStep(page, 'Alles verrühren.');
  return saveDraft(page);
}

/** Saves a stored recipe again and waits until the server answered. */
export async function saveAgain(page: Page): Promise<void> {
  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/_serverFn/') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Als Entwurf speichern' }).click(),
  ]);
  expect(response.status()).toBe(200);
}

/** Builds a recipe with a photo in the editor and publishes it; `page` stays on its edit page. */
export async function publishNewRecipe(page: Page, recipeTitle: string): Promise<{ id: string; slug: string }> {
  await startRecipe(page, recipeTitle);
  await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  await addLine(page, { ingredient: 'Weizenmehl', amount: '200', unit: 'g' });
  await addStep(page, 'Den Teig kneten und backen.');
  const stored = await saveDraft(page);
  await page.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();
  return stored;
}
