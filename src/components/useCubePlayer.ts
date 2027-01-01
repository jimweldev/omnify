import { useEffect, useMemo, useReducer } from "react";
import { applyMoves, invertMove, SOLVED, type Cube } from "../lib/cube";

/** Between two moves while playing, in milliseconds. */
const PAUSE_MS = 90;

export interface Turning {
  id: number;
  move: string;
}

interface State {
  start: Cube;
  moves: string[];
  /** How many of the moves are done. */
  index: number;
  /** What is turning at the moment. `index` changes when it is done. */
  turning: (Turning & { step: 1 | -1 }) | null;
  playing: boolean;
  /** Where playing stops, if not at the end. */
  stop: number | null;
  lastId: number;
}

type Action =
  | { type: "load"; start: Cube; moves: string[]; playing?: boolean }
  | { type: "add"; moves: string[]; playing: boolean }
  | { type: "step"; step: 1 | -1 }
  | { type: "jump"; index: number }
  | { type: "play"; playing: boolean; from?: number; stop?: number }
  | { type: "done"; id: number };

/** Skips to the end of the turn that is going on. */
const settle = (state: State): State =>
  state.turning ? { ...state, index: state.index + state.turning.step, turning: null } : state;

function begin(state: State, step: 1 | -1): State {
  const move = state.moves[step === 1 ? state.index : state.index - 1];
  if (!move) return { ...state, playing: false };
  const id = state.lastId + 1;
  return {
    ...state,
    lastId: id,
    turning: { id, step, move: step === 1 ? move : invertMove(move) },
  };
}

function reduce(state: State, action: Action): State {
  if (action.type === "done") return state.turning?.id === action.id ? settle(state) : state;
  if (action.type === "load") {
    const { start, moves, playing = false } = action;
    return { ...state, start, moves, playing, stop: null, index: 0, turning: null };
  }
  const now = settle(state);
  if (action.type === "jump") return { ...now, index: action.index, playing: false };
  if (action.type === "step") return begin({ ...now, playing: false }, action.step);
  if (action.type === "add") {
    const moves = [...now.moves.slice(0, now.index), ...action.moves];
    return begin({ ...now, moves, stop: null, playing: action.playing }, 1);
  }
  if (!action.playing) return { ...state, playing: false };
  const { from = now.index, stop = now.moves.length } = action;
  if (from >= stop) return { ...now, playing: false };
  return begin({ ...now, index: from, stop, playing: true }, 1);
}

/** A cube with a list of moves that can be played, stepped through and added to. */
export function useCubePlayer() {
  const [state, dispatch] = useReducer(reduce, {
    start: SOLVED,
    moves: [],
    index: 0,
    turning: null,
    playing: false,
    stop: null,
    lastId: 0,
  });
  const { start, moves, index, turning, playing, stop } = state;
  const cube = useMemo(() => applyMoves(start, moves.slice(0, index)), [start, moves, index]);

  useEffect(() => {
    if (!playing || turning) return;
    const timer = setTimeout(() => {
      const end = stop ?? moves.length;
      dispatch({ type: "play", playing: index < end, stop: end });
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [playing, turning, index, moves, stop]);

  return useMemo(
    () => ({
      cube,
      moves,
      index,
      turning,
      playing,
      load: (from: Cube, next: string[], play = false) =>
        dispatch({ type: "load", start: from, moves: next, playing: play }),
      /** Does this now, and forgets the moves that weren't done yet. */
      turn: (move: string) => dispatch({ type: "add", moves: [move], playing: false }),
      run: (next: string[]) => dispatch({ type: "add", moves: next, playing: true }),
      step: (step: 1 | -1) => dispatch({ type: "step", step }),
      jump: (to: number) => dispatch({ type: "jump", index: to }),
      pause: () => dispatch({ type: "play", playing: false }),
      /** Plays from one move up to another, or from here to the end. */
      play: (from?: number, stop?: number) => dispatch({ type: "play", playing: true, from, stop }),
      done: (id: number) => dispatch({ type: "done", id }),
    }),
    [cube, moves, index, turning, playing],
  );
}

export type CubePlayer = ReturnType<typeof useCubePlayer>;
