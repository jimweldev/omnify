const SIDES = [
  ["R", "Right"],
  ["L", "Left"],
  ["U", "Up"],
  ["D", "Down"],
  ["F", "Front"],
  ["B", "Back"],
];
const WHOLE_CUBE = [
  ["x", "Like R"],
  ["y", "Like U"],
  ["z", "Like F"],
];

export default function CubeNotation({ onMove }: { onMove: (move: string) => void }) {
  const table = (rows: string[][]) => (
    <ul className="space-y-1.5">
      {rows.map(([letter, name]) => (
        <li key={letter} className="grid grid-cols-4 items-center gap-1.5">
          <span className="text-muted">{name}</span>
          {[letter, `${letter}'`, `${letter}2`].map((move) => (
            <button
              key={move}
              type="button"
              className="rounded-md border border-line py-1.5 font-display font-semibold hover:bg-hover"
              onClick={() => onMove(move)}
            >
              {move}
            </button>
          ))}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-3 p-4 text-sm leading-relaxed">
      <p>
        A letter turns that side clockwise, as if you look straight at it. An apostrophe means the
        other way around, and a 2 means half a turn. Press a move to see it.
      </p>
      {table(SIDES)}
      <h2 className="pt-2 font-display text-base font-semibold">The whole cube</h2>
      <p>Small x, y and z turn the cube in your hands, without turning a layer.</p>
      {table(WHOLE_CUBE)}
    </div>
  );
}
