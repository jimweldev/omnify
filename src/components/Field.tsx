import { cloneElement, useId, type ReactElement } from "react";

export const inputClass =
  "w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm select-text placeholder:text-muted aria-invalid:border-work-text";

/** What is wrong with a field, shown under it. */
export function FieldError({ id, message }: { id?: string; message: string | undefined }) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-sm text-work-text">
      {message}
    </p>
  );
}

/** Ties a field to its message for screen readers. */
export const errorProps = (id: string, message: string | undefined) =>
  message ? { "aria-invalid": true, "aria-describedby": id } : {};

interface Props {
  label: string;
  error?: string;
  /** The input. */
  children: ReactElement<object>;
}

export default function Field({ label, error, children }: Props) {
  const errorId = useId();
  return (
    <div>
      <label className="block">
        <span className="mb-1.5 block text-sm font-medium">{label}</span>
        {cloneElement(children, errorProps(errorId, error))}
      </label>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
