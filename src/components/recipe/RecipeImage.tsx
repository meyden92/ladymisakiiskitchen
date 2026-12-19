import { type ImageRef, imageUrl, largestImageUrl } from '@/libs/images';

/**
 * A stored photo with one `srcset` entry per WebP variant; the browser picks by
 * `sizes`. `alt` is required: pass the recipe title when nothing better fits.
 */
export function RecipeImage({ image, alt, sizes, className }: { image: ImageRef; alt: string; sizes: string; className?: string }) {
  return (
    <img
      src={largestImageUrl(image)}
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
