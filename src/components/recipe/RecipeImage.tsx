import { type ImageRef, imageUrl } from '@/libs/images';

/**
 * A stored photo with one `srcset` entry per WebP variant; the browser picks by
 * `sizes`. `alt` is required: pass the recipe title when nothing better fits.
 */
export function RecipeImage({ image, alt, sizes, className }: { image: ImageRef; alt: string; sizes: string; className?: string }) {
  const largest = image.variantWidths.at(-1) ?? image.width;
  return (
    <img
      src={imageUrl(image.imageId, largest)}
      srcSet={image.variantWidths.map((width) => `${imageUrl(image.imageId, width)} ${width}w`).join(', ')}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}
