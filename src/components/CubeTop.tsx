import { faceOf, STICKERS, type Cube } from "../lib/cube";
import { CUBE_COLORS } from "./Cube3D";

const CELL = 10;
/** How wide the sides are, which are seen at an angle. */
const SIDE = 4;

/** Where the stickers of the top layer are when looking down on it, with the front at the bottom. */
const SHAPES = STICKERS.flatMap(({ face, position: [x, y, z] }, place) => {
  if (y !== 1) return [];
  const left = SIDE + (x + 1) * CELL;
  const top = SIDE + (z + 1) * CELL;
  const end = SIDE + 3 * CELL;
  const shape = {
    U: { x: left, y: top, width: CELL, height: CELL },
    B: { x: left, y: 0, width: CELL, height: SIDE },
    F: { x: left, y: end, width: CELL, height: SIDE },
    L: { x: 0, y: top, width: SIDE, height: CELL },
    R: { x: end, y: top, width: SIDE, height: CELL },
    D: null,
  }[face];
  return shape ? [{ place, shape }] : [];
});
const SIZE = 3 * CELL + 2 * SIDE;

/** Where the yellow of the top layer is, looking down on it. */
export default function CubeTop({ cube }: { cube: Cube }) {
  return (
    <svg aria-hidden="true" viewBox={`-1 -1 ${SIZE + 2} ${SIZE + 2}`} className="size-16 shrink-0">
      {SHAPES.map(({ place, shape }) => (
        <rect
          key={place}
          {...shape}
          fill={faceOf(cube[place]) === "U" ? CUBE_COLORS.U : "#4a5057"}
          stroke="#15181b"
        />
      ))}
    </svg>
  );
}
