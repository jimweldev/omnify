import { useId, useState } from "react";
import { z } from "zod";
import { localDate } from "../lib/family";
import { errorProps, FieldError, inputClass } from "./Field";

/** Empty, a year or a whole date, and not in the future. */
export const partialDate = z
  .string()
  .refine((date) => /^(\d{4}(-\d{2}-\d{2})?)?$/.test(date), "Enter a year, such as 1950")
  .refine((date) => date <= localDate(), "This is in the future");

interface Props {
  label: string;
  value: string;
  error: string | undefined;
  onChange: (date: string) => void;
}

/** A date of which maybe only the year is known. */
export default function PartialDate({ label, value, error, onChange }: Props) {
  const [yearOnly, setYearOnly] = useState(/^\d{4}$/.test(value));
  const id = useId();
  const shared = {
    id,
    value,
    className: inputClass,
    ...errorProps(`${id}-error`, error),
  };
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {yearOnly ? (
        <input
          {...shared}
          inputMode="numeric"
          maxLength={4}
          placeholder="Year"
          autoComplete="off"
          onChange={(event) => onChange(event.target.value.trim())}
        />
      ) : (
        <input
          {...shared}
          type="date"
          min="1000-01-01"
          max={localDate()}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
      <FieldError id={`${id}-error`} message={error} />
      <label className="mt-1.5 flex w-fit items-center gap-2 text-sm text-muted">
        <input
          type="checkbox"
          aria-label={`${label}: only the year`}
          className="size-3.5 accent-ink"
          checked={yearOnly}
          onChange={({ target: { checked } }) => {
            setYearOnly(checked);
            onChange(checked ? value.slice(0, 4) : "");
          }}
        />
        Only the year
      </label>
    </div>
  );
}
