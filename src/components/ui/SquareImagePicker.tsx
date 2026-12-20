import { useId, useState } from 'react';
import { FormNotice } from '@/components/account/AccountPanel';
import { Button, buttonVariants } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useHydrated } from '@/hooks/use-hydrated';
import { GENERIC_ERROR_MESSAGE } from '@/libs/errors';
import { IMAGE_REFUSED, IMAGE_TYPES, isAcceptedImage } from '@/libs/images';
import { postImage, UPLOAD_FAILED } from '@/libs/post-image';
import { cn } from '@/libs/utils';
import styles from './SquareImagePicker.module.css';

/**
 * Upload, replace or remove a square photo (`storeSquareImage`): a Profilbild
 * or a Kategoriebild. `uploadUrl` is the route that stores the picked file;
 * `onChange` runs after an upload or removal succeeded, to reload what shows
 * the photo. A refused change is shown below the buttons. `subject` names
 * whose photo it is, for screen readers, where several pickers share a page.
 */
export function SquareImagePicker({
  hasImage,
  uploadUrl,
  onRemove,
  onChange,
  subject,
  size = 'default',
}: {
  hasImage: boolean;
  uploadUrl: string;
  onRemove: () => Promise<unknown>;
  onChange: () => Promise<unknown>;
  subject?: string;
  size?: 'default' | 'sm';
}) {
  const id = useId();
  const hydrated = useHydrated();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const disabled = !hydrated || busy;

  const run = async (change: () => Promise<unknown>) => {
    setFailure(null);
    setBusy(true);
    try {
      await change();
      await onChange();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : GENERIC_ERROR_MESSAGE);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.root}>
      <div className={styles.row}>
        <input
          id={id}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          aria-label={subject ? `Bild für „${subject}“ hochladen` : undefined}
          className={cn('sr-only', styles.fileInput)}
          disabled={disabled}
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared so picking the same file again fires `change` again.
            event.target.value = '';
            if (!file) return;
            if (!isAcceptedImage(file)) {
              setFailure(IMAGE_REFUSED);
              return;
            }
            void run(() => postImage(uploadUrl, file, UPLOAD_FAILED));
          }}
        />
        <label
          htmlFor={id}
          className={buttonVariants({ variant: 'secondary', size })}
          aria-disabled={disabled}
        >
          {hasImage ? 'Bild ändern' : 'Bild hochladen'}
        </label>
        {hasImage && (
          <Button
            variant="ghost"
            size={size}
            disabled={disabled}
            aria-label={subject ? `Bild von „${subject}“ entfernen` : undefined}
            onClick={() => run(onRemove)}
          >
            Bild entfernen
          </Button>
        )}
        {busy && <Spinner />}
      </div>
      {failure && <FormNotice tone="error">{failure}</FormNotice>}
    </div>
  );
}
