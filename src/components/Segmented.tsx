import type { LucideIcon } from "lucide-react";

interface Props<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string; Icon: LucideIcon }[];
  onChange: (value: T) => void;
}

export default function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: Props<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex w-fit rounded-lg border border-line p-1"
    >
      {options.map((option) => (
        <label
          key={option.value}
          className="flex items-center gap-2 rounded-md px-3 py-1 text-sm font-medium text-muted hover:text-ink has-checked:bg-ink has-checked:text-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
        >
          <input
            type="radio"
            name={label}
            className="sr-only"
            checked={value === option.value}
            onChange={() => onChange(option.value)}
          />
          <option.Icon size={15} strokeWidth={2} aria-hidden="true" />
          {option.label}
        </label>
      ))}
    </div>
  );
}
