import type { InputHTMLAttributes, TextareaHTMLAttributes, SelectHTMLAttributes, ReactNode } from "react";
import { useId } from "react";
import { cn } from "./cn";

export const fieldClass =
  "w-full rounded-token border border-border bg-surface px-3 py-2.5 text-sm text-text placeholder:text-muted transition-colors focus:border-primary focus:outline-none disabled:opacity-60";

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label?: string;
  hint?: string;
  error?: string;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      {label && (
        <label htmlFor={htmlFor} className="block text-sm font-medium text-text">
          {label}
        </label>
      )}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {children}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}
export function Input({ label, hint, error, className, id, ...rest }: InputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const input = <input id={fieldId} className={cn(fieldClass, error && "border-danger", className)} {...rest} />;
  if (!label && !hint && !error) return input;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fieldId}>
      {input}
    </Field>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  hint?: string;
  error?: string;
}
export function Textarea({ label, hint, error, className, id, ...rest }: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const ta = <textarea id={fieldId} className={cn(fieldClass, "resize-none", error && "border-danger", className)} {...rest} />;
  if (!label && !hint && !error) return ta;
  return (
    <Field label={label} hint={hint} error={error} htmlFor={fieldId}>
      {ta}
    </Field>
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
}
export function Select({ label, hint, className, id, children, ...rest }: SelectProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const select = (
    <select id={fieldId} className={cn(fieldClass, "cursor-pointer", className)} {...rest}>
      {children}
    </select>
  );
  if (!label && !hint) return select;
  return (
    <Field label={label} hint={hint} htmlFor={fieldId}>
      {select}
    </Field>
  );
}
