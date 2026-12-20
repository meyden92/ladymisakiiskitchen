import { useForm } from '@tanstack/react-form';
import * as React from 'react';
import type { z } from 'zod';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useHydrated } from '@/hooks/use-hydrated';
import { cn } from '@/libs/utils';

import styles from './tanstack-form.module.css';

// The form holds and submits the fields as typed, so values are the schema's
// input; a schema that transforms is parsed by the caller in `onSubmit`.
export type FormConfigWithSchema<TSchema extends z.ZodType> = {
  schema: TSchema;
  onSubmit: (values: z.input<TSchema>) => Promise<void> | void;
  defaultValues?: Partial<z.input<TSchema>>;
  mode?: 'onChange' | 'onBlur' | 'onSubmit';
  asyncInitialValues?: () => Promise<Partial<z.input<TSchema>>>;
};

// Context for form state with simplified typing
type FormContextValue = {
  // `any`: useForm's instance carries ~10 generic parameters that cannot flow through a React context.
  form: any;
};

const FormContext = React.createContext<FormContextValue | null>(null);

// Context for field state with simplified typing
type FormFieldContextValue = {
  // `any`: the FieldApi type is generic over form data and field path, neither known inside the context.
  fieldApi: any;
  name: string;
};

const FormFieldContext = React.createContext<FormFieldContextValue | null>(null);

// Context for form item (accessibility)
type FormItemContextValue = {
  id: string;
};

const FormItemContext = React.createContext<FormItemContextValue | null>(null);

// The form: TanStack Form, validated on every change by a zod schema.
export function FormWithSchema<TSchema extends z.ZodType>({
  config,
  children,
  className,
  ...props
}: {
  config: FormConfigWithSchema<TSchema>;
  // `any`: the render prop receives the untyped form instance (see FormContextValue).
  children: React.ReactNode | ((formApi: any) => React.ReactNode);
  className?: string;
} & Omit<React.FormHTMLAttributes<HTMLFormElement>, 'children'>) {
  const { defaultValues, asyncInitialValues, schema, onSubmit } = config;
  const hydrated = useHydrated();
  const [initialValues, setInitialValues] = React.useState(defaultValues || {});
  const [isLoadingInitial, setIsLoadingInitial] = React.useState(!!asyncInitialValues);

  React.useEffect(() => {
    if (asyncInitialValues) {
      asyncInitialValues().then((values) => {
        setInitialValues({ ...defaultValues, ...values });
        setIsLoadingInitial(false);
      });
    }
  }, [asyncInitialValues, defaultValues]);

  const form = useForm({
    // `as any`: useForm infers its data type from defaultValues, and the zod schema's type does not match that inference.
    defaultValues: initialValues as any,
    validators: {
      onChange: schema as any,
    },
    onSubmit: async ({ value }) => {
      await onSubmit(value);
    },
  });

  // Update form values when async initial values load
  React.useEffect(() => {
    if (!isLoadingInitial && asyncInitialValues) {
      Object.entries(initialValues).forEach(([key, value]) => {
        if (value !== undefined) {
          // `as any`: `key` comes from Object.entries, so its value type is not tied to the field.
          form.setFieldValue(key, value as any);
        }
      });
    }
  }, [initialValues, isLoadingInitial, form, asyncInitialValues]);

  if (isLoadingInitial) {
    return (
      <div className={styles.loading}>
        <div className={styles.loadingText}>Formular lädt …</div>
      </div>
    );
  }

  return (
    <FormContext.Provider value={{ form }}>
      <form
        className={cn(styles.form, className)}
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
        {...props}
      >
        {/* Disabled until hydration: what is typed earlier is wiped when React takes
            over the inputs, and a submit would be the browser's own GET with every
            field, the password too, in the URL. */}
        <fieldset
          className={styles.fieldset}
          disabled={!hydrated}
        >
          {typeof children === 'function' ? children(form) : children}
        </fieldset>
      </form>
    </FormContext.Provider>
  );
}

// Hook to get form context
function useFormContext(): FormContextValue {
  const context = React.useContext(FormContext);
  if (!context) {
    throw new Error('useFormContext must be used within a Form');
  }
  return context;
}

// Enhanced Field Component with simplified typing
export function FormField({
  name,
  renderFieldAction,
  validators,
  asyncDebounceMs,
}: {
  name: string;
  // `any`: field names are plain strings, so a field's value type is unknown here (as in the validators below).
  renderFieldAction: (field: {
    value: any;
    error?: string;
    onChange: (value: any) => void;
    onBlur: () => void;
    isValidating: boolean;
    isTouched: boolean;
    isDirty: boolean;
    isValid: boolean;
  }) => React.ReactNode;
  validators?: {
    onChange?: (opts: { value: any }) => string | undefined;
    onChangeAsync?: (opts: { value: any }) => Promise<string | undefined>;
    onBlur?: (opts: { value: any }) => string | undefined;
    onBlurAsync?: (opts: { value: any }) => Promise<string | undefined>;
    onSubmit?: (opts: { value: any }) => string | undefined;
    onSubmitAsync?: (opts: { value: any }) => Promise<string | undefined>;
    onChangeAsyncDebounceMs?: number;
    onBlurAsyncDebounceMs?: number;
    onChangeListenTo?: string[];
  };
  asyncDebounceMs?: number;
}) {
  const { form } = useFormContext();

  return (
    <form.Field
      name={name}
      // `as any`: form.Field's validator types depend on the field path, which is a plain string here.
      validators={validators as any}
      asyncDebounceMs={asyncDebounceMs}
    >
      {/* `any`: the untyped form instance yields an untyped field (see FormContextValue). */}
      {(field: any) => {
        // Enhanced error extraction with better handling
        const errors = field.state.meta.errors;
        let error: string | undefined;

        if (errors && errors.length > 0) {
          error = extractErrorMessage(errors[0]);
          // Don't show generic fallback errors at field level
          if (error === 'Eingabe ungültig') {
            error = undefined;
          }
        }

        return (
          <FormFieldContext.Provider value={{ fieldApi: field, name }}>
            {renderFieldAction({
              value: field.state.value,
              error,
              onChange: field.handleChange,
              onBlur: field.handleBlur,
              isValidating: field.state.meta.isValidating,
              isTouched: field.state.meta.isTouched,
              isDirty: field.state.meta.isDirty,
              isValid: field.state.meta.isValid,
            })}
          </FormFieldContext.Provider>
        );
      }}
    </form.Field>
  );
}

// Hook to get field context
function useFormField() {
  const fieldContext = React.useContext(FormFieldContext);
  const itemContext = React.useContext(FormItemContext);

  if (!fieldContext) {
    throw new Error('useFormField must be used within a FormField');
  }

  if (!itemContext) {
    throw new Error('useFormField must be used within a FormItem');
  }

  const { fieldApi, name } = fieldContext;
  const { id } = itemContext;

  // Get field state with proper error extraction
  const fieldState = fieldApi.state;
  const errors = fieldState.meta.errors;
  let error: string | undefined;

  if (errors && errors.length > 0) {
    error = extractErrorMessage(errors[0]);
    // Don't show generic fallback errors at field level
    if (error === 'Eingabe ungültig') {
      error = undefined;
    }
  }

  return {
    id,
    name,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
    error,
    fieldState,
    fieldApi,
    isValidating: fieldState.meta.isValidating,
    isTouched: fieldState.meta.isTouched,
    isDirty: fieldState.meta.isDirty,
    isValid: fieldState.meta.isValid,
  };
}

// Form Item Component
function FormItem({ className, ...props }: React.ComponentProps<'div'>) {
  const id = React.useId();

  return (
    <FormItemContext.Provider value={{ id }}>
      <div
        data-slot="form-item"
        className={cn(styles.item, className)}
        {...props}
      />
    </FormItemContext.Provider>
  );
}

// Enhanced Form Label Component with better accessibility
function FormLabel({ className, ...props }: React.ComponentProps<'label'>) {
  const { error, formItemId, isValidating } = useFormField();

  return (
    <Label
      data-slot="form-label"
      data-error={!!error}
      data-validating={isValidating}
      className={cn(styles.label, className)}
      htmlFor={formItemId}
      {...props}
    />
  );
}

// Enhanced Form Control Component with better accessibility
// Uses React.cloneElement to pass props to child element (similar to Radix Slot)
// `any`: the child can be any control element; only the accessibility props are injected.
function FormControl({ children }: { children: React.ReactElement<any> }) {
  const { error, formItemId, formDescriptionId, formMessageId, isValidating } = useFormField();

  const childProps = {
    'data-slot': 'form-control',
    id: formItemId,
    'aria-describedby': !error ? formDescriptionId : `${formDescriptionId} ${formMessageId}`,
    'aria-invalid': !!error || undefined,
    'aria-busy': isValidating || undefined,
  };

  return React.cloneElement(children, childProps);
}

// Form Description Component
function FormDescription({ className, ...props }: React.ComponentProps<'p'>) {
  const { formDescriptionId } = useFormField();

  return (
    <p
      data-slot="form-description"
      id={formDescriptionId}
      className={cn(styles.description, className)}
      {...props}
    />
  );
}

// Enhanced Form Message Component with animation support
function FormMessage({ className, ...props }: React.ComponentProps<'p'>) {
  const { error, formMessageId } = useFormField();
  const body = error ? String(error) : props.children;

  if (!body) {
    return null;
  }

  return (
    <p
      data-slot="form-message"
      id={formMessageId}
      role="alert"
      aria-live="polite"
      className={cn(styles.message, className)}
      {...props}
    >
      {body}
    </p>
  );
}

// Enhanced base field props
type BaseFieldProps = {
  name: string;
  label: string;
  description?: string;
  optional?: boolean;
  disabled?: boolean;
  hidden?: boolean;
  className?: string;
  // `any`: field names are plain strings, so the validated value's type is unknown here.
  validators?: {
    onChange?: (opts: { value: any }) => string | undefined;
    onChangeAsync?: (opts: { value: any }) => Promise<string | undefined>;
    onBlur?: (opts: { value: any }) => string | undefined;
    onBlurAsync?: (opts: { value: any }) => Promise<string | undefined>;
    onSubmit?: (opts: { value: any }) => string | undefined;
    onSubmitAsync?: (opts: { value: any }) => Promise<string | undefined>;
    onChangeAsyncDebounceMs?: number;
    onBlurAsyncDebounceMs?: number;
    onChangeListenTo?: string[];
  };
  asyncDebounceMs?: number;
};

// Enhanced error message extraction with better support for different error types
// `any`: accepts every error shape a validator can return and narrows it below.
function extractErrorMessage(error: any): string {
  if (!error) return 'Eingabe ungültig';

  // If it's already a string, return it
  if (typeof error === 'string') return error;

  // Handle arrays of errors (return first one)
  if (Array.isArray(error) && error.length > 0) {
    return extractErrorMessage(error[0]);
  }

  // Handle error objects
  if (error && typeof error === 'object') {
    // Check for message property first
    if ('message' in error && typeof error.message === 'string') {
      return error.message;
    }

    // Handle Zod error with issues array
    if ('issues' in error && Array.isArray(error.issues) && error.issues.length > 0) {
      const issue = error.issues[0];
      if (issue && typeof issue === 'object' && 'message' in issue) {
        return String(issue.message);
      }
    }

    // Handle TanStack Form validation errors
    if ('type' in error && 'message' in error) {
      return String(error.message);
    }

    // Handle nested error structures
    if ('error' in error) {
      return extractErrorMessage(error.error);
    }

    // Handle validation error with code and message
    if ('code' in error && 'message' in error) {
      return String(error.message);
    }

    // Last resort: try toString if it exists and isn't default object toString
    if (typeof error.toString === 'function') {
      const stringified = error.toString();
      if (stringified !== '[object Object]' && stringified !== '[object Object object Object]') {
        return stringified;
      }
    }
  }

  return 'Eingabe ungültig';
}

// Enhanced Input Field Component
export function InputField({
  name,
  label,
  placeholder,
  type = 'text',
  description,
  optional = false,
  disabled = false,
  hidden = false,
  className,
  validators,
  asyncDebounceMs,
  ...props
}: BaseFieldProps & {
  placeholder?: string;
  type?: string;
} & Omit<React.ComponentProps<'input'>, 'name' | 'type'>) {
  if (hidden) return null;

  return (
    <FormField
      name={name}
      validators={validators}
      asyncDebounceMs={asyncDebounceMs}
      renderFieldAction={({ value, onChange, onBlur }) => (
        <FormItem className={className}>
          <FormLabel>
            {label}
            {optional && <span className={styles.hint}>(optional)</span>}
          </FormLabel>
          <FormControl>
            <Input
              type={type}
              placeholder={placeholder}
              value={value ?? ''}
              onChange={(e) => onChange(e.target.value)}
              onBlur={onBlur}
              disabled={disabled}
              {...props}
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// Enhanced Textarea Field Component
export function TextareaField({
  name,
  label,
  placeholder,
  description,
  optional = false,
  disabled = false,
  hidden = false,
  rows = 3,
  className,
  validators,
  asyncDebounceMs,
  ...props
}: BaseFieldProps & {
  placeholder?: string;
  rows?: number;
} & Omit<React.ComponentProps<'textarea'>, 'name'>) {
  if (hidden) return null;

  return (
    <FormField
      name={name}
      validators={validators}
      asyncDebounceMs={asyncDebounceMs}
      renderFieldAction={({ value, onChange, onBlur }) => (
        <FormItem className={className}>
          <FormLabel>
            {label}
            {optional && <span className={styles.hint}>(optional)</span>}
          </FormLabel>
          <FormControl>
            <Textarea
              placeholder={placeholder}
              value={value ?? ''}
              onChange={(e) => onChange(e.target.value)}
              onBlur={onBlur}
              disabled={disabled}
              rows={rows}
              {...props}
            />
          </FormControl>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// Enhanced Select Field Component
export function SelectField({
  name,
  label,
  placeholder,
  options,
  description,
  optional = false,
  disabled = false,
  hidden = false,
  className,
  validators,
  asyncDebounceMs,
}: BaseFieldProps & {
  placeholder?: string;
  options: { value: string; label: string; disabled?: boolean }[];
}) {
  if (hidden) return null;

  return (
    <FormField
      name={name}
      validators={validators}
      asyncDebounceMs={asyncDebounceMs}
      renderFieldAction={({ value, onChange }) => (
        <FormItem className={className}>
          <FormLabel>
            {label}
            {optional && <span className={styles.hint}>(optional)</span>}
          </FormLabel>
          <Select
            value={value ?? ''}
            onValueChange={onChange}
            disabled={disabled}
            // Without `items` the trigger shows the raw value instead of its label.
            items={options}
          >
            <FormControl>
              <SelectTrigger>
                <SelectValue placeholder={placeholder} />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((option) => (
                <SelectItem
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                >
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {description && <FormDescription>{description}</FormDescription>}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

// Form Subscribe Component for selective re-renders
// `any`: the selector reads the untyped form state (see FormContextValue).
export function FormSubscribe<TSelected = any>({
  selectorAction,
  renderAction,
}: {
  selectorAction: (state: any) => TSelected;
  renderAction: (selected: TSelected) => React.ReactNode;
}) {
  const { form } = useFormContext();
  const [selected, setSelected] = React.useState(() => selectorAction(form.state));

  React.useEffect(() => {
    const { unsubscribe } = form.store.subscribe(() => {
      setSelected(selectorAction(form.state));
    });

    return unsubscribe;
  }, [form, selectorAction]);

  return <>{renderAction(selected)}</>;
}
