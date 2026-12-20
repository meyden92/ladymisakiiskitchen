import { getRuntimeConfig } from './runtime-config';

/**
 * Photo rules shared by the upload route and the browser. Imported by both,
 * so nothing server-only goes in here.
 */

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

export const IMAGE_REFUSED = 'Bitte ein JPG-, PNG- oder WebP-Bild bis 20 MB hochladen';

/** A stored photo as pages need it to build `srcset`. */
export type ImageRef = { imageId: string; width: number; height: number; variantWidths: number[] };

function isImageType(type: string): type is (typeof IMAGE_TYPES)[number] {
  return (IMAGE_TYPES as readonly string[]).includes(type); // as: widened so `includes` accepts any string
}

/** Whether a file may be uploaded at all, checked before any bytes are read or sent. */
export function isAcceptedImage(file: { type: string; size: number }): boolean {
  return isImageType(file.type) && file.size > 0 && file.size <= MAX_IMAGE_BYTES;
}

const VARIANT_WIDTHS = [480, 960, 1600] as const;

/** The WebP widths for an upright photo `width` pixels wide: never wider than it, one in its own width when it is narrower than all. */
export function variantWidthsFor(width: number): number[] {
  const fitting = VARIANT_WIDTHS.filter((variant) => variant <= width);
  return fitting.length > 0 ? fitting : [width];
}

export function variantKey(imageId: string, width: number): string {
  return `images/${imageId}/w${width}.webp`;
}

/** A Profilbild or Kategoriebild is cut to a square this many pixels wide, so its only variant is this width. */
export const SQUARE_IMAGE_SIZE = 480;

/** The public address of one WebP variant. */
export function imageUrl(imageId: string, width: number): string {
  return `${getRuntimeConfig().cdnUrl}/${variantKey(imageId, width)}`;
}

/** The widest stored variant: the 1600 one, or the only one of a narrower photo. For `src` and sharing previews. */
export function largestImageUrl(image: ImageRef): string {
  return imageUrl(image.imageId, image.variantWidths.at(-1) ?? image.width);
}

/** The public address of a square photo (`storeSquareImage`): a Profilbild or Kategoriebild. */
export function squareImageUrl(imageId: string): string {
  return imageUrl(imageId, SQUARE_IMAGE_SIZE);
}
