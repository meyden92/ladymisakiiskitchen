import { randomUUID } from 'node:crypto';
import { expect, type Page } from '@playwright/test';
import { addLine, addStep, createMinimalDraft, PHOTO, saveDraft, startRecipe, upload } from '../fixtures/recipes';
import { test } from '../fixtures/test';

async function addEntry(page: Page, label: string, name: string): Promise<void> {
  await page.getByLabel(label).fill(name);
  await page.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
}

async function rename(page: Page, from: string, to: string): Promise<void> {
  await page.getByRole('listitem').filter({ hasText: from }).getByRole('button', { name: 'Umbenennen' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill(to);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toBeHidden();
}

async function remove(page: Page, name: string): Promise<void> {
  await page.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: 'Löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: name })).toHaveCount(0);
}

test('the author creates, sorts, renames and deletes categories', async ({ authorPage: page }) => {
  const id = randomUUID().slice(0, 8);
  const first = `Brotzeit ${id}`;
  const second = `Mitternachtssnack ${id}`;
  await page.goto('/verwaltung/kategorien');
  await addEntry(page, 'Neue Kategorie', first);
  await addEntry(page, 'Neue Kategorie', second);

  const ours = page.getByRole('listitem').filter({ hasText: id });
  await expect(ours).toHaveText([new RegExp(first), new RegExp(second)]);
  const [saved] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/_serverFn/') && r.request().method() === 'POST'),
    (async () => {
      const handle = ours.filter({ hasText: second }).getByRole('button', { name: 'Ziehen zum Sortieren' });
      await handle.focus();
      // The list announces each step in its live region; the next key waits for it.
      const announcement = page.getByRole('status').filter({ hasText: `„${second}“` });
      await page.keyboard.press('Space');
      const position = new RegExp(`„${second}“ (aufgenommen, Position|ist jetzt auf Position) (\\d+) von \\d+\\.`);
      await expect(announcement).toHaveText(position);
      const from = Number(position.exec((await announcement.textContent()) ?? '')?.[2]);
      await page.keyboard.press('ArrowUp');
      await expect(announcement).toHaveText(new RegExp(`„${second}“ ist jetzt auf Position ${from - 1} von \\d+\\.`));
      await page.keyboard.press('Space');
      await expect(announcement).toHaveText(new RegExp(`„${second}“ abgelegt auf Position ${from - 1} von \\d+\\.`));
    })(),
  ]);
  expect(saved.status()).toBe(200);
  await page.reload();
  await expect(ours).toHaveText([new RegExp(second), new RegExp(first)]);

  const renamed = `Nachtsnack ${id}`;
  await rename(page, second, renamed);
  await expect(page.getByRole('listitem').filter({ hasText: renamed })).toContainText(`nachtsnack-${id}`);

  await remove(page, first);
});

test('the author creates and deletes a tag; colliding slugs get a suffix', async ({ authorPage: page }) => {
  const id = randomUUID().slice(0, 8);
  await page.goto('/verwaltung/tags');
  await addEntry(page, 'Neuer Tag', `Schnell & einfach ${id}`);
  await addEntry(page, 'Neuer Tag', `Schnell, einfach ${id}`);

  await expect(page.getByRole('listitem').filter({ hasText: `Schnell & einfach ${id}` })).toContainText(`schnell-einfach-${id}`);
  await expect(page.getByRole('listitem').filter({ hasText: `Schnell, einfach ${id}` })).toContainText(`schnell-einfach-${id}-2`);

  await remove(page, `Schnell & einfach ${id}`);
  await remove(page, `Schnell, einfach ${id}`);
});

test('a category a recipe uses cannot be deleted; the refusal names the recipe', async ({ authorPage: page }) => {
  // Fills a recipe through the editor.
  test.slow();
  const name = `Resteessen ${randomUUID().slice(0, 8)}`;
  const title = `Restepfanne ${randomUUID().slice(0, 8)}`;
  await page.goto('/verwaltung/kategorien');
  await addEntry(page, 'Neue Kategorie', name);
  await createMinimalDraft(page, title, undefined, name);

  await page.goto('/verwaltung/kategorien');
  await page.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: 'Löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();

  await expect(page.getByRole('alertdialog').getByRole('alert')).toHaveText(`Diese Kategorie hat noch dieses Rezept: ${title}.`);
});

test('a renamed category shows on the recipe list the author already had open', async ({ authorPage: page }) => {
  const suffix = randomUUID().slice(0, 8);
  const before = `Vorher ${suffix}`;
  const after = `Nachher ${suffix}`;
  const title = `Umbenannt ${suffix}`;
  await page.goto('/verwaltung/kategorien');
  await addEntry(page, 'Neue Kategorie', before);
  await startRecipe(page, title, before);
  await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  await addLine(page, { ingredient: 'Salz' });
  await addStep(page, 'Alles verrühren.');
  await saveDraft(page);
  await page.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();

  await page.goto(`/rezepte?q=${encodeURIComponent(title)}`);
  const card = page.getByRole('link', { name: new RegExp(title) });
  await expect(card).toContainText(before);
  // Inside the app, so the list stays in the query cache.
  await page.getByRole('button', { name: 'Konto-Menü' }).click();
  await page.getByRole('menuitem', { name: 'Verwaltung' }).click();
  await page.getByRole('link', { name: 'Kategorien' }).click();
  await rename(page, before, after);
  await page.goBack();
  await page.goBack();
  await expect(page).toHaveURL(/\/rezepte\?q=/);
  await expect(card).toContainText(after);
});
