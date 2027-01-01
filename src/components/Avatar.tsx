import { Asterisk, Mars, Venus, type LucideIcon } from "lucide-react";
import type { Gender, Person } from "../lib/family";

const GENDER_ICON: Record<Exclude<Gender, "unset">, LucideIcon> = {
  male: Mars,
  female: Venus,
  other: Asterisk,
};
const MAX_BADGE = 22;

const initials = (name: string) => {
  const words = name.trim().split(/\s+/);
  const last = words.length > 1 ? words[words.length - 1] : "";
  return [words[0], last].map((word) => Array.from(word)[0] ?? "").join("").toUpperCase();
};

interface Props {
  person: Pick<Person, "name" | "photo" | "gender">;
  /** In pixels. */
  size: number;
}

/**
 * A photo, or initials without one, with the color and symbol of the gender. The name is always
 * next to it.
 */
export default function Avatar({ person: { name, photo, gender }, size }: Props) {
  const Icon = gender === "unset" ? null : GENDER_ICON[gender];
  const badge = Math.min(MAX_BADGE, Math.round(size * 0.44));
  return (
    <span
      aria-hidden="true"
      data-gender={gender}
      className="relative shrink-0"
      style={{ width: size, height: size }}
    >
      <span
        className={`grid size-full place-items-center overflow-hidden rounded-full bg-(--gender-soft,var(--hover)) font-medium text-(--gender,var(--muted)) ${
          Icon ? "border-2 border-(--gender)" : ""
        }`}
        style={{ fontSize: size * 0.34 }}
      >
        {photo ? (
          <img src={photo} alt="" draggable={false} className="size-full object-cover" />
        ) : (
          initials(name)
        )}
      </span>
      {Icon && (
        <span
          className="absolute -right-1 -bottom-1 grid place-items-center rounded-full bg-(--gender) text-surface ring-2 ring-surface"
          style={{ width: badge, height: badge }}
        >
          <Icon size={badge * 0.72} strokeWidth={3} />
        </span>
      )}
    </span>
  );
}
