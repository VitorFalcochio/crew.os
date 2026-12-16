import { cloneElement, forwardRef, isValidElement, useId, type InputHTMLAttributes, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { clsx } from "clsx";
import { AlertCircle } from "lucide-react";

type ControlSize = "sm" | "md" | "lg";
const sizeClass = (size?: ControlSize) => (size && size !== "md" ? `am-input--${size}` : undefined);

export interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  controlSize?: ControlSize;
  invalid?: boolean;
  /** Ícone à esquerda (busca, e-mail...). Decorativo. */
  leadingIcon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ className, controlSize, invalid, leadingIcon, ...props }, ref) {
  const input = <input ref={ref} className={clsx("am-input", sizeClass(controlSize), className)} aria-invalid={invalid || props["aria-invalid"] || undefined} {...props} />;
  if (!leadingIcon) return input;
  return <div className="am-input-group"><span className="am-input-group__icon" aria-hidden="true">{leadingIcon}</span>{input}</div>;
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> { invalid?: boolean }

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ className, invalid, ...props }, ref) {
  return <textarea ref={ref} className={clsx("am-textarea", className)} aria-invalid={invalid || props["aria-invalid"] || undefined} {...props} />;
});

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "size"> { controlSize?: ControlSize; invalid?: boolean }

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ className, controlSize, invalid, ...props }, ref) {
  return <select ref={ref} className={clsx("am-select", sizeClass(controlSize), className)} aria-invalid={invalid || props["aria-invalid"] || undefined} {...props} />;
});

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> { label: ReactNode; hint?: ReactNode }

export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, hint, className, ...props }, ref) {
  return (
    <label className={clsx("am-check", className)}>
      <input ref={ref} type="checkbox" {...props} />
      <span>{label}{hint && <span className="am-check__hint">{hint}</span>}</span>
    </label>
  );
});

type ControlElement = ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean; invalid?: boolean; required?: boolean }>;

export interface FieldProps {
  label: ReactNode;
  /** Um único controle (Input, Select, Textarea). Recebe id, aria-describedby e estado inválido. */
  children: ControlElement;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  optional?: boolean;
  className?: string;
}

/** Rótulo + controle + ajuda + erro, com associação acessível automática. */
export function Field({ label, children, hint, error, required, optional, className }: FieldProps) {
  const generated = useId();
  if (!isValidElement(children)) throw new Error("Field espera um único controle como filho.");
  const id = children.props.id ?? `am-field-${generated}`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [children.props["aria-describedby"], hintId, errorId].filter(Boolean).join(" ") || undefined;
  const control = cloneElement(children, { id, "aria-describedby": describedBy, invalid: Boolean(error) || children.props.invalid, required: required || children.props.required });
  return (
    <div className={clsx("am-field", className)}>
      <label className="am-field__label" htmlFor={id}>
        {label}
        {required && <span className="am-field__required" aria-hidden="true">*</span>}
        {optional && !required && <span className="am-field__optional">(opcional)</span>}
      </label>
      {control}
      {hint && <p id={hintId} className="am-field__hint">{hint}</p>}
      {error && <p id={errorId} className="am-field__error" role="alert"><AlertCircle aria-hidden="true" />{error}</p>}
    </div>
  );
}
