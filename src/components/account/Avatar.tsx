import { squareImageUrl } from '@/libs/images';
import { cn } from '@/libs/utils';
import styles from './Avatar.module.css';

const SIZES = ['sm', 'md', 'lg', 'xl'] as const;

/**
 * An account's Profilbild as a circle, or the first letter of its address when
 * it has none. Decorative: the name or address belongs in the text beside it.
 */
export function Avatar({
  imageId,
  email,
  size = 'md',
  className,
}: {
  imageId: string | null;
  email: string;
  size?: (typeof SIZES)[number];
  className?: string;
}) {
  return (
    <span
      className={cn(styles.root, className)}
      data-size={size}
      aria-hidden
    >
      {imageId ? (
        <img
          src={squareImageUrl(imageId)}
          alt=""
          className={styles.image}
          loading="lazy"
          decoding="async"
        />
      ) : (
        email.charAt(0).toUpperCase()
      )}
    </span>
  );
}
