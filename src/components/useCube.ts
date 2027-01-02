import { useMemo, useReducer } from "react";
import { applyMoves, SOLVED, type Cube } from "../lib/cube";

export interface Turning {
  id: number;
  move: string;
}

interface State {
  cube: Cube;
  /** What is turning at the moment. `cube` changes when it is done. */
  turning: Turning | null;
  /** What is turned after that. */
  next: string[];
  lastId: number;
}

type Action =
  | { type: "turn"; move: string }
  | { type: "done"; id: number }
  | { type: "load"; cube: Cube; moves: string[] };

/** Skips to the end of the turn that is going on. */
const settle = (state: State): State =>
  state.turning
    ? { ...state, cube: applyMoves(state.cube, [state.turning.move]), turning: null }
    : state;

function begin(state: State, [move, ...next]: string[]): State {
  if (!move) return state;
  const id = state.lastId + 1;
  return { ...state, lastId: id, turning: { id, move }, next };
}

function reduce(state: State, action: Action): State {
  if (action.type === "load") {
    return begin({ ...state, cube: action.cube, turning: null, next: [] }, action.moves);
  }
  if (action.type === "turn") return begin(settle(state), [action.move]);
  return state.turning?.id === action.id ? begin(settle(state), state.next) : state;
}

/** A cube that can be turned, or play a list of moves. */
export function useCube() {
  const [{ cube, turning, next }, dispatch] = useReducer(reduce, {
    cube: SOLVED,
    turning: null,
    next: [],
    lastId: 0,
  });
  return useMemo(
    () => ({
      cube,
      turning,
      /** How many moves are not done yet, with the one that is turning. */
      left: next.length + (turning ? 1 : 0),
      /** Turns this now, and forgets the moves that weren't done yet. */
      turn: (move: string) => dispatch({ type: "turn", move }),
      done: (id: number) => dispatch({ type: "done", id }),
      /** Starts from another cube, and plays moves on it. */
      load: (from: Cube, moves: string[] = []) => dispatch({ type: "load", cube: from, moves }),
    }),
    [cube, turning, next],
  );
}
