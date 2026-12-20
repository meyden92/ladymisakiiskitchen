import { randomUUID } from 'node:crypto';
import { GetObjectCommand, ListObjectsV2Command, type S3Client } from '@aws-sdk/client-s3';
import { expect, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { category, image } from '../../../src/db/schema';
import type { TestDb } from '../fixtures/db';
import { PHOTO, SMALL_PORTRAIT } from '../fixtures/recipes';
import { test } from '../fixtures/test';

type Bucket = { client: S3Client; name: string };

async function objectKeys(bucket: Bucket, imageId: string): Promise<string[]> {
  const listed = await bucket.client.send(new ListObjectsV2Command({ Bucket: bucket.name, Prefix: `images/${imageId}/` }));
  return (listed.Contents ?? []).map((object) => object.Key ?? '').sort();
}

async function categoryImageId(db: TestDb, name: string): Promise<string | null> {
  const [row] = await db.select({ imageId: category.imageId }).from(category).where(eq(category.name, name));
  return row?.imageId ?? null;
}

async function createCategory(page: Page, name: string): Promise<void> {
  await page.goto('/verwaltung/kategorien');
  await page.getByLabel('Neue Kategorie').fill(name);
  await page.getByRole('button', { name: 'Anlegen' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: name })).toBeVisible();
}

function homeCircleImage(page: Page, name: string) {
  return page.getByRole('link', { name, exact: true }).locator('img');
}

test('a Kategoriebild is cut square, fills the circle on the home page, and replacing or removing it deletes the old one', async ({
  authorPage: page,
  db,
  bucket,
}) => {
  const name = `Bildkategorie ${randomUUID().slice(0, 8)}`;
  await createCategory(page, name);

  // A portrait photo, so the square proves the cut.
  await page.getByLabel(`Bild für „${name}“ hochladen`).setInputFiles(SMALL_PORTRAIT);
  await expect(page.getByRole('button', { name: `Bild von „${name}“ entfernen` })).toBeVisible();
  const firstId = (await categoryImageId(db, name)) ?? '';
  expect(firstId).not.toBe('');
  expect(await objectKeys(bucket, firstId)).toEqual([`images/${firstId}/original.jpg`, `images/${firstId}/w480.webp`]);
  const variant = await bucket.client.send(new GetObjectCommand({ Bucket: bucket.name, Key: `images/${firstId}/w480.webp` }));
  const { width, height } = await sharp(Buffer.from(await (variant.Body?.transformToByteArray() ?? []))).metadata();
  expect({ width, height }).toEqual({ width: 480, height: 480 });

  await page.goto('/');
  await expect(homeCircleImage(page, name)).toHaveAttribute('src', new RegExp(`images/${firstId}/w480\\.webp$`));

  await page.goto('/verwaltung/kategorien');
  await page.getByLabel(`Bild für „${name}“ hochladen`).setInputFiles(PHOTO);
  // The preview changes only once the upload answered, and the route deletes the old objects before it answers.
  const preview = page.getByRole('listitem').filter({ hasText: name }).locator('img');
  await expect(preview).not.toHaveAttribute('src', new RegExp(firstId));
  const secondId = (await categoryImageId(db, name)) ?? '';
  expect(secondId).not.toBe(firstId);
  expect(await objectKeys(bucket, firstId)).toEqual([]);
  expect(await db.select().from(image).where(eq(image.id, firstId))).toEqual([]);

  await page.getByRole('button', { name: `Bild von „${name}“ entfernen` }).click();
  await expect(page.getByRole('button', { name: `Bild von „${name}“ entfernen` })).toHaveCount(0);
  expect(await categoryImageId(db, name)).toBeNull();
  expect(await objectKeys(bucket, secondId)).toEqual([]);

  await page.goto('/');
  await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
  await expect(homeCircleImage(page, name)).toHaveCount(0);
});

test('deleting a category deletes its Kategoriebild', async ({ authorPage: page, db, bucket }) => {
  const name = `Bildkategorie ${randomUUID().slice(0, 8)}`;
  await createCategory(page, name);
  await page.getByLabel(`Bild für „${name}“ hochladen`).setInputFiles(PHOTO);
  await expect(page.getByRole('button', { name: `Bild von „${name}“ entfernen` })).toBeVisible();
  const imageId = (await categoryImageId(db, name)) ?? '';

  await page.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: 'Löschen' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Löschen' }).click();
  // The open dialog hides the list from the accessibility tree, so only once it closed does an empty list prove the deletion.
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByRole('listitem').filter({ hasText: name })).toHaveCount(0);

  expect(await db.select().from(image).where(eq(image.id, imageId))).toEqual([]);
  expect(await objectKeys(bucket, imageId)).toEqual([]);
});

test('only an author may upload a Kategoriebild', async ({ memberPage: page, db }) => {
  const [first] = await db.select({ id: category.id }).from(category).limit(1);
  const response = await page.request.post(`/api/upload/category-image?id=${first?.id ?? ''}`, {
    multipart: { file: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') } },
  });
  expect(response.status()).toBe(403);
});
