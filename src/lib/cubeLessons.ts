import { applyMoves, held, invert, parse, SOLVED, type Cube } from "./cube";

/** What is shown in color. The other stickers are gray. */
export type Focus = "all" | "centers" | "edges" | "corners" | "cross" | "slot";

export interface Demo {
  label: string;
  /** What is played on the cube. */
  moves: string;
  /** How the cube gets to where it starts. Left out, it starts so that the moves solve it. */
  setup?: string;
  focus?: Focus;
}

export type Block =
  | { text: string }
  | { heading: string }
  | { list: string[] }
  | { demo: Demo }
  /** Buttons that turn the cube. */
  | { moves: string[] }
  | { cases: string[] };

export interface Lesson {
  id: string;
  title: string;
  summary: string;
  blocks: Block[];
}

export function demoStart({ moves, setup }: Demo): Cube {
  return setup === undefined
    ? held(applyMoves(SOLVED, invert(parse(moves))))
    : applyMoves(SOLVED, parse(setup));
}

export const LESSONS: Lesson[] = [
  {
    id: "pieces",
    title: "Know your cube",
    summary: "The pieces, and what CFOP means",
    blocks: [
      {
        text: "You don't solve a cube color by color. You solve it piece by piece, layer by layer. There are three kinds of pieces.",
      },
      { demo: { label: "6 centers with one color", moves: "", setup: "", focus: "centers" } },
      { demo: { label: "12 edges with two colors", moves: "", setup: "", focus: "edges" } },
      { demo: { label: "8 corners with three colors", moves: "", setup: "", focus: "corners" } },
      {
        text: "Centers never change places, so they tell you which color each side will be. White is always opposite yellow, green opposite blue, and red opposite orange.",
      },
      { heading: "The four steps of CFOP" },
      {
        list: [
          "Cross: the four white edges, at the bottom.",
          "F2L, the first two layers: four pairs of a corner and an edge.",
          "OLL: orient the last layer, so the top is all yellow.",
          "PLL: permute the last layer, so every piece is in its place.",
        ],
      },
      {
        text: "Hold the cube with white at the bottom and yellow on top, from the first move to the last. You then see the pieces you still need, and never have to turn the cube over.",
      },
    ],
  },
  {
    id: "notation",
    title: "Read the moves",
    summary: "R, U', F2 and the others",
    blocks: [
      {
        text: "Each letter is a quarter turn of one side, clockwise as if you look straight at that side. Press them to see.",
      },
      { moves: ["R", "L", "U", "D", "F", "B"] },
      { text: "An apostrophe means the other way around, and a 2 means half a turn." },
      { moves: ["R'", "L'", "U'", "D'", "F'", "B'", "R2", "U2", "F2"] },
      {
        text: "Small letters turn two layers together. M is the middle layer between left and right, and it follows L.",
      },
      { moves: ["r", "r'", "l", "l'", "f", "f'", "M", "M'", "M2"] },
      { text: "x, y and z turn the whole cube, in the direction of R, U and F." },
      { moves: ["x", "x'", "y", "y'", "z", "z'"] },
      { heading: "Your first trigger" },
      {
        text: "R U R' U' is part of many algorithms. Practice it until your hands do it by themselves. After six times the cube is back where it started.",
      },
      {
        demo: {
          label: "R U R' U' six times",
          moves: Array(6).fill("R U R' U'").join(" "),
          setup: "",
        },
      },
    ],
  },
  {
    id: "cross",
    title: "The white cross",
    summary: "Step 1, without any algorithms",
    blocks: [
      {
        text: "Put the four white edges around the white center. The other color of each edge has to match the center next to it, or the cross is no use.",
      },
      { heading: "Start with the daisy" },
      {
        list: [
          "With yellow on top, bring the four white edges up around the yellow center.",
          "Look at the side color of one of them. Turn the top until it is above the center of that color.",
          "Turn that side twice. The edge goes down to its place.",
          "Do the same for the other three.",
        ],
      },
      { demo: { label: "From daisy to cross", moves: "F2 R2 B2 L2", focus: "cross" } },
      {
        demo: {
          label: "Line up the top first",
          moves: "U F2 U2 R2 U B2 L2",
          focus: "cross",
        },
      },
      { heading: "Then go straight to the bottom" },
      {
        text: "The daisy is easy but takes more moves. Once it feels natural, put the edges directly around the white center at the bottom. Every cross can be made in 8 moves or fewer.",
      },
      { demo: { label: "A cross in 5 moves", moves: "R' D' F L' D2", focus: "cross" } },
      {
        list: [
          "Remember the order going to the right with yellow on top: green, orange, blue, red. Edges only have to be right compared to each other. One turn of the bottom then lines up all four.",
          "Plan the cross before the first move. In competitions you get 15 seconds to look.",
          "Practice with white at the bottom from the start, even if it feels slow.",
        ],
      },
      { text: "In the Solve tab, scramble the cube and ask for the cross to see the shortest way." },
    ],
  },
  {
    id: "f2l",
    title: "F2L: the four pairs",
    summary: "Step 2, where most of the time goes",
    blocks: [
      {
        text: "Each slot between the side centers gets a white corner and the edge that goes above it. You join the two on top, and put them in together.",
      },
      {
        list: [
          "Find a white corner on top, and the edge with its two other colors.",
          "Hold the cube so that their slot is in front on the right.",
          "Hide one piece while you move the other, until they can join.",
          "Put the pair in. The other slots and the cross stay as they are.",
        ],
      },
      { heading: "Already joined" },
      { text: "The two touch and their colors match. Open the slot, move them over it, and close it." },
      { cases: ["F2L 2", "F2L 3"] },
      { heading: "Ready to join" },
      {
        text: "The corner is above its slot and its white side points to the right or to the front. Opening the slot makes them join by themselves.",
      },
      { cases: ["F2L 1", "F2L 4"] },
      { heading: "Everything else" },
      {
        text: "All other cases lead back to these four. Play a few slowly, and watch for the moment the pair joins. Try to understand them instead of learning them by heart.",
      },
      { cases: ["F2L 5", "F2L 6", "F2L 7", "F2L 8"] },
      { heading: "A piece in the wrong slot" },
      {
        text: "Hold the cube with that slot in front on the right, and take the piece out with R U R' or R U' R'. Then continue as usual.",
      },
      {
        demo: {
          label: "Take out and put back right",
          moves: "R U' R' U R U' R'",
          focus: "slot",
        },
      },
    ],
  },
  {
    id: "two-look-oll",
    title: "A yellow top in two steps",
    summary: "Step 3 with 10 algorithms instead of 57",
    blocks: [
      {
        text: "OLL makes the whole top yellow. There are 57 cases, but you can split it in two: first the edges, then the corners. That is called two-look OLL.",
      },
      { heading: "First a yellow cross" },
      {
        text: "Only look at the yellow edges. Hold a line from left to right, and an L at the back left. With just a dot, do both algorithms after each other.",
      },
      { cases: ["Yellow line", "Yellow L", "Yellow dot"] },
      { heading: "Then the corners" },
      {
        text: "Look at how many corners are yellow on top, and where the others point. Learn OLL 27 and OLL 26 first. They are called Sune and Antisune, and each undoes the other.",
      },
      { cases: ["OLL 27", "OLL 26", "OLL 21", "OLL 22", "OLL 23", "OLL 24", "OLL 25"] },
    ],
  },
  {
    id: "two-look-pll",
    title: "Finish in two steps",
    summary: "Step 4 with 6 algorithms instead of 21",
    blocks: [
      {
        text: "The top is yellow, and only its sides are still mixed up. Again you can split it in two: first the corners, then the edges.",
      },
      { heading: "First the corners" },
      {
        text: "Look for a side where both corners have the same color, called headlights. Hold it on the left and do the T perm. If no side has them, do the Y perm. If every side has them, go on.",
      },
      { cases: ["T perm", "Y perm"] },
      { heading: "Then the edges" },
      {
        list: [
          "One side is completely done: hold it at the back. It is a Ua or Ub perm, depending on which way the other three edges go.",
          "No side is done, and edges swap with the opposite side: H perm.",
          "No side is done, and edges swap with a side next to them: Z perm.",
        ],
      },
      { cases: ["Ua perm", "Ub perm", "H perm", "Z perm"] },
      { text: "Turn the top until it lines up, and your cube is solved!" },
    ],
  },
  {
    id: "full",
    title: "Learn all of OLL and PLL",
    summary: "One look for each, one case at a time",
    blocks: [
      {
        text: "With two-look you can already solve every cube. Each algorithm you add saves a step, so there is no need to learn them all at once.",
      },
      { heading: "A good order" },
      {
        list: [
          "PLL first. There are only 21, and you already know six.",
          "Then the easy OLLs with triggers you know: the T, P and C shapes.",
          "After that one shape at a time, and the dots last, because they are rare.",
        ],
      },
      { cases: ["Jb perm", "Ja perm", "Aa perm", "Ab perm", "Ra perm", "Rb perm"] },
      { cases: ["OLL 33", "OLL 45", "OLL 44", "OLL 43", "OLL 46", "OLL 34"] },
      { heading: "How to make them stick" },
      {
        list: [
          "Take two or three new cases a day, and mark them as Learning in the Cases tab.",
          "Split them into triggers, such as R U R' U', instead of single letters.",
          "Repeat each one slowly until you can do it without looking.",
          "Use Practice in the Cases tab to see them in a random order.",
        ],
      },
    ],
  },
  {
    id: "faster",
    title: "Get faster",
    summary: "Look ahead, and pause less",
    blocks: [
      {
        text: "Turning faster helps less than you would think. Most time is lost standing still and searching for the next piece.",
      },
      {
        list: [
          "Look ahead: while you put in one pair, already look for the next. Turn slowly enough that you never stop.",
          "Don't turn the whole cube during F2L unless you have to. Each y costs time and you lose track of the pieces.",
          "Use your fingers, not your wrists. Push U with your right index finger and U' with your left.",
          "Keep your thumbs in front, near the centers, so you don't have to regrip.",
          "Plan the whole cross before you start, and later the first pair too.",
        ],
      },
      { heading: "What to work on" },
      {
        list: [
          "Above 1 minute: the cross at the bottom, and F2L without pausing.",
          "Around 40 seconds: all of PLL.",
          "Around 30 seconds: looking ahead, and better F2L solutions.",
          "Around 20 seconds: all of OLL.",
        ],
      },
      { text: "These times are only a guide. Everyone improves in their own order." },
    ],
  },
];
