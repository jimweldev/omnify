interface Props {
  label: string;
  /** For a switch without visible text next to it. */
  tooltip?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export default function Switch({ label, tooltip, checked, disabled, onChange }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      data-tooltip={tooltip}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors disabled:opacity-50 ${
        checked ? "bg-ink" : "bg-line-strong"
      }`}
    >
      <span
        className={`block size-5 rounded-full bg-surface transition-transform ${
          checked ? "translate-x-5" : ""
        }`}
      />
    </button>
  );
}
