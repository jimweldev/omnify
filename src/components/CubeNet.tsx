import { applyMoves, faceOf, SOLVED, type Face } from "../lib/cube";
import { CUBE_COLORS } from "./Cube3D";

/** Scrambles are done with white on top, so the 3D cube is upside down here. */
const COLORS: Record<Face, string> = {
  U: CUBE_COLORS.D,
  R: CUBE_COLORS.L,
  F: CUBE_COLORS.F,
  D: CUBE_COLORS.U,
  L: CUBE_COLORS.R,
  B: CUBE_COLORS.B,
};

/** Where each face is, counted in faces from the top left. */
const LAYOUT: Record<Face, [x: number, y: number]> = {
  U: [1, 0],
  L: [0, 1],
  F: [1, 1],
  R: [2, 1],
  B: [3, 1],
  D: [1, 2],
};
const CELL = 10;
const FACE_STEP = 3 * CELL + 3;

/** What the cube looks like after a scramble, folded open. */
export default function CubeNet({ scramble }: { scramble: string[] }) {
  return (
    <svg
      role="img"
      aria-label="The scrambled cube, folded open"
      viewBox={`-1 -1 ${4 * FACE_STEP - 1} ${3 * FACE_STEP - 1}`}
      className="w-60"
    >
      {applyMoves(SOLVED, scramble).map((sticker, place) => {
        const [x, y] = LAYOUT[faceOf(place)];
        return (
          <rect
            key={place}
            x={x * FACE_STEP + (place % 3) * CELL}
            y={y * FACE_STEP + Math.floor((place % 9) / 3) * CELL}
            width={CELL}
            height={CELL}
            fill={COLORS[faceOf(sticker)]}
            stroke="#15181b"
          />
        );
      })}
    </svg>
  );
}
