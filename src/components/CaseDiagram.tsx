import { useId } from "react";
import { faceOf, STICKERS, type Vector } from "../lib/cube";
import { isShown, setupOf, type Case } from "../lib/cubeCases";
import { CUBE_COLORS } from "./Cube3D";

const GRAY = "var(--line)";
/** A little smaller than a square, so the plastic shows between them. */
const HALF = 0.455;

const project = ([x, y, z]: Vector) => [(x - z) * 0.866, -y + (x + z) * 0.5];

/** The cube from the front right, for F2L. */
function Corner({ colorOf }: { colorOf: (place: number) => string }) {
  return (
    <svg viewBox="-2.75 -3.15 5.5 6.3" aria-hidden="true" className="size-full">
      {STICKERS.map(({ face, position, normal }, place) => {
        if (!"UFR".includes(face)) return null;
        const axis = normal.findIndex((value) => value);
        const [first, second] = [0, 1, 2].filter((other) => other !== axis);
        const points = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
          const point = [...position] as [number, number, number];
          point[axis] += 0.5 * normal[axis];
          point[first] += a * HALF;
          point[second] += b * HALF;
          return project(point).join(",");
        });
        return (
          <polygon
            key={place}
            points={points.join(" ")}
            fill={colorOf(place)}
            stroke="var(--line-strong)"
            strokeWidth="0.05"
            strokeLinejoin="round"
          />
        );
      })}
    </svg>
  );
}

/** The top layer from above with its sides folded out. PLL has arrows for where pieces go. */
function Top({
  colorOf,
  goes,
}: {
  colorOf: (place: number) => string;
  /** From which place to which, for the top stickers that move. */
  goes: [number, number][];
}) {
  const arrow = useId();
  return (
    <svg viewBox="-2.1 -2.1 4.2 4.2" aria-hidden="true" className="size-full">
      <defs>
        <marker id={arrow} viewBox="0 0 6 6" refX="4.4" refY="3" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0 0 6 3 0 6z" fill="#15181b" />
        </marker>
      </defs>
      {STICKERS.map(({ face, position: [x, y, z], normal }, place) => {
        if (y !== 1 || face === "D") return null;
        const top = face === "U";
        const width = top || normal[2] ? HALF * 2 : 0.26;
        const height = top || normal[0] ? HALF * 2 : 0.26;
        return (
          <rect
            key={place}
            x={x + normal[0] * 0.72 - width / 2}
            y={z + normal[2] * 0.72 - height / 2}
            width={width}
            height={height}
            rx="0.09"
            fill={colorOf(place)}
            stroke="var(--line-strong)"
            strokeWidth="0.04"
          />
        );
      })}
      {goes.map(([from, to]) => {
        const [x1, , z1] = STICKERS[from].position;
        const [x2, , z2] = STICKERS[to].position;
        const length = Math.hypot(x2 - x1, z2 - z1);
        const cut = 0.16 / length;
        return (
          <line
            key={from}
            x1={x1 + (x2 - x1) * cut}
            y1={z1 + (z2 - z1) * cut}
            x2={x2 - (x2 - x1) * cut}
            y2={z2 - (z2 - z1) * cut}
            stroke="#15181b"
            strokeWidth="0.11"
            markerEnd={`url(#${arrow})`}
          />
        );
      })}
    </svg>
  );
}

/** What a case looks like before its algorithm. */
export default function CaseDiagram({ item }: { item: Case }) {
  const cube = setupOf(item);
  const colorOf = (place: number) => {
    const sticker = cube[place];
    const face = faceOf(sticker);
    // In OLL only yellow matters, wherever it is.
    const shown = item.stage === "OLL" ? face === "U" && isShown(item, sticker) : isShown(item, sticker);
    return shown ? CUBE_COLORS[face] : GRAY;
  };
  if (item.stage === "F2L") return <Corner colorOf={colorOf} />;
  const goes =
    item.stage === "PLL"
      ? cube.slice(0, 9).flatMap((to, from): [number, number][] => (to === from ? [] : [[from, to]]))
      : [];
  return <Top colorOf={colorOf} goes={goes} />;
}
