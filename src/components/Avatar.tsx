import type { Person } from "../lib/family";

const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words[words.length - 1] : "";
  return [words[0], last].map((word) => Array.from(word)[0] ?? "").join("").toUpperCase();
};

interface Props {
  person: Pick<Person, "name" | "photo">;
  /** In pixels. */
  size: number;
}

/** A photo, or initials without one. The name is always next to it. */
export default function Avatar({ person: { name, photo }, size }: Props) {
  return (
    <span
      aria-hidden="true"
      className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-hover font-medium text-muted"
      style={{ width: size, height: size, fontSize: size * 0.36 }}
    >
      {photo ? <img src={photo} alt="" draggable={false} className="size-full" /> : initials(name)}
    </span>
  );
}
