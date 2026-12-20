import { DeleteObjectsCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { insertImage, type StoredImage } from '@/db/queries/images';
import { env } from './env';
import { UserFacingError } from './errors';
import { IMAGE_REFUSED, type ImageRef, isAcceptedImage, MAX_IMAGE_BYTES, SQUARE_IMAGE_SIZE, variantKey, variantWidthsFor } from './images';
import { s3Client } from './s3';

// Server-only module. Do NOT import from client components.

const ORIGINAL_FORMATS = { jpeg: 'jpg', png: 'png', webp: 'webp' } as const;
type OriginalFormat = keyof typeof ORIGINAL_FORMATS;

const CONTENT_TYPES = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const satisfies Record<OriginalFormat, string>;

/** Re-encoding the original only to drop its metadata; PNG stays lossless, because a `quality` turns on sharp's palette quantisation. */
const ORIGINAL_OPTIONS = { jpeg: { quality: 90 }, png: {}, webp: { quality: 90 } } as const satisfies Record<OriginalFormat, object>;

const CACHE_CONTROL = 'public, max-age=31536000, immutable';

function isOriginalFormat(format: string | undefined): format is OriginalFormat {
  return format !== undefined && format in ORIGINAL_FORMATS;
}

/**
 * The photo upright and without metadata, in its own format, plus one WebP per
 * variant width. Refuses anything sharp does not read as JPEG, PNG or WebP,
 * whatever the upload claimed to be.
 */
async function acceptedFormat(bytes: Buffer): Promise<OriginalFormat> {
  const { format } = await sharp(bytes)
    .metadata()
    .catch(() => ({ format: undefined }));
  if (!isOriginalFormat(format)) throw new UserFacingError(IMAGE_REFUSED, 415);
  return format;
}

async function renderObjects(imageId: string, bytes: Buffer) {
  const format = await acceptedFormat(bytes);
  // sharp drops EXIF, XMP and ICC by default; `rotate()` applies the EXIF orientation first.
  const upright = await sharp(bytes).rotate().toFormat(format, ORIGINAL_OPTIONS[format]).toBuffer({ resolveWithObject: true });
  const { width, height } = upright.info;
  const variantWidths = variantWidthsFor(width);
  const objects: { key: string; body: Buffer; contentType: string }[] = [
    { key: `images/${imageId}/original.${ORIGINAL_FORMATS[format]}`, body: upright.data, contentType: CONTENT_TYPES[format] },
  ];
  for (const variant of variantWidths) {
    // From the upload itself, not from the re-encoded original.
    const body = await sharp(bytes).rotate().resize({ width: variant }).webp({ quality: 80 }).toBuffer();
    objects.push({ key: variantKey(imageId, variant), body, contentType: 'image/webp' });
  }
  return { width, height, variantWidths, objects };
}

async function deleteObjects(keys: string[]): Promise<void> {
  if (keys.length === 0) return;
  await s3Client.send(new DeleteObjectsCommand({ Bucket: env.AWS_BUCKET_NAME, Delete: { Objects: keys.map((Key) => ({ Key })) } }));
}

async function removeAfterFailure(keys: string[]): Promise<void> {
  await deleteObjects(keys).catch((error) => console.error('[images] removing the objects of a failed upload failed', error));
}

/**
 * Writes the photo's objects to the media bucket, then its `image` row. When
 * either fails, the objects already written are removed again.
 */
export async function storeImage(bytes: Buffer): Promise<ImageRef> {
  const imageId = crypto.randomUUID();
  const { width, height, variantWidths, objects } = await renderObjects(imageId, bytes);
  const results = await Promise.allSettled(
    objects.map(({ key, body, contentType }) =>
      s3Client.send(
        new PutObjectCommand({ Bucket: env.AWS_BUCKET_NAME, Key: key, Body: body, ContentType: contentType, CacheControl: CACHE_CONTROL }),
      ),
    ),
  );
  const failure = results.find((result) => result.status === 'rejected');
  if (failure) {
    await removeAfterFailure(objects.filter((_, index) => results[index]?.status === 'fulfilled').map((object) => object.key));
    throw failure.reason;
  }
  try {
    // `!`: renderObjects always puts the original first.
    await insertImage({ id: imageId, originalKey: objects[0]!.key, width, height, variantWidths });
  } catch (error) {
    await removeAfterFailure(objects.map((object) => object.key));
    throw error;
  }
  return { imageId, width, height, variantWidths };
}

/** Room for the multipart boundaries and part headers around the file. */
const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

/**
 * The bytes of the one photo in the multipart field `file`. The declared
 * Content-Length is checked before the body is read; the part's type and size
 * only once `formData()` has parsed it. sharp checks the real format when the
 * photo is stored.
 */
export async function readImageUpload(request: Request): Promise<Buffer> {
  const declared = Number(request.headers.get('content-length'));
  if (!declared || declared > MAX_IMAGE_BYTES + MULTIPART_OVERHEAD_BYTES) throw new UserFacingError(IMAGE_REFUSED, 413);
  const file = (await request.formData().catch(() => null))?.get('file');
  if (!(file instanceof File) || !isAcceptedImage(file)) throw new UserFacingError(IMAGE_REFUSED, 415);
  return Buffer.from(await file.arrayBuffer());
}

/** Stores a Profilbild or Kategoriebild: the photo cut to an upright SQUARE_IMAGE_SIZE square around its centre, in its own format. */
export async function storeSquareImage(bytes: Buffer): Promise<ImageRef> {
  const format = await acceptedFormat(bytes);
  const square = await sharp(bytes)
    .rotate()
    .resize({ width: SQUARE_IMAGE_SIZE, height: SQUARE_IMAGE_SIZE, fit: 'cover' })
    .toFormat(format, ORIGINAL_OPTIONS[format])
    .toBuffer();
  return storeImage(square);
}

/** Removes every object of the given images from the media bucket. */
async function deleteImageObjects(images: Pick<StoredImage, 'id' | 'originalKey' | 'variantWidths'>[]): Promise<void> {
  await deleteObjects(
    images.flatMap((stored) => [stored.originalKey, ...stored.variantWidths.map((width) => variantKey(stored.id, width))]),
  );
}

/**
 * Removes the objects of photos whose rows are already gone. A bucket failure
 * only leaves orphaned objects then, so it is logged instead of failing a
 * change that already happened.
 */
export async function deleteOrphanedImageObjects(images: StoredImage[], context: string): Promise<void> {
  await deleteImageObjects(images).catch((error: unknown) => {
    console.error(`[${context}] photo objects stay in the bucket:`, images.map((image) => image.id).join(', '), error);
  });
}
