import type { CSSProperties, ReactNode } from "react";
import type { Color, PieceSymbol } from "../lib/chess";

const BASE = <path d="M11 39.5v-3c0-1.7 1.3-3 3-3h17c1.7 0 3 1.3 3 3v3z" />;

/** Drawn for Omnify, on a square of 45 by 45. Lines that aren't filled are details. */
const SHAPES: Record<PieceSymbol, ReactNode> = {
  p: (
    <>
      <path d="M19.3 21c0 5-1.8 9-5.3 12.5h17c-3.5-3.5-5.3-7.5-5.3-12.5z" />
      <circle cx="22.5" cy="13.5" r="5.7" />
      <rect x="15.5" y="18.8" width="14" height="3.6" rx="1.8" />
      {BASE}
    </>
  ),
  r: (
    <>
      <path d="M16.3 18.5h12.4l1.8 15h-16z" />
      <path d="M11.8 6.5h5.3v3.4h2.8V6.5h5.2v3.4h2.8V6.5h5.3v8.8L29.6 19H15.4l-3.6-3.7z" />
      <path d="M15.4 19h14.2" />
      {BASE}
    </>
  ),
  b: (
    <>
      <path d="M18.6 29.5h7.8l3.1 4h-14z" />
      <path d="M22.5 10c5.2 3.6 8.3 7.6 8.3 12 0 3-1.8 5-4.3 6h-8c-2.5-1-4.3-3-4.3-6 0-4.4 3.1-8.4 8.3-12z" />
      <circle cx="22.5" cy="7.6" r="2.6" />
      <rect x="15.8" y="26.8" width="13.4" height="3.2" rx="1.6" />
      <path d="M26 15.5 21.5 21" fill="none" />
      {BASE}
    </>
  ),
  n: (
    <>
      <path d="M14.2 33.5c.2-6.4 6.9-8.6 7.2-13.6-2.2.5-4.2 1-5.7 2.8-1.1 1.3-2.5 2.2-4.2 1.5-1.9-.8-2.7-2.5-1.9-4.3 1.6-3.4 3.7-5.4 4.9-8.4.6-1.5 1.3-2.5 2.5-3.5L16.5 4l5.3 3.2C29.6 7.6 33.4 14.5 33 23c-.2 4.2-1 7-1.3 10.5z" />
      <path d="M26.3 11.5c2.6 2.8 3.6 6.5 3.3 11" fill="none" />
      <circle cx="17.8" cy="13.4" r="0.9" />
      {BASE}
    </>
  ),
  q: (
    <>
      <path d="m9.3 13.5 4.4 15h17.6l4.4-15-7 6.6-6.2-10.6-6.2 10.6z" />
      <path d="M13.7 28.5h17.6l-1.5 5H15.2z" />
      <circle cx="9.3" cy="11.8" r="2.4" />
      <circle cx="22.5" cy="8" r="2.6" />
      <circle cx="35.7" cy="11.8" r="2.4" />
      {BASE}
    </>
  ),
  k: (
    <>
      <path d="M22.5 4v8.5M18.9 7.2h7.2" strokeWidth="4.6" />
      <path d="M22.5 4v9M18.9 7.2h7.2" strokeWidth="1.8" stroke="var(--piece)" />
      <path d="M22.5 12c2.6 0 3.9 1.6 4.3 4 5-2.7 10-.3 10 4.4 0 3.7-2.8 5.6-5.3 8.1h-18c-2.5-2.5-5.3-4.4-5.3-8.1 0-4.7 5-7.1 10-4.4.4-2.4 1.7-4 4.3-4z" />
      <path d="M13.5 28.5h18l-1.3 5H14.8z" />
      <path d="M22.5 17v7" fill="none" />
      {BASE}
    </>
  ),
};

/** Lighter on the left, as if there is a lamp. */
const SHADES: Record<Color, [string, string]> = {
  w: ["#ffffff", "#d9d6d0"],
  b: ["#6b6763", "#3f3c39"],
};
const COLORS: Record<Color, { fill: string; stroke: string }> = {
  w: { fill: "#faf9f7", stroke: "#4c4945" },
  b: { fill: "#5b5854", stroke: "#262421" },
};

interface Props {
  type: PieceSymbol;
  color: Color;
  className?: string;
}

/** The shading that every piece uses. Has to be on the page once. */
export function PieceShades() {
  return (
    <svg className="absolute size-0" aria-hidden="true">
      <defs>
        {(["w", "b"] as const).map((color) => (
          <linearGradient
            key={color}
            id={`piece-${color}`}
            gradientUnits="userSpaceOnUse"
            x1="11"
            y1="8"
            x2="35"
            y2="18"
          >
            <stop offset="0.35" stopColor={SHADES[color][0]} />
            <stop offset="1" stopColor={SHADES[color][1]} />
          </linearGradient>
        ))}
      </defs>
    </svg>
  );
}

export default function ChessPiece({ type, color, className }: Props) {
  return (
    <svg
      viewBox="2 1 41 41"
      className={className}
      aria-hidden="true"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ "--piece": COLORS[color].fill } as CSSProperties}
      fill={`url(#piece-${color})`}
      stroke={COLORS[color].stroke}
    >
      {SHAPES[type]}
    </svg>
  );
}
