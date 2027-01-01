import {
  memo,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import {
  faceOf,
  readMove,
  STICKERS,
  turnToward,
  type Cube,
  type Face,
  type Vector,
} from "../lib/cube";
import type { Turning } from "./useCubePlayer";

export const CUBE_COLORS: Record<Face, string> = {
  U: "#ffd21f",
  R: "#ff7d1a",
  F: "#16a75c",
  D: "#f7f8f9",
  L: "#d92b2b",
  B: "#1f66d6",
};
export const HIDDEN_COLOR = "#747c85";

const TURN_MS = 260;
const START_VIEW = { x: -27, y: -34 };
/** How far to drag, in pixels, before it is clear which way. */
const DRAG_START = 10;

const FACE_TRANSFORM: Record<Face, string> = {
  U: "rotateX(90deg)",
  D: "rotateX(-90deg)",
  F: "",
  B: "rotateY(180deg)",
  R: "rotateY(90deg)",
  L: "rotateY(-90deg)",
};

/** The small cubes, each with the places of its stickers. */
const PIECES = [-1, 0, 1].flatMap((x) =>
  [-1, 0, 1].flatMap((y) =>
    [-1, 0, 1].flatMap((z) => {
      const places = STICKERS.flatMap(({ position }, place) =>
        position[0] === x && position[1] === y && position[2] === z ? [place] : [],
      );
      return places.length ? [{ position: [x, y, z] as Vector, places }] : [];
    }),
  ),
);

/** The turn of a layer on screen, where y points down. */
function rotationOf(move: string) {
  const { axis, clockwise, amount } = readMove(move);
  const quarters = amount === 3 ? -1 : amount;
  const degrees = quarters * 90 * (clockwise ? 1 : -1) * (axis === 1 ? -1 : 1);
  const around = [0, 1, 2].map((index) => (index === axis ? 1 : 0)).join(", ");
  return { from: `rotate3d(${around}, 0deg)`, to: `rotate3d(${around}, ${degrees}deg)` };
}

interface Props {
  cube: Cube;
  turning: Turning | null;
  onTurned: (id: number) => void;
  /** Left out if the cube can't be turned by hand. */
  onTurn?: (move: string) => void;
  /** Whether a sticker has its color, by where it belongs. */
  shows: (sticker: number) => boolean;
  /** How many times faster than normal. */
  speed: number;
}

/** Drag a sticker to turn its layer, and anything else to look from another side. */
function Cube3D({ cube, turning, onTurned, onTurn, shows, speed }: Props) {
  const scene = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(START_VIEW);
  const drag = useRef<{ x: number; y: number; place: number | null; looking: boolean } | null>(null);
  const finished = useRef(onTurned);

  useLayoutEffect(() => {
    finished.current = onTurned;
  });

  const id = turning?.id;
  const move = turning?.move;
  useLayoutEffect(() => {
    if (!move || id === undefined || !scene.current) return;
    const { axis, layers, amount } = readMove(move);
    const { from, to } = rotationOf(move);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = still ? 1 : (TURN_MS * (amount === 2 ? 1.4 : 1)) / speed;
    const animations = [...scene.current.children].flatMap((element, index) =>
      layers.includes(PIECES[index].position[axis])
        ? [
            element.animate([{ transform: from }, { transform: to }], {
              duration,
              easing: "ease-in-out",
              fill: "forwards",
            }),
          ]
        : [],
    );
    animations[0].onfinish = () => finished.current(id);
    // The new colors appear in the same moment as the layers jump back.
    return () => animations.forEach((animation) => animation.cancel());
    // A new speed counts from the next turn.
  }, [id, move]);

  /** Where a direction points on screen. */
  function onScreen([x, y, z]: Vector) {
    const turnX = (view.x * Math.PI) / 180;
    const turnY = (view.y * Math.PI) / 180;
    const depth = -x * Math.sin(turnY) + z * Math.cos(turnY);
    return {
      x: x * Math.cos(turnY) + z * Math.sin(turnY),
      y: -y * Math.cos(turnX) - depth * Math.sin(turnX),
    };
  }

  function press(event: PointerEvent<HTMLDivElement>) {
    if (event.button) return;
    const sticker = (event.target as Element).closest<HTMLElement>("[data-place]");
    event.currentTarget.setPointerCapture(event.pointerId);
    const place = sticker && onTurn ? Number(sticker.dataset.place) : null;
    drag.current = { x: event.clientX, y: event.clientY, place, looking: place === null };
  }

  function follow(event: PointerEvent<HTMLDivElement>) {
    const from = drag.current;
    if (!from) return;
    const right = event.clientX - from.x;
    const down = event.clientY - from.y;
    if (from.looking) {
      drag.current = { ...from, x: event.clientX, y: event.clientY };
      setView((current) => ({
        x: Math.max(-90, Math.min(90, current.x - down * 0.4)),
        y: current.y + right * 0.4,
      }));
      return;
    }
    if (from.place === null || Math.hypot(right, down) < DRAG_START) return;
    const { position, normal } = STICKERS[from.place];
    const ways = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Vector[])
      .filter((axis) => axis.every((value, index) => !value || !normal[index]))
      .flatMap((axis) => [axis, axis.map((value) => -value) as unknown as Vector]);
    const match = (way: Vector) => {
      const { x, y } = onScreen(way);
      return (x * right + y * down) / (Math.hypot(x, y) || 1);
    };
    const best = ways.reduce((a, b) => (match(b) > match(a) ? b : a));
    drag.current = null;
    onTurn?.(turnToward(position, normal, best));
  }

  return (
    <div
      role="img"
      aria-label="Cube"
      className="grid size-full touch-none cursor-grab place-items-center overflow-hidden active:cursor-grabbing"
      style={{ perspective: "340cqmin", "--piece": "19cqmin" } as CSSProperties}
      onPointerDown={press}
      onPointerMove={follow}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={() => setView(START_VIEW)}
    >
      <div
        ref={scene}
        className="relative size-0 transform-3d"
        style={{ transform: `rotateX(${view.x}deg) rotateY(${view.y}deg)` }}
      >
        {PIECES.map(({ position: [x, y, z], places }) => (
          <div key={`${x}${y}${z}`} className="absolute transform-3d">
            <div
              className="absolute transform-3d"
              style={{
                transform: `translate3d(calc(var(--piece) * ${x}), calc(var(--piece) * ${-y}), calc(var(--piece) * ${z}))`,
              }}
            >
              {(Object.keys(FACE_TRANSFORM) as Face[]).map((face) => {
                const place = places.find((other) => STICKERS[other].face === face);
                return (
                  <div
                    key={face}
                    data-place={place}
                    className="absolute -top-[calc(var(--piece)/2)] -left-[calc(var(--piece)/2)] size-(--piece) rounded-[3%] bg-[#15181b] p-[calc(var(--piece)*0.045)] backface-hidden"
                    style={{
                      transform: `${FACE_TRANSFORM[face]} translateZ(calc(var(--piece) / 2))`,
                    }}
                  >
                    {place !== undefined && (
                      <div
                        className="size-full rounded-[14%] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.18)]"
                        style={{
                          background: shows(cube[place])
                            ? CUBE_COLORS[faceOf(cube[place])]
                            : HIDDEN_COLOR,
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default memo(Cube3D);
