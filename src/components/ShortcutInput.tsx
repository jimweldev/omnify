import { useState, type KeyboardEvent } from "react";

const MODIFIER_CODE = /^(Control|Shift|Alt|Meta)/;

/** Returns null until a full shortcut is pressed. Needs Ctrl, Alt or the Windows key. */
function readShortcut(event: KeyboardEvent): string | null {
  if (!event.code || MODIFIER_CODE.test(event.code)) return null;
  if (!event.ctrlKey && !event.altKey && !event.metaKey) return null;
  return [
    event.ctrlKey && "Ctrl",
    event.altKey && "Alt",
    event.shiftKey && "Shift",
    event.metaKey && "Super",
    event.code.replace(/^(Key|Digit)/, ""),
  ]
    .filter(Boolean)
    .join("+");
}

interface Props {
  value: string;
  onChange: (keys: string) => void;
}

export default function ShortcutInput({ value, onChange }: Props) {
  const [recording, setRecording] = useState(false);

  function handleKeyDown(event: KeyboardEvent) {
    if (!recording || event.code === "Tab") return;
    event.preventDefault();
    if (event.code === "Escape") {
      setRecording(false);
      return;
    }
    const keys = readShortcut(event);
    if (keys) {
      setRecording(false);
      onChange(keys);
    }
  }

  return (
    <button
      type="button"
      onClick={() => setRecording(true)}
      onKeyDown={handleKeyDown}
      onKeyUp={(event) => recording && event.preventDefault()}
      onBlur={() => setRecording(false)}
      aria-label={recording ? "Press the new shortcut" : `Change shortcut, now ${value}`}
      className={`flex h-10 min-w-44 items-center justify-center gap-1.5 rounded-lg border px-2 text-sm ${
        recording ? "border-ink" : "border-line hover:bg-hover"
      }`}
    >
      {recording
        ? "Press new keys…"
        : value.split("+").map((key) => (
            <kbd
              key={key}
              className="rounded border border-b-2 border-line bg-chrome px-2 py-0.5 font-sans text-xs font-medium"
            >
              {key}
            </kbd>
          ))}
    </button>
  );
}
