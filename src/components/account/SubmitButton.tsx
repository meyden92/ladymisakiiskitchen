import type React from 'react';
import { Button } from '@/components/ui/button';
import { FormSubscribe } from '@/components/ui/tanstack-form';
import { useHydrated } from '@/hooks/use-hydrated';

// `any`: FormSubscribe hands over the untyped form state (see tanstack-form's FormContextValue).
const selectIsSubmitting = (state: any): boolean => state.isSubmitting;

/** The submit button of an account form: disabled until hydration and while submitting. */
export function SubmitButton({ children, variant }: { children: React.ReactNode; variant?: 'default' | 'destructive' }) {
  const hydrated = useHydrated();
  return (
    <FormSubscribe
      selectorAction={selectIsSubmitting}
      renderAction={(isSubmitting) => (
        <Button
          type="submit"
          variant={variant}
          disabled={!hydrated || isSubmitting}
        >
          {children}
        </Button>
      )}
    />
  );
}
