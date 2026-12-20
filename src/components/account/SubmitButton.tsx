import type React from 'react';
import { Button } from '@/components/ui/button';
import { FormSubscribe } from '@/components/ui/tanstack-form';

// `any`: FormSubscribe hands over the untyped form state (see tanstack-form's FormContextValue).
const selectIsSubmitting = (state: any): boolean => state.isSubmitting;

/** The submit button of an account form, disabled while submitting (and, by the form, until hydration). */
export function SubmitButton({ children, variant }: { children: React.ReactNode; variant?: 'default' | 'destructive' }) {
  return (
    <FormSubscribe
      selectorAction={selectIsSubmitting}
      renderAction={(isSubmitting) => (
        <Button
          type="submit"
          variant={variant}
          disabled={isSubmitting}
        >
          {children}
        </Button>
      )}
    />
  );
}
