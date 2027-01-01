-- The bot that plays one of the sides, such as "nia". NULL for two people. See src/lib/chessBots.ts.
ALTER TABLE chess_games ADD COLUMN bot TEXT;
ALTER TABLE chess_games ADD COLUMN bot_side TEXT CHECK (bot_side IN ('w', 'b'));
-- What the engine thinks of each position, as a JSON array. NULL until the game is reviewed.
ALTER TABLE chess_games ADD COLUMN review TEXT;
