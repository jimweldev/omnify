-- Two people playing on this PC. A game without a result can be continued.
CREATE TABLE chess_games (
    id TEXT PRIMARY KEY NOT NULL,
    white TEXT NOT NULL,
    black TEXT NOT NULL,
    -- Seconds on each clock at the start, or NULL without clocks.
    base INTEGER,
    -- Seconds added after each move.
    increment INTEGER NOT NULL DEFAULT 0,
    -- A JSON array in standard algebraic notation, such as ["e4", "e5"].
    moves TEXT NOT NULL DEFAULT '[]',
    result TEXT CHECK (result IN ('1-0', '0-1', '1/2-1/2')),
    -- How it ended, such as "checkmate". See src/lib/chess.ts.
    reason TEXT,
    -- What is left on the clocks, in milliseconds.
    white_ms INTEGER NOT NULL DEFAULT 0,
    black_ms INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
