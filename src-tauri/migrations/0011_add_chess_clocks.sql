-- What the player had left after each move, as a JSON array of milliseconds.
ALTER TABLE chess_games ADD COLUMN clocks TEXT NOT NULL DEFAULT '[]';
