import { useEffect, useId, useState } from 'react';
import { FormNotice } from '@/components/account/AccountPanel';
import { RecipeImage } from '@/components/recipe/RecipeImage';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { IMAGE_REFUSED, IMAGE_TYPES, type ImageRef, isAcceptedImage } from '@/libs/images';
import { errorBodySchema } from '@/schemas/error-body-schema';
import { uploadedImageSchema } from '@/schemas/recipe-schema';
import styles from './ImageUpload.module.css';

type UploadState = { kind: 'idle' } | { kind: 'uploading' } | { kind: 'failed'; message: string };

const FAILED = 'Das Foto konnte gerade nicht hochgeladen werden. Versuch es gleich noch einmal.';

/** Sends one photo to `/api/upload/image`; resolves with the stored image or rejects with a German message. */
async function uploadImage(file: File): Promise<ImageRef> {
  const body = new FormData();
  body.append('file', file);
  // A network failure rejects with the browser's own (English) text.
  const response = await fetch('/api/upload/image', { method: 'POST', body }).catch(() => {
    throw new Error(FAILED);
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(errorBodySchema.safeParse(json).data?.error ?? FAILED);
  const { data: uploaded } = uploadedImageSchema.safeParse(json);
  if (!uploaded) throw new Error(FAILED);
  return {
    imageId: uploaded.imageId,
    width: uploaded.width,
    height: uploaded.height,
    variantWidths: uploaded.urls.map((variant) => variant.width),
  };
}

/**
 * A photo field: pick a file, see it at once, remove it again. Type and size
 * are checked before anything is sent; `alt` describes the preview.
 * `onUploadingChange` hears when an upload starts and when it ends or the
 * field goes away; pass a stable function.
 */
export function ImageUpload({
  label,
  alt,
  value,
  onChange,
  onUploadingChange,
}: {
  label: string;
  alt: string;
  value: ImageRef | null;
  onChange: (image: ImageRef | null) => void;
  onUploadingChange: (uploading: boolean) => void;
}) {
  const id = useId();
  const [state, setState] = useState<UploadState>({ kind: 'idle' });
  const uploading = state.kind === 'uploading';

  useEffect(() => {
    if (!uploading) return;
    onUploadingChange(true);
    return () => onUploadingChange(false);
  }, [uploading, onUploadingChange]);

  const pick = async (file: File) => {
    if (!isAcceptedImage(file)) {
      setState({ kind: 'failed', message: IMAGE_REFUSED });
      return;
    }
    setState({ kind: 'uploading' });
    try {
      onChange(await uploadImage(file));
      setState({ kind: 'idle' });
    } catch (error) {
      setState({ kind: 'failed', message: error instanceof Error ? error.message : FAILED });
    }
  };

  return (
    <div className={styles.root}>
      <Label htmlFor={id}>{label}</Label>
      {value && (
        <div className={styles.preview}>
          <RecipeImage
            image={value}
            alt={alt}
            sizes="16rem"
            className={styles.image}
          />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => onChange(null)}
          >
            Foto entfernen
          </Button>
        </div>
      )}
      <div className={styles.picker}>
        <input
          id={id}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          className={styles.input}
          disabled={uploading}
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared so picking the same file again fires `change` again.
            event.target.value = '';
            if (file) void pick(file);
          }}
        />
        {uploading && <Spinner />}
      </div>
      {state.kind === 'failed' && <FormNotice tone="error">{state.message}</FormNotice>}
    </div>
  );
}
