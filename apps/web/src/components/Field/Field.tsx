import clsx from "clsx";
import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";

import { Label } from "../Text/Text";
import styles from "./Field.module.css";

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}

/** Label, control and message, wired together for screen readers by the caller. */
export function Field({ label, hint, error, htmlFor, className, children }: FieldProps) {
  return (
    <div className={clsx(styles.field, className)}>
      <Label as="label" {...(htmlFor ? { htmlFor } : {})}>
        {label}
      </Label>
      {children}
      {error ? (
        <span className={clsx(styles.hint, styles.error)} role="alert">
          {error}
        </span>
      ) : hint ? (
        <span className={styles.hint}>{hint}</span>
      ) : null}
    </div>
  );
}

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  /** Renders as a short, wide-tracked room code entry. */
  code?: boolean;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(
  { invalid = false, code = false, className, ...rest },
  ref,
) {
  return (
    <input
      {...rest}
      ref={ref}
      aria-invalid={invalid || undefined}
      className={clsx(styles.input, code && styles.code, invalid && styles.invalid, className)}
    />
  );
});

export interface LabelledTextInputProps extends TextInputProps {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
}

/** The common case: one label bound to one input, with an optional message. */
export function LabelledTextInput({
  label,
  hint,
  error,
  id,
  ...rest
}: LabelledTextInputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;

  return (
    <Field
      label={label}
      htmlFor={inputId}
      {...(hint ? { hint } : {})}
      {...(error ? { error } : {})}
    >
      <TextInput id={inputId} invalid={Boolean(error)} {...rest} />
    </Field>
  );
}
