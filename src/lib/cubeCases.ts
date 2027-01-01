import { applyMoves, held, invert, parse, SOLVED, STICKERS, type Cube } from "./cube";

export type Stage = "F2L" | "OLL" | "PLL";

export interface Case {
  /** Such as "OLL 21". Progress is saved with it, so it must stay the same. */
  id: string;
  stage: Stage;
  group: string;
  algorithm: string;
  /** What to do when only part of the last layer counts, as in the two-look method. */
  only?: "edges" | "corners";
}

/** Each slot case, for the one in front on the right. Found by computer, without turning the cube. */
const F2L: [group: string, algorithms: string[]][] = [
  ["Both on top", [
    "R U R'",
    "F' U F",
    "R U2 R'",
    "F' U' F",
    "R U R' U' R U2 R'",
    "F' U2 F U' R U R'",
    "R U2 R' U F' U' F",
    "F' U' F U2 F' U F",
    "R U R' U R U R'",
    "R U' R' U R U R'",
    "F' U F U2 R U R'",
    "F' U2 F U2 F' U F",
    "R U' R' U F' U' F",
    "R U2 R' U' R U2 R'",
    "R U' R' U2 F' U' F",
    "F' U F U' F' U' F",
    "F' U' F R U R'",
    "R U R' F' U' F",
    "R U2 R2 F R F'",
    "F' U2 F U' F' U F",
    "F' U2 F U F' U' F",
    "R U2 R' U' R U R'",
    "F R' F' R U R U R'",
    "R' F R F' U' F' U' F",
  ]],
  ["Edge in the slot", [
    "F' U2 F R U R'",
    "R U R' U' F' U F",
    "F' U' F U2 R U2 R'",
    "R U2 R' U R U R'",
    "R U' R' U' R U2 R'",
    "R2 U R2 U R2 U2 R2",
  ]],
  ["Corner in the slot", [
    "F' U F R U R'",
    "F' U2 F R U2 R'",
    "R U2 R' F' U2 F",
    "R U' R' F' U' F",
    "F' U F U2 R U2 R'",
    "R U' R' U' F' U F",
  ]],
  ["Both in the slot", [
    "R U' R' F' U F U2 F' U' F",
    "F' U F R U' R' U2 R U R'",
    "R U' R' U R U2 R2 F R F'",
    "R U2 R' U2 R U2 R' U' R U R'",
    "F' U' F U2 F' U2 F U' R U R'",
  ]],
];

/** In the usual order, so the numbers match other lists. */
const OLL: [algorithm: string, group: string][] = [
  ["R U2 R2 F R F' U2 R' F R F'", "Dot"],
  ["r U r' U2 r U2 R' U2 R U' r'", "Dot"],
  ["r' R2 U R' U r U2 r' U M'", "Dot"],
  ["M U' r U2 r' U' R U' R' M'", "Dot"],
  ["l' U2 L U L' U l", "Square"],
  ["r U2 R' U' R U' r'", "Square"],
  ["r U R' U R U2 r'", "Small lightning"],
  ["l' U' L U' L' U2 l", "Small lightning"],
  ["R U R' U' R' F R2 U R' U' F'", "Fish"],
  ["R U R' U R' F R F' R U2 R'", "Fish"],
  ["r U R' U R' F R F' R U2 r'", "Small lightning"],
  ["M' R' U' R U' R' U2 R U' R r'", "Small lightning"],
  ["F U R U' R2 F' R U R U' R'", "Knight"],
  ["R' F R U R' F' R F U' F'", "Knight"],
  ["l' U' l L' U' L U l' U l", "Knight"],
  ["r U r' R U R' U' r U' r'", "Knight"],
  ["F R' F' R2 r' U R U' R' U' M'", "Dot"],
  ["r U R' U R U2 r2 U' R U' R' U2 r", "Dot"],
  ["r' R U R U R' U' M' R' F R F'", "Dot"],
  ["r U R' U' M2 U R U' R' U' M'", "Dot"],
  ["R U2 R' U' R U R' U' R U' R'", "Cross"],
  ["R U2 R2 U' R2 U' R2 U2 R", "Cross"],
  ["R2 D' R U2 R' D R U2 R", "Cross"],
  ["r U R' U' r' F R F'", "Cross"],
  ["F' r U R' U' r' F R", "Cross"],
  ["R U2 R' U' R U' R'", "Cross"],
  ["R U R' U R U2 R'", "Cross"],
  ["r U R' U' r' R U R U' R'", "Corners done"],
  ["R U R' U' R U' R' F' U' F R U R'", "Awkward"],
  ["F R' F R2 U' R' U' R U R' F2", "Awkward"],
  ["R' U' F U R U' R' F' R", "P shape"],
  ["L U F' U' L' U L F L'", "P shape"],
  ["R U R' U' R' F R F'", "T shape"],
  ["R U R2 U' R' F R U R U' F'", "C shape"],
  ["R U2 R2 F R F' R U2 R'", "Fish"],
  ["L' U' L U' L' U L U L F' L' F", "W shape"],
  ["F R' F' R U R U' R'", "Fish"],
  ["R U R' U R U' R' U' R' F R F'", "W shape"],
  ["L F' L' U' L U F U' L'", "Big lightning"],
  ["R' F R U R' U' F' U R", "Big lightning"],
  ["R U R' U R U2 R' F R U R' U' F'", "Awkward"],
  ["R' U' R U' R' U2 R F R U R' U' F'", "Awkward"],
  ["F' U' L' U L F", "P shape"],
  ["F U R U' R' F'", "P shape"],
  ["F R U R' U' F'", "T shape"],
  ["R' U' R' F R F' U R", "C shape"],
  ["F' L' U' L U L' U' L U F", "L shape"],
  ["F R U R' U' R U R' U' F'", "L shape"],
  ["r U' r2 U r2 U r2 U' r", "L shape"],
  ["r' U r2 U' r2 U' r2 U r'", "L shape"],
  ["F U R U' R' U R U' R' F'", "Line"],
  ["R U R' U R U' B U' B' R'", "Line"],
  ["l' U2 L U L' U' L U L' U l", "L shape"],
  ["r U2 R' U' R U R' U' R U' r'", "L shape"],
  ["R' F R U R U' R2 F' R2 U' R' U R U R'", "Line"],
  ["r' U' r U' R' U R U' R' U R r' U r", "Line"],
  ["R U R' U' M' U R U' r'", "Corners done"],
];

const PLL: [name: string, algorithm: string, group: string][] = [
  ["Aa", "x R' U R' D2 R U' R' D2 R2 x'", "Corners only"],
  ["Ab", "x R2 D2 R U R' D2 R U' R x'", "Corners only"],
  ["E", "x' R U' R' D R U R' D' R U R' D R U' R' D' x", "Corners only"],
  ["Ua", "M2 U M U2 M' U M2", "Edges only"],
  ["Ub", "M2 U' M U2 M' U' M2", "Edges only"],
  ["H", "M2 U M2 U2 M2 U M2", "Edges only"],
  ["Z", "M' U M2 U M2 U M' U2 M2 U'", "Edges only"],
  ["Ja", "x R2 F R F' R U2 r' U r U2 x'", "Neighbor corners"],
  ["Jb", "R U R' F' R U R' U' R' F R2 U' R' U'", "Neighbor corners"],
  ["T", "R U R' U' R' F R2 U' R' U' R U R' F'", "Neighbor corners"],
  ["F", "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R", "Neighbor corners"],
  ["Ra", "R U' R' U' R U R D R' U' R D' R' U2 R' U'", "Neighbor corners"],
  ["Rb", "R2 F R U R U' R' F' R U2 R' U2 R U", "Neighbor corners"],
  ["Ga", "R2 U R' U R' U' R U' R2 U' D R' U R D'", "Neighbor corners"],
  ["Gb", "R' U' R U D' R2 U R' U R U' R U' R2 D", "Neighbor corners"],
  ["Gc", "R2 U' R U' R U R' U R2 U D' R U' R' D", "Neighbor corners"],
  ["Gd", "R U R' U' D R2 U' R U' R' U R' U R2 D'", "Neighbor corners"],
  ["Y", "F R U' R' U' R U R' F' R U R' U' R' F R F'", "Opposite corners"],
  ["V", "R' U R' U' y R' F' R2 U' R' U R' F R F", "Opposite corners"],
  ["Na", "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'", "Opposite corners"],
  ["Nb", "R' U R U' R' F' U' F R U R' F R' F' R U' R", "Opposite corners"],
];

let slot = 0;
export const CASES: Case[] = [
  ...F2L.flatMap(([group, algorithms]) =>
    algorithms.map((algorithm): Case => {
      slot += 1;
      return { id: `F2L ${slot}`, stage: "F2L", group, algorithm };
    }),
  ),
  ...OLL.map(
    ([algorithm, group], index): Case => ({ id: `OLL ${index + 1}`, stage: "OLL", group, algorithm }),
  ),
  ...PLL.map(
    ([name, algorithm, group]): Case => ({ id: `${name} perm`, stage: "PLL", group, algorithm }),
  ),
];

/** Makes the yellow cross without looking at the corners. */
export const EDGE_CASES: Case[] = [
  ["Yellow line", "F R U R' U' F'"],
  ["Yellow L", "F U R U' R' F'"],
  ["Yellow dot", "F R U R' U' F' f R U R' U' f'"],
].map(([id, algorithm]) => ({
  id,
  stage: "OLL",
  group: "Yellow cross",
  algorithm,
  only: "edges",
}));

const byId = new Map([...CASES, ...EDGE_CASES].map((item) => [item.id, item]));
export const caseOf = (id: string) => byId.get(id) as Case;

/** With these 16 cases every last layer can be solved, in up to four steps. */
export const TWO_LOOK = {
  edges: EDGE_CASES,
  orient: ["OLL 21", "OLL 22", "OLL 23", "OLL 24", "OLL 25", "OLL 26", "OLL 27"].map(caseOf),
  corners: ["T perm", "Y perm"].map(caseOf),
  permute: ["Ua perm", "Ub perm", "H perm", "Z perm"].map(caseOf),
};
export const TWO_LOOK_CASES = Object.values(TWO_LOOK).flat();

/** The cube right before a case is solved, held with yellow on top and green in front. */
export function setupOf({ algorithm }: Case): Cube {
  // Some algorithms end with the cube held another way, so it has to start that way too.
  return held(applyMoves(SOLVED, invert(parse(algorithm))));
}

/** The places that matter in a stage. The others are shown in gray. */
export function isShown({ stage, only }: Case, sticker: number) {
  const { face, position } = STICKERS[sticker];
  const top = position[1] === 1;
  if (stage === "F2L") return !top;
  if (stage === "PLL") return true;
  const corner = position[0] !== 0 && position[2] !== 0;
  return !top || (face === "U" && !(only === "edges" && corner));
}
