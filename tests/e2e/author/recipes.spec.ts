import { randomUUID } from 'node:crypto';
import { GetObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { expect, type Locator, type Page } from '@playwright/test';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { ingredientGroup, recipe, recipeIngredient } from '../../../src/db/schema';
import {
  addGroup,
  addLine,
  addStep,
  createMinimalDraft,
  GRADIENT_PNG,
  ingredientLines,
  ingredientsSection,
  nameFirstGroup,
  PHOTO,
  publishNewRecipe,
  SMALL_PORTRAIT,
  saveAgain,
  saveDraft,
  startRecipe,
  upload,
} from '../fixtures/recipes';
import { test } from '../fixtures/test';

function uniqueTitle(prefix: string): string {
  return `${prefix} ${randomUUID().slice(0, 8)}`;
}

// Each test fills a whole recipe through the editor.
test.describe.configure({ timeout: 90_000 });

const UPLOAD_REFUSED = 'Bitte ein JPG-, PNG- oder WebP-Bild bis 20 MB hochladen';

/** Moves the focused sortable item `steps` places with the keyboard and drops it. */
async function moveWithKeyboard(page: Page, handleOwner: string, key: 'ArrowUp' | 'ArrowDown', steps: number): Promise<void> {
  const announcement = page.getByRole('status').filter({ hasText: `„${handleOwner}“` });
  await page.keyboard.press('Space');
  // The pick-up is announced, and at once overwritten by the first position report.
  await expect(announcement).toHaveText(/aufgenommen|ist jetzt auf/);
  for (let i = 0; i < steps; i++) {
    const before = await announcement.textContent();
    await page.keyboard.press(key);
    await expect(announcement).not.toHaveText(before ?? '');
  }
  await page.keyboard.press('Space');
  await expect(announcement).toContainText('abgelegt');
}

function inputValues(inputs: Locator): Promise<string[]> {
  return inputs.evaluateAll((elements: HTMLInputElement[]) => elements.map((element) => element.value));
}

async function objectKeys(bucket: { client: import('@aws-sdk/client-s3').S3Client; name: string }, imageId: string) {
  const listed = await bucket.client.send(new ListObjectsV2Command({ Bucket: bucket.name, Prefix: `images/${imageId}/` }));
  return (listed.Contents ?? []).map((object) => object.Key ?? '').sort();
}

test('a draft with photos, two groups and two steps stays hidden from visitors until it is published', async ({
  authorPage: page,
  emptyPage: visitor,
}) => {
  const title = uniqueTitle('Zitronenkuchen');
  const newIngredient = `Yuzu ${randomUUID().slice(0, 8)}`;
  await startRecipe(page, title, 'Backen');
  const cover = await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  expect(cover.urls.map((variant) => variant.width)).toEqual([480, 960, 1600]);
  await expect(page.getByRole('img', { name: title })).toBeVisible();

  await nameFirstGroup(page, 'Für den Teig');
  await addLine(page, { ingredient: 'Weizenmehl', amount: '1,5', unit: 'kg', note: 'Type 405' });
  await addLine(page, { ingredient: newIngredient, amount: '2', unit: 'EL', createIn: 'Obst & Gemüse' });
  await addGroup(page, 'Für den Guss');
  await addLine(page, { ingredient: 'Salz' });
  await addStep(page, 'Den Teig kneten.');
  await addStep(page, 'Den Guss darüber geben.', PHOTO);
  const { slug } = await saveDraft(page);

  expect((await visitor.goto(`/rezepte/${slug}`))?.status()).toBe(404);
  await page.goto(`/rezepte/${slug}`);
  await expect(page.getByText('Entwurf: Nur du siehst dieses Rezept.')).toBeVisible();

  await page.goBack();
  await page.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();

  expect((await visitor.goto(`/rezepte/${slug}`))?.status()).toBe(200);
  await expect(visitor.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(visitor.getByText('Entwurf: Nur du siehst dieses Rezept.')).toHaveCount(0);
  const ingredients = visitor.getByRole('region', { name: 'Zutaten' });
  await expect(ingredients.getByRole('heading')).toHaveText(['Zutaten', 'Für den Teig', 'Für den Guss']);
  await expect(ingredients.getByRole('list').first().getByRole('listitem')).toHaveText([
    /^1,5 kg\s*Weizenmehl, Type 405$/,
    new RegExp(`^2 EL\\s*${newIngredient}$`),
  ]);
  await expect(ingredients.getByRole('list').nth(1).getByRole('listitem')).toHaveText([/^Salz\s*nach Geschmack$/]);
  const steps = visitor.getByRole('region', { name: 'Zubereitung' }).getByRole('listitem');
  await expect(steps).toHaveText(['Den Teig kneten.', 'Den Guss darüber geben.']);
  await expect(steps.nth(1).getByRole('img')).toBeVisible();
  const coverImage = visitor.getByRole('img', { name: title }).first();
  await expect(coverImage).toHaveAttribute('srcset', /w480\.webp 480w, .*w960\.webp 960w, .*w1600\.webp 1600w/);
  await expect(coverImage).toHaveJSProperty('complete', true);
  expect(await coverImage.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);

  await visitor.goto('/');
  const card = visitor.getByRole('region', { name: 'Neueste Rezepte' }).getByRole('link', { name: new RegExp(title) });
  await expect(card).toContainText('50 Min.');
  await expect(card).toContainText('Backen');
});

test('an ingredient dragged into the other group stays there after saving', async ({ authorPage: page }) => {
  const title = uniqueTitle('Sortierkuchen');
  await startRecipe(page, title);
  await nameFirstGroup(page, 'Teig');
  await addLine(page, { ingredient: 'Weizenmehl', amount: '200', unit: 'g' });
  await addLine(page, { ingredient: 'Zucker', amount: '100', unit: 'g' });
  await addGroup(page, 'Belag');
  await addLine(page, { ingredient: 'Butter', amount: '50', unit: 'g' });
  await addStep(page, 'Backen.');
  await saveDraft(page);

  await ingredientLines(page).nth(1).getByRole('button', { name: 'Ziehen zum Sortieren' }).focus();
  // Past the "Belag" header and the butter: Zucker ends up last in "Belag".
  await moveWithKeyboard(page, 'Zucker', 'ArrowDown', 2);
  await saveAgain(page);

  await page.reload();
  const section = ingredientsSection(page);
  await expect.poll(() => inputValues(section.getByRole('textbox', { name: /^Name der Gruppe/ }))).toEqual(['Teig', 'Belag']);
  await expect
    .poll(() => inputValues(ingredientLines(page).getByRole('combobox', { name: 'Zutat' })))
    .toEqual(['Weizenmehl', 'Butter', 'Zucker']);
  const items = section.getByRole('listitem');
  await expect(items.nth(3).getByRole('combobox', { name: 'Zutat' })).toHaveValue('Butter');
});

test('saving the same recipe in two tabs keeps exactly the second save', async ({ authorPage: first, db }) => {
  const title = uniqueTitle('Zwei Tabs');
  const { id } = await createMinimalDraft(first, title, [
    { ingredient: 'Milch', amount: '250', unit: 'ml' },
    { ingredient: 'Zucker', amount: '1', unit: 'EL' },
  ]);
  const second = await first.context().newPage();
  await second.goto(`/verwaltung/rezepte/${id}`);
  await expect(ingredientLines(second)).toHaveCount(2);

  await addGroup(first, 'Aus Tab eins');
  await addLine(first, { ingredient: 'Butter', amount: '10', unit: 'g' });
  await saveAgain(first);

  await addLine(second, { ingredient: 'Ei', amount: '2', unit: 'Stück' });
  await saveAgain(second);

  const groups = await db
    .select({ id: ingredientGroup.id, name: ingredientGroup.name })
    .from(ingredientGroup)
    .where(eq(ingredientGroup.recipeId, id));
  expect(groups.map((group) => group.name)).toEqual([null]);
  const lines = await db
    .select({ unit: recipeIngredient.unit, amount: recipeIngredient.amount })
    .from(recipeIngredient)
    .where(
      inArray(
        recipeIngredient.groupId,
        groups.map((group) => group.id),
      ),
    )
    .orderBy(asc(recipeIngredient.position));
  expect(lines).toEqual([
    { amount: 250, unit: 'ml' },
    { amount: 1, unit: 'EL' },
    { amount: 2, unit: 'Stück' },
  ]);
});

test('an emoji-only title gets the slug rezept, the next one rezept-2', async ({ authorPage: page, db }) => {
  // Only this test makes these slugs; earlier runs on the same database leave theirs behind.
  await db.delete(recipe).where(sql`${recipe.slug} ~ '^rezept(-[0-9]+)?$'`);
  const first = await createMinimalDraft(page, '🍓🍓');
  const second = await createMinimalDraft(page, '🍓🍓');

  expect([first.slug, second.slug]).toEqual(['rezept', 'rezept-2']);
});

test('saving with a photo that is gone answers in German instead of with a database error', async ({ authorPage: page, db }) => {
  const title = uniqueTitle('Verlorenes Foto');
  await startRecipe(page, title);
  const { imageId } = await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  await addLine(page, { ingredient: 'Salz' });
  await addStep(page, 'Alles verrühren.');
  // The photo vanishes between upload and save, as if deleted in another tab.
  await page.route('**/_serverFn/**', async (route) => {
    const body = route.request().postData() ?? '';
    await route.continue({ postData: body.replaceAll(imageId, randomUUID()) });
  });

  const [response] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/_serverFn/') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Als Entwurf speichern' }).click(),
  ]);
  expect(response.status()).toBe(409);
  await expect(page.getByText('Ein gewähltes Foto, eine Kategorie oder eine Zutat gibt es nicht mehr.', { exact: false })).toBeVisible();
  expect(await db.select({ id: recipe.id }).from(recipe).where(eq(recipe.title, title))).toEqual([]);
});

test('publishing and taking back to draft count as a change of the recipe', async ({ authorPage: page, db }) => {
  const { id } = await publishNewRecipe(page, uniqueTitle('Zeitstempel'));
  const updatedAt = async () =>
    (await db.select({ updatedAt: recipe.updatedAt }).from(recipe).where(eq(recipe.id, id)))[0]?.updatedAt.getTime() ?? 0;
  const published = await updatedAt();

  await page.getByRole('button', { name: 'Zurück auf Entwurf' }).click();
  await expect(page.getByRole('button', { name: 'Veröffentlichen' })).toBeVisible();
  const unpublished = await updatedAt();
  expect(unpublished).toBeGreaterThan(published);

  await page.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();
  expect(await updatedAt()).toBeGreaterThan(unpublished);
});

test('an upload answer the editor cannot read is reported in German', async ({ authorPage: page }) => {
  await page.goto('/verwaltung/rezepte/neu');
  await page.route('**/api/upload/image', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.getByLabel('Titelfoto').setInputFiles(PHOTO);
  await expect(page.getByText('Das Foto konnte gerade nicht hochgeladen werden. Versuch es gleich noch einmal.')).toBeVisible();
});

test('a step photo of a recipe without a title is described by its step', async ({ authorPage: page }) => {
  await page.goto('/verwaltung/rezepte/neu');
  await addStep(page, 'Alles verrühren.', PHOTO);
  await expect(page.getByRole('img', { name: 'Schritt 1', exact: true })).toBeVisible();
});

test('saving and publishing wait while a photo uploads', async ({ authorPage: page }) => {
  await page.goto('/verwaltung/rezepte/neu');
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/upload/image', async (route) => {
    await held;
    await route.continue();
  });
  await page.getByLabel('Titelfoto').setInputFiles(PHOTO);
  await expect(page.getByRole('button', { name: 'Als Entwurf speichern' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Veröffentlichen' })).toBeDisabled();

  release();
  await expect(page.getByRole('button', { name: 'Foto entfernen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Als Entwurf speichern' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Veröffentlichen' })).toBeEnabled();
});

test('a recipe page that learns its recipe is gone shows the 404 page instead of nothing', async ({
  authorPage: page,
  emptyPage: visitor,
}) => {
  const { slug } = await publishNewRecipe(page, uniqueTitle('Gleich weg'));
  await visitor.clock.install();
  await visitor.goto(`/rezepte/${slug}`);
  await expect(visitor.getByRole('heading', { level: 1 })).toBeVisible();
  await visitor.getByRole('navigation', { name: 'Hauptnavigation' }).getByRole('link', { name: 'Alle Rezepte' }).click();
  await expect(visitor).toHaveURL('/rezepte');

  await page.getByRole('button', { name: 'Zurück auf Entwurf' }).click();
  await expect(page.getByRole('button', { name: 'Veröffentlichen' })).toBeVisible();
  // Back on the recipe after its cached copy went stale: the page refetches it and gets nothing.
  await visitor.clock.fastForward('02:00');
  await visitor.goBack();
  await expect(visitor.getByRole('heading', { level: 1, name: 'Seite nicht gefunden' })).toBeVisible();
});

test('a HEIC file and a file over 20 MiB are refused before any upload', async ({ authorPage: page }) => {
  const uploads: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/upload/')) uploads.push(request.url());
  });
  await page.goto('/verwaltung/rezepte/neu');
  const field = page.getByLabel('Titelfoto');

  await field.setInputFiles({ name: 'urlaub.heic', mimeType: 'image/heic', buffer: Buffer.from('heic') });
  await expect(page.getByText(UPLOAD_REFUSED)).toBeVisible();

  await page.reload();
  await page.getByLabel('Titelfoto').setInputFiles({ name: 'riesig.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(21 * 1024 * 1024) });
  await expect(page.getByText(UPLOAD_REFUSED)).toBeVisible();

  expect(uploads).toEqual([]);
});

test('a small portrait photo gets one upright variant without metadata and is shown', async ({ authorPage: page, bucket }) => {
  await page.goto('/verwaltung/rezepte/neu');
  await page.getByLabel('Titel', { exact: true }).fill(uniqueTitle('Kleines Foto'));

  const uploaded = await upload(page, page.getByLabel('Titelfoto'), SMALL_PORTRAIT);

  expect(uploaded).toMatchObject({ width: 300, height: 400 });
  expect(uploaded.urls.map((variant) => variant.width)).toEqual([300]);
  expect(await objectKeys(bucket, uploaded.imageId)).toEqual([
    `images/${uploaded.imageId}/original.jpg`,
    `images/${uploaded.imageId}/w300.webp`,
  ]);
  for (const key of await objectKeys(bucket, uploaded.imageId)) {
    const object = await bucket.client.send(new GetObjectCommand({ Bucket: bucket.name, Key: key }));
    expect(object.CacheControl).toBe('public, max-age=31536000, immutable');
    const meta = await sharp(Buffer.from((await object.Body?.transformToByteArray()) ?? [])).metadata();
    expect({ width: meta.width, height: meta.height, exif: meta.exif, orientation: meta.orientation }).toEqual({
      width: 300,
      height: 400,
      exif: undefined,
      orientation: undefined,
    });
  }
  const preview = page.getByRole('img', { name: /Kleines Foto/ });
  await expect(preview).toHaveAttribute('srcset', /w300\.webp 300w$/);
  await expect(preview).toHaveJSProperty('complete', true);
  expect(await preview.evaluate((img: HTMLImageElement) => [img.currentSrc.endsWith('/w300.webp'), img.naturalWidth > 0])).toEqual([
    true,
    true,
  ]);
});

test('a PNG original is stored without palette quantisation', async ({ authorPage: page, bucket }) => {
  await page.goto('/verwaltung/rezepte/neu');

  const uploaded = await upload(page, page.getByLabel('Titelfoto'), GRADIENT_PNG);

  const original = await bucket.client.send(new GetObjectCommand({ Bucket: bucket.name, Key: `images/${uploaded.imageId}/original.png` }));
  const meta = await sharp(Buffer.from((await original.Body?.transformToByteArray()) ?? [])).metadata();
  expect({ width: meta.width, height: meta.height, isPalette: meta.isPalette }).toEqual({ width: 600, height: 400, isPalette: false });
});

test('a published recipe cannot be saved without what publishing needs', async ({ authorPage: page, emptyPage: visitor }) => {
  const title = uniqueTitle('Veröffentlicht');
  await startRecipe(page, title);
  await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  await addLine(page, { ingredient: 'Salz' });
  await addStep(page, 'Salzen.');
  const { slug } = await saveDraft(page);
  await page.getByRole('button', { name: 'Veröffentlichen' }).click();
  await expect(page.getByRole('button', { name: 'Zurück auf Entwurf' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Als Entwurf speichern' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Foto entfernen' }).click();
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'Ein veröffentlichtes Rezept braucht ein Titelfoto. Setz es zuerst zurück auf Entwurf, wenn du das entfernen willst.',
  );
  await visitor.goto(`/rezepte/${slug}`);
  await expect(visitor.getByRole('img', { name: title }).first()).toBeVisible();
});

test('publishing without a photo lists what is missing', async ({ authorPage: page }) => {
  await createMinimalDraft(page, uniqueTitle('Ohne Foto'));

  await page.getByRole('button', { name: 'Veröffentlichen' }).click();

  await expect(page.getByRole('alert')).toHaveText('Zum Veröffentlichen fehlt noch: ein Titelfoto.');
  await expect(page.getByRole('button', { name: 'Veröffentlichen' })).toBeVisible();
});

test('deleting a recipe answers 404 under its slug and removes its photos', async ({ authorPage: page, bucket }) => {
  const title = uniqueTitle('Wegwerfrezept');
  await startRecipe(page, title);
  const cover = await upload(page, page.getByLabel('Titelfoto'), PHOTO);
  await addLine(page, { ingredient: 'Salz' });
  const step = await addStep(page, 'Salzen.', SMALL_PORTRAIT);
  const { slug } = await saveDraft(page);
  expect(await objectKeys(bucket, cover.imageId)).toHaveLength(4);

  await page.getByRole('button', { name: 'Löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page).toHaveURL(/\/verwaltung$/);
  await expect(page.getByRole('link', { name: title })).toHaveCount(0);

  expect((await page.goto(`/rezepte/${slug}`))?.status()).toBe(404);
  expect(await objectKeys(bucket, cover.imageId)).toEqual([]);
  expect(await objectKeys(bucket, step?.imageId ?? '')).toEqual([]);
});
