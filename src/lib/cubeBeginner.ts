import { applyMoves, SOLVED, STICKERS, type Cube } from "./cube";

export const SEXY = "R U R' U'";
export const INSERT_RIGHT = "R' F R F' R U R'";
export const INSERT_LEFT = "L F' L' F L' U' L";
export const YELLOW_CROSS = "F R U R' U' F'";
export const ALIGN_EDGES = "R U R' U R U2 R'";
export const LEFTY = "L' U R U' L U R'";
export const RIGHTY = "R U' L' U R' U' L";
export const AB_PERM = "x R2 D2 R U R' D2 R U' R x'";

export interface Demo {
  label: string;
  moves: string;
  /** How often to do the moves. Once if left out. */
  times?: number;
  /** What would still solve the cube after that. Left out if it is solved. */
  then?: string;
}

export interface BeginnerStep {
  title: string;
  goal: string;
  how: string[];
  /** Played on the cube. */
  demos: Demo[];
  /** Whether the demos have a picture of the top. */
  hasPictures?: boolean;
  /** Which stickers have their color. The others don't matter yet, and are gray. */
  shows: (sticker: number) => boolean;
}

/** How many of a small cube's directions are in the middle: 2 for a center, 1 for an edge. */
const middles = (sticker: number) =>
  STICKERS[sticker].position.filter((value) => value === 0).length;
const isCenter = (sticker: number) => middles(sticker) === 2;
const isEdge = (sticker: number) => middles(sticker) === 1;
const isYellow = (sticker: number) => STICKERS[sticker].face === "U";
const height = (sticker: number) => STICKERS[sticker].position[1];

export const BEGINNER_STEPS: BeginnerStep[] = [
  {
    title: "White cross",
    goal: "Put the four white edges around the white center, without any algorithm.",
    how: [
      "Hold yellow on top, and keep it there until the cube is solved.",
      "Bring the four white edges up around the yellow center.",
      "Turn the top until the side color of an edge matches the center below it. Then turn that side twice.",
      "Do the same for the other three.",
    ],
    demos: [{ label: "From the yellow center to the cross", moves: "F2 R2 B2 L2" }],
    shows: (sticker) => isCenter(sticker) || (isEdge(sticker) && height(sticker) === -1),
  },
  {
    title: "First layer",
    goal: "Put in the white corners with one short algorithm, called the sexy move.",
    how: [
      "Find a white corner on top. Turn the top until it is above its place, between the two centers with its other colors.",
      "Hold that place at the front right.",
      "Repeat the sexy move until the corner is in, with white at the bottom.",
      "Is a white corner in the wrong place, or turned wrong? Hold it at the front right and do the sexy move once to take it out.",
    ],
    demos: [
      { label: "White on the right", moves: SEXY },
      { label: "White on top", moves: SEXY, times: 3 },
      { label: "White in front", moves: SEXY, times: 5 },
    ],
    shows: (sticker) => isCenter(sticker) || height(sticker) === -1,
  },
  {
    title: "Second layer",
    goal: "Put in the four edges without yellow. It is a sledgehammer and an insert.",
    how: [
      "Find an edge on top without yellow. Hold the cube so that its top color matches the front center.",
      "Turn the top until the edge is at the back.",
      "If its other color matches the right center, do the right one. If it matches the left center, do the left one.",
      "Is an edge in the wrong place, or turned wrong? Hold it at the front right and do the right one once to take it out.",
    ],
    demos: [
      { label: "To the right", moves: INSERT_RIGHT },
      { label: "To the left", moves: INSERT_LEFT },
    ],
    shows: (sticker) => isCenter(sticker) || height(sticker) < 1,
  },
  {
    title: "Yellow cross",
    goal: "Repeat one algorithm until there is a yellow cross on top.",
    how: [
      "Only look at the yellow edges on top.",
      "A line: hold it from left to right, and do it once.",
      "An L: hold it at the back and the left, and do it twice.",
      "A dot, with only the center: do it once, and you get an L at the front and the right. Turn the top twice, and do it twice more.",
    ],
    demos: [
      { label: "From a line", moves: YELLOW_CROSS },
      { label: "From an L", moves: YELLOW_CROSS, times: 2 },
      { label: "From a dot", moves: `${YELLOW_CROSS} U2 ${YELLOW_CROSS} ${YELLOW_CROSS}` },
    ],
    shows: (sticker) =>
      height(sticker) < 1 || isCenter(sticker) || (isEdge(sticker) && isYellow(sticker)),
  },
  {
    title: "Align the edges",
    goal: "Match the sides of the yellow cross with the centers.",
    how: [
      "Turn the top until at least two edges match their centers. If all four do, go on to the next step.",
      "Two next to each other: hold them at the back and the right, do the algorithm, and turn the top until all four match.",
      "Two opposite each other: do it once from any side, and look again.",
    ],
    demos: [{ label: "Two next to each other", moves: `${ALIGN_EDGES} U` }],
    shows: (sticker) => height(sticker) < 1 || isCenter(sticker) || isEdge(sticker),
  },
  {
    title: "OLL: yellow corners",
    goal: "Get a fish, with one yellow corner on top. Then solve the fish.",
    how: [
      "No fish yet? Hold the cube like one of the first five cases, and do the lefty one. You get a fish.",
      "Hold the fish like one of the last two cases. If its yellow corner is at the front right and the front left corner has yellow in front, do the lefty one.",
      "If not, hold its yellow corner at the front left. Now the front right corner has yellow in front, and you do the righty one.",
      "At the end, turn the top until the edges match their centers again.",
    ],
    demos: [
      { label: "Case 1, to a fish", moves: LEFTY, then: LEFTY },
      { label: "Case 2, to a fish", moves: LEFTY, then: `U ${LEFTY}` },
      { label: "Case 3, to a fish", moves: LEFTY, then: `U2 ${RIGHTY}` },
      { label: "Case 4, to a fish", moves: LEFTY, then: `U' ${RIGHTY}` },
      { label: "Case 5, to a fish", moves: LEFTY, then: `U ${RIGHTY}` },
      { label: "Fish, lefty", moves: LEFTY },
      { label: "Fish, righty", moves: RIGHTY },
    ],
    hasPictures: true,
    shows: (sticker) => height(sticker) < 1 || isYellow(sticker),
  },
  {
    title: "PLL: last corners",
    goal: "Repeat the Ab perm until the cube is solved.",
    how: [
      "Find a corner that is already in its place, and hold it at the front left.",
      "Do the Ab perm once or twice, until the cube is solved.",
      "Is no corner in its place? Do it once from any side, and look again.",
      "The x at the start tilts the cube back, so that the front is on top. The x' at the end puts it back.",
    ],
    demos: [{ label: "Ab perm", moves: AB_PERM }],
    shows: () => true,
  },
];

export const movesOf = ({ moves, times = 1 }: Demo) =>
  Array<string[]>(times).fill(moves.split(" ")).flat();

const invertMove = (move: string) =>
  move.endsWith("2") ? move : move.endsWith("'") ? move[0] : `${move}'`;

/** The cube before a demo. */
export const startOf = (demo: Demo): Cube => {
  const all = [...movesOf(demo), ...(demo.then?.split(" ") ?? [])];
  return applyMoves(SOLVED, all.map(invertMove).reverse());
};
