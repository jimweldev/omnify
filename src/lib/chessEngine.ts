import { Channel, invoke } from "@tauri-apps/api/core";

export interface Search {
  /** Since the start of the game, such as "e2e4" or "e7e8q". */
  moves: string[];
  /** How many different moves to look at. */
  lines: number;
  /** Plays like someone with this rating. Null for as well as it can. */
  elo: number | null;
  depth: number;
  millis: number;
}

/** A move and what it leads to, for the side to move. */
export interface Line {
  move: string;
  /** In hundredths of a pawn, or null if it leads to mate. */
  cp: number | null;
  /** Moves until mate. Negative if the side to move is the one who is mated. */
  mate: number | null;
}

export interface Found {
  /** Null if the game is over. */
  best: string | null;
  lines: Line[];
}

export const engineInstalled = () => invoke<boolean>("engine_installed");

/** Downloads Stockfish. Reports how much of it is there, from 0 to 1. */
export function installEngine(onProgress: (part: number) => void) {
  const progress = new Channel<number>();
  progress.onmessage = onProgress;
  return invoke<void>("engine_install", { progress });
}

export const searchMove = (search: Search) => invoke<Found>("engine_search", { search });
/** Frees its memory. The next search starts it again. */
export const stopEngine = () => invoke<void>("engine_stop");
