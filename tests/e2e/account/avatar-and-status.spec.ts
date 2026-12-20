import { GetObjectCommand, ListObjectsV2Command, type S3Client } from '@aws-sdk/client-s3';
import { expect, type Page } from '@playwright/test';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { image, user } from '../../../src/db/schema';
import { registerAndVerify, TEST_PASSWORD, uniqueEmail } from '../fixtures/accounts';
import { PHOTO, SMALL_PORTRAIT } from '../fixtures/recipes';
import { test } from '../fixtures/test';

type Bucket = { client: S3Client; name: string };

async function objectKeys(bucket: Bucket, imageId: string): Promise<string[]> {
  const listed = await bucket.client.send(new ListObjectsV2Command({ Bucket: bucket.name, Prefix: `images/${imageId}/` }));
  return (listed.Contents ?? []).map((object) => object.Key ?? '').sort();
}

async function avatarImageId(db: import('../fixtures/db').TestDb, email: string): Promise<string | null> {
  const [row] = await db.select({ avatarImageId: user.avatarImageId }).from(user).where(eq(user.email, email));
  return row?.avatarImageId ?? null;
}

async function uploadAvatar(page: Page, file: string): Promise<void> {
  await page.getByLabel(/^Bild (hochladen|ändern)$/).setInputFiles(file);
  await expect(page.getByRole('button', { name: 'Bild entfernen' })).toBeVisible();
}

test('a Profilbild is cut square, shows in the header, and replacing or removing it deletes the old one', async ({
  page,
  mailbox,
  db,
  bucket,
}) => {
  const email = uniqueEmail('profilbild');
  await registerAndVerify(page, mailbox, email);
  await page.goto('/konto');

  // A portrait photo, so the square proves the cut.
  await uploadAvatar(page, SMALL_PORTRAIT);
  const first = await avatarImageId(db, email);
  expect(first).not.toBeNull();
  const firstId = first ?? '';
  expect(await objectKeys(bucket, firstId)).toEqual([`images/${firstId}/original.jpg`, `images/${firstId}/w480.webp`]);
  const variant = await bucket.client.send(new GetObjectCommand({ Bucket: bucket.name, Key: `images/${firstId}/w480.webp` }));
  const { width, height } = await sharp(Buffer.from(await (variant.Body?.transformToByteArray() ?? []))).metadata();
  expect({ width, height }).toEqual({ width: 480, height: 480 });
  await expect(page.getByRole('button', { name: 'Konto-Menü' }).locator('img')).toHaveAttribute(
    'src',
    new RegExp(`images/${firstId}/w480\\.webp$`),
  );

  await page.getByLabel('Bild ändern').setInputFiles(PHOTO);
  await expect.poll(() => avatarImageId(db, email)).not.toBe(firstId);
  const second = (await avatarImageId(db, email)) ?? '';
  await expect(page.getByRole('button', { name: 'Konto-Menü' }).locator('img')).toHaveAttribute('src', new RegExp(`images/${second}/`));
  expect(await objectKeys(bucket, firstId)).toEqual([]);
  expect(await db.select().from(image).where(eq(image.id, firstId))).toEqual([]);

  await page.getByRole('button', { name: 'Bild entfernen' }).click();
  await expect(page.getByLabel('Bild hochladen')).toBeAttached();
  await expect(page.getByRole('button', { name: 'Konto-Menü' }).locator('img')).toHaveCount(0);
  expect(await avatarImageId(db, email)).toBeNull();
  expect(await objectKeys(bucket, second)).toEqual([]);
});

test('deleting the account deletes its Profilbild', async ({ page, mailbox, db, bucket }) => {
  const email = uniqueEmail('profilbild-loeschen');
  await registerAndVerify(page, mailbox, email);
  await page.goto('/konto');
  await uploadAvatar(page, PHOTO);
  const imageId = (await avatarImageId(db, email)) ?? '';

  await page.getByRole('button', { name: 'Konto löschen' }).click();
  const dialog = page.getByRole('alertdialog');
  await dialog.getByLabel('Passwort').fill(TEST_PASSWORD);
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(page.getByRole('link', { name: 'Anmelden' })).toBeVisible();

  expect(await db.select().from(image).where(eq(image.id, imageId))).toEqual([]);
  expect(await objectKeys(bucket, imageId)).toEqual([]);
});

test('a Status with emojis is saved, shown to authors, and cleared again', async ({ page, authorPage, mailbox, db }) => {
  const email = uniqueEmail('status');
  await registerAndVerify(page, mailbox, email);
  await page.goto('/konto');
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'Status', exact: true }) });
  const status = '👩‍🍳 Backe gerade Käsekuchen 🍰';

  await section.getByLabel('Dein Status').fill(status);
  await section.getByRole('button', { name: 'Status speichern' }).click();
  await expect(page.getByRole('main').getByText(status)).toHaveCount(1);
  await expect(section.getByRole('button', { name: 'Status löschen' })).toBeVisible();
  expect(await db.select({ status: user.status }).from(user).where(eq(user.email, email))).toEqual([{ status }]);

  await authorPage.goto(`/verwaltung/mitglieder?q=${encodeURIComponent(email)}`);
  await expect(authorPage.getByRole('row', { name: new RegExp(email) })).toContainText(status);

  await section.getByRole('button', { name: 'Status löschen' }).click();
  await expect(section.getByRole('button', { name: 'Status löschen' })).toHaveCount(0);
  await expect(section.getByLabel('Dein Status')).toHaveValue('');
  expect(await db.select({ status: user.status }).from(user).where(eq(user.email, email))).toEqual([{ status: null }]);
});
