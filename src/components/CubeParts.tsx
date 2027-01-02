export type Part = "centers" | "edges" | "corners";

const PARTS: { part: Part; title: string; text: string }[] = [
  {
    part: "centers",
    title: "6 centers",
    text: "One color each. They never change places, so they tell you which color a side will be.",
  },
  {
    part: "edges",
    title: "12 edges",
    text: "Two colors each. They sit between two corners.",
  },
  {
    part: "corners",
    title: "8 corners",
    text: "Three colors each. They are where three sides meet.",
  },
];

interface Props {
  /** The part that is shown in color, or null for the whole cube. */
  selected: Part | null;
  onSelect: (part: Part | null) => void;
}

export default function CubeParts({ selected, onSelect }: Props) {
  return (
    <div className="space-y-3 p-4 text-sm leading-relaxed">
      <p>A cube has three kinds of pieces. Press one to see where they are.</p>
      {PARTS.map(({ part, title, text }) => (
        <button
          key={part}
          type="button"
          aria-pressed={selected === part}
          className={`block w-full rounded-lg border px-3.5 py-2.5 text-left hover:bg-hover ${
            selected === part ? "border-ink" : "border-line"
          }`}
          onClick={() => onSelect(selected === part ? null : part)}
        >
          <span className="block font-medium">{title}</span>
          <span className="block text-muted">{text}</span>
        </button>
      ))}
      <p>White is opposite yellow, green opposite blue, and red opposite orange.</p>
    </div>
  );
}
