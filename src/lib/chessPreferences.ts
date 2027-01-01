const KEY = "chess.preferences";

/** Each one has its colors in index.css. */
export const BOARDS = [
  { value: "green", label: "Green" },
  { value: "wood", label: "Wood" },
  { value: "slate", label: "Slate" },
  { value: "blue", label: "Blue" },
  { value: "purple", label: "Purple" },
  { value: "coral", label: "Coral" },
];
export const ANIMATIONS = [
  { value: "none", label: "None", ms: 0 },
  { value: "fast", label: "Fast", ms: 80 },
  { value: "normal", label: "Normal", ms: 150 },
  { value: "slow", label: "Slow", ms: 320 },
];
export const METHODS = [
  { value: "both", label: "Drag or click" },
  { value: "drag", label: "Drag" },
  { value: "click", label: "Click" },
];

const STANDARD = {
  board: "green",
  coordinates: true,
  /** Colors the last move and the chosen piece. */
  highlights: true,
  /** Dots where the chosen piece can go. */
  targets: true,
  animation: "normal",
  method: "both",
  premoves: true,
  /** Bots talk during the game. */
  botChat: true,
  autoQueen: false,
  confirmResign: true,
  /** Turns the board to whoever has to move, when two people play. */
  turns: false,
  /** Even when playing Black. */
  whiteBelow: false,
  sounds: true,
  /** Percent, 0 to 100. */
  volume: 100,
  lowTime: true,
  evaluationBar: true,
  bestMoves: true,
};
export type Preferences = typeof STANDARD;

const CHOICES: Partial<Record<keyof Preferences, { value: string }[]>> = {
  board: BOARDS,
  animation: ANIMATIONS,
  method: METHODS,
};

/** What was saved, without anything that this version doesn't know. */
export function readPreferences(saved: string | null): Preferences {
  let found: Record<string, unknown> = {};
  try {
    found = Object(JSON.parse(saved ?? "{}"));
  } catch {
    // Starts again with the standard ones.
  }
  const entries = Object.entries(STANDARD).map(([key, standard]) => {
    const value = found[key];
    const choices = CHOICES[key as keyof Preferences];
    const known =
      typeof value === typeof standard &&
      (!choices || choices.some((choice) => choice.value === value));
    return [key, known ? value : standard];
  });
  return Object.fromEntries(entries) as Preferences;
}

export const savedPreferences = () => readPreferences(localStorage.getItem(KEY));
export const savePreferences = (preferences: Preferences) =>
  localStorage.setItem(KEY, JSON.stringify(preferences));
