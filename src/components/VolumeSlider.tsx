import { useState } from "react";

interface Props {
  value: number;
  /** Called when the user lets go, not on every step. */
  onCommit: (value: number) => void;
}

export default function VolumeSlider({ value, onCommit }: Props) {
  const [draft, setDraft] = useState(value);
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };

  return (
    <>
      <input
        type="range"
        aria-label="Chime volume"
        min={0}
        max={100}
        step={5}
        value={draft}
        onChange={(event) => setDraft(event.target.valueAsNumber)}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="w-40 accent-ink"
      />
      <span className="w-11 text-right text-sm text-muted tabular-nums">{draft}%</span>
    </>
  );
}
